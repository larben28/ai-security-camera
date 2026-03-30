"""
WebSocket consumers для real-time передачи видео и событий.
"""

import json
import logging
import asyncio
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async

logger = logging.getLogger(__name__)

# Глобальный процессор (синглтон)
_video_processor = None


def get_video_processor():
    global _video_processor
    if _video_processor is None:
        import os
        from django.conf import settings
        from detection.core.video_processor import VideoProcessor

        clips_dir = str(settings.VIDEO_CLIPS_DIR)

        def on_violation(data):
            """Сохранение нарушения в БД"""
            try:
                import django
                from django.db import connection
                from detection.models import Violation, DangerZone
                import json

                zone_id = data.get('zone_id')
                zone = DangerZone.objects.filter(id=zone_id).first() if zone_id else None

                Violation.objects.create(
                    zone=zone,
                    violation_type=data.get('violation_type', 'zone_intrusion'),
                    person_count=data.get('person_count', 1),
                    confidence=data.get('confidence', 0.0),
                    ppe_missing=json.dumps(data.get('missing_ppe', [])),
                )
            except Exception as e:
                logger.error(f"Ошибка сохранения нарушения: {e}")

        _video_processor = VideoProcessor(
            clips_dir=clips_dir,
            on_violation=on_violation
        )

        # Загружаем модели
        _video_processor.load_model()
        _video_processor.load_ppe_detector()

        # Загружаем зоны из БД
        try:
            from detection.models import DangerZone
            zones = list(DangerZone.objects.filter(is_active=True).values(
                'id', 'name', 'zone_type', 'shape',
                'center_x', 'center_y', 'radius',
                'x1', 'y1', 'x2', 'y2', 'points',
                'requires_helmet', 'requires_vest',
                'requires_gloves', 'requires_glasses',
                'color'
            ))
            _video_processor.update_zones(zones)
        except Exception as e:
            logger.error(f"Ошибка загрузки зон: {e}")

    return _video_processor


class VideoStreamConsumer(AsyncWebsocketConsumer):
    """WebSocket для стриминга видео и получения управляющих команд"""

    async def connect(self):
        await self.channel_layer.group_add('video_stream', self.channel_name)
        await self.accept()
        logger.info(f"WebSocket подключён: {self.channel_name}")

        # Отправляем начальный статус
        processor = get_video_processor()
        await self.send(text_data=json.dumps({
            'type': 'status',
            'data': processor.get_stats()
        }))

        # Запускаем петлю отправки кадров
        asyncio.create_task(self._frame_sender())

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard('video_stream', self.channel_name)
        logger.info(f"WebSocket отключён: {self.channel_name}")

    async def receive(self, text_data):
        """Обработка команд от клиента"""
        try:
            data = json.loads(text_data)
            cmd = data.get('command')
            processor = get_video_processor()

            if cmd == 'start':
                source = data.get('source', {})
                if source.get('type') == 'camera':
                    processor.set_camera_source(source.get('index', 0))
                elif source.get('type') == 'video':
                    processor.set_video_source(source.get('path', ''))

                success = await asyncio.get_event_loop().run_in_executor(
                    None, processor.start
                )
                await self.send(text_data=json.dumps({
                    'type': 'status',
                    'data': {**processor.get_stats(), 'started': success}
                }))

            elif cmd == 'stop':
                await asyncio.get_event_loop().run_in_executor(
                    None, processor.stop
                )
                await self.send(text_data=json.dumps({
                    'type': 'status',
                    'data': processor.get_stats()
                }))

            elif cmd == 'update_settings':
                settings = data.get('settings', {})
                processor.update_settings(settings)
                await self._save_settings(settings)

            elif cmd == 'update_zones':
                zones = await self._load_zones()
                processor.update_zones(zones)

            elif cmd == 'get_status':
                await self.send(text_data=json.dumps({
                    'type': 'status',
                    'data': processor.get_stats()
                }))

        except Exception as e:
            logger.error(f"Ошибка обработки команды: {e}")
            await self.send(text_data=json.dumps({
                'type': 'error',
                'message': str(e)
            }))

    async def _frame_sender(self):
        """Отправка кадров клиенту"""
        processor = get_video_processor()

        while not self.closed if hasattr(self, 'closed') else True:
            try:
                if processor.running and not processor.frame_queue.empty():
                    frame_b64, metadata = processor.frame_queue.get_nowait()
                    await self.send(text_data=json.dumps({
                        'type': 'frame',
                        'frame': frame_b64,
                        'metadata': metadata,
                    }))
                await asyncio.sleep(0.033)  # ~30 FPS
            except Exception:
                break

    @database_sync_to_async
    def _load_zones(self):
        from detection.models import DangerZone
        zones = list(DangerZone.objects.filter(is_active=True).values(
            'id', 'name', 'zone_type', 'shape',
            'center_x', 'center_y', 'radius',
            'x1', 'y1', 'x2', 'y2', 'points',
            'requires_helmet', 'requires_vest',
            'requires_gloves', 'requires_glasses', 'color'
        ))
        return zones

    @database_sync_to_async
    def _save_settings(self, settings_data):
        from detection.models import AppSettings
        s = AppSettings.get_settings()
        for key, value in settings_data.items():
            if hasattr(s, key):
                setattr(s, key, value)
        s.save()

    async def video_frame(self, event):
        """Обработчик группового сообщения с кадром"""
        await self.send(text_data=json.dumps({
            'type': 'frame',
            'frame': event['frame'],
            'metadata': event.get('metadata', {}),
        }))
