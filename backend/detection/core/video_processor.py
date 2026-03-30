"""
Видеопроцессор — главный модуль обработки видео.
Работает в отдельном потоке, использует очередь для передачи кадров в WebSocket.
"""

import cv2
import numpy as np
import threading
import queue
import time
import base64
import logging
import os
from datetime import datetime
from math import sqrt
from collections import deque
from typing import Optional, List, Dict, Tuple
import json

logger = logging.getLogger(__name__)


class Config:
    """Централизованная конфигурация"""
    PERSON_ID = 15  # MobileNet class ID for person
    FOCAL_LENGTH = 615
    MODEL_WEIGHTS = 'models/SSD_MobileNet.caffemodel'
    MODEL_CONFIG = 'models/SSD_MobileNet_prototxt.txt'
    RECORD_FPS = 20.0
    RECORD_RESOLUTION = (640, 480)
    NMS_OVERLAP_THRESHOLD = 0.3
    MIN_DETECTION_WIDTH = 25
    MIN_DETECTION_HEIGHT = 35
    MAX_QUEUE_SIZE = 3
    TTS_COOLDOWN = 3.0


class PersonTracker:
    """Простой трекер персон для снижения нагрузки на детектор"""

    def __init__(self, max_disappeared: int = 10):
        self.next_id = 0
        self.objects: Dict[int, dict] = {}
        self.disappeared: Dict[int, int] = {}
        self.max_disappeared = max_disappeared

    def update(self, detections: List[dict]) -> Dict[int, dict]:
        if not detections:
            for obj_id in list(self.disappeared):
                self.disappeared[obj_id] += 1
                if self.disappeared[obj_id] > self.max_disappeared:
                    del self.objects[obj_id]
                    del self.disappeared[obj_id]
            return self.objects

        centers = []
        for d in detections:
            x1, y1, x2, y2 = d['bbox']
            centers.append({'center': ((x1 + x2) // 2, (y1 + y2) // 2), 'data': d})

        if not self.objects:
            for item in centers:
                self.objects[self.next_id] = item['data']
                self.disappeared[self.next_id] = 0
                self.next_id += 1
        else:
            obj_ids = list(self.objects.keys())
            obj_centers = [(self.objects[i].get('center', (0, 0))) for i in obj_ids]

            used = set()
            for item in centers:
                cx, cy = item['center']
                best_id = None
                best_dist = float('inf')

                for i, obj_id in enumerate(obj_ids):
                    if obj_id in used:
                        continue
                    ox, oy = obj_centers[i]
                    dist = sqrt((cx - ox) ** 2 + (cy - oy) ** 2)
                    if dist < best_dist and dist < 100:
                        best_dist = dist
                        best_id = obj_id

                if best_id is not None:
                    self.objects[best_id] = item['data']
                    self.disappeared[best_id] = 0
                    used.add(best_id)
                else:
                    self.objects[self.next_id] = item['data']
                    self.disappeared[self.next_id] = 0
                    self.next_id += 1

            for obj_id in obj_ids:
                if obj_id not in used:
                    self.disappeared[obj_id] = self.disappeared.get(obj_id, 0) + 1
                    if self.disappeared[obj_id] > self.max_disappeared:
                        if obj_id in self.objects:
                            del self.objects[obj_id]
                        if obj_id in self.disappeared:
                            del self.disappeared[obj_id]

        return self.objects


class VideoRecorder:
    """Запись нарушений с буфером"""

    def __init__(self, config: Config, clips_dir: str):
        self.config = config
        self.clips_dir = clips_dir
        self.buffer = deque(maxlen=int(config.RECORD_FPS * 5))  # 5 сек буфер
        self.recording = False
        self.writer: Optional[cv2.VideoWriter] = None
        self.frames_after = 0
        self.max_frames_after = int(config.RECORD_FPS * 3)  # 3 сек после нарушения
        self.current_file: Optional[str] = None
        self.start_time: Optional[datetime] = None
        self._lock = threading.Lock()

    def add_frame(self, frame: np.ndarray):
        frame_resized = cv2.resize(frame, self.config.RECORD_RESOLUTION)
        self.buffer.append(frame_resized.copy())
        with self._lock:
            if self.recording and self.writer and self.writer.isOpened():
                self.writer.write(frame_resized)

    def start_recording(self, zone_name: str) -> Optional[str]:
        with self._lock:
            if self.recording:
                return self.current_file

            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            safe_name = "".join(c for c in zone_name if c.isalnum() or c in '-_').strip()
            filename = f"violation_{timestamp}_{safe_name}.avi"
            filepath = os.path.join(self.clips_dir, filename)

            fourcc = cv2.VideoWriter_fourcc(*'XVID')
            self.writer = cv2.VideoWriter(
                filepath, fourcc,
                self.config.RECORD_FPS,
                self.config.RECORD_RESOLUTION
            )

            if not self.writer.isOpened():
                logger.error(f"Не удалось создать видеофайл: {filepath}")
                return None

            # Записываем буфер
            for frame in self.buffer:
                self.writer.write(frame)

            self.recording = True
            self.frames_after = 0
            self.current_file = filepath
            self.start_time = datetime.now()
            logger.info(f"Начата запись: {filename}")
            return filepath

    def stop_recording(self) -> Optional[float]:
        with self._lock:
            if not self.recording:
                return None

            duration = None
            if self.start_time:
                duration = (datetime.now() - self.start_time).total_seconds()

            if self.writer:
                self.writer.release()
                self.writer = None

            self.recording = False
            filepath = self.current_file
            self.current_file = None
            logger.info(f"Запись завершена. Длительность: {duration:.1f}с")
            return duration

    def update(self, violation_active: bool) -> bool:
        """Возвращает True если запись только что завершилась"""
        if not self.recording:
            return False
        if not violation_active:
            self.frames_after += 1
            if self.frames_after >= self.max_frames_after:
                self.stop_recording()
                return True
        else:
            self.frames_after = 0
        return False


class TTSManager:
    """Потокобезопасный менеджер TTS"""

    def __init__(self):
        self._queue: queue.Queue = queue.Queue()
        self._available = False
        self._thread = threading.Thread(target=self._worker, daemon=True)
        self._thread.start()

    def _worker(self):
        try:
            import pyttsx3
            engine = pyttsx3.init()
            self._available = True
            while True:
                text = self._queue.get()
                if text is None:
                    break
                try:
                    engine.say(text)
                    engine.runAndWait()
                except Exception as e:
                    logger.error(f"TTS ошибка: {e}")
        except Exception as e:
            logger.warning(f"TTS недоступен: {e}")

    def speak(self, text: str):
        if not self._available:
            return
        # Очищаем очередь
        while not self._queue.empty():
            try:
                self._queue.get_nowait()
            except queue.Empty:
                break
        self._queue.put(text)

    def shutdown(self):
        self._queue.put(None)


class VideoProcessor:
    """
    Главный процессор видео.
    Запускается в отдельном потоке, отправляет кадры через callback.
    """

    def __init__(self, clips_dir: str, on_frame=None, on_violation=None):
        self.clips_dir = clips_dir
        self.on_frame = on_frame  # callback(frame_b64, metadata)
        self.on_violation = on_violation  # callback(violation_data)

        self.config = Config()
        self.recorder = VideoRecorder(self.config, clips_dir)
        self.tts = TTSManager()
        self.tracker = PersonTracker()
        self.ppe_detector = None

        # Состояние
        self.nn: Optional[cv2.dnn.Net] = None
        self.running = False
        self._thread: Optional[threading.Thread] = None
        self._lock = threading.Lock()

        # Источник
        self.use_camera = True
        self.camera_index = 0
        self.video_path: Optional[str] = None
        self.cap: Optional[cv2.VideoCapture] = None

        # Настройки (обновляются из БД)
        self.confidence_threshold = 0.5
        self.ppe_confidence_threshold = 0.4
        self.sound_enabled = True
        self.recording_enabled = True
        self.enhanced_detection = True

        # Зоны (обновляются из БД)
        self.zones = []

        # Статистика
        self.frame_count = 0
        self.violation_count = 0
        self.fps = 0
        self._fps_time = time.time()
        self._fps_frames = 0

        # Последние нарушения (антидребезг)
        self.last_violation_time: Dict[str, float] = {}

        # Frame queue для GUI
        self.frame_queue: queue.Queue = queue.Queue(maxsize=Config.MAX_QUEUE_SIZE)

    def load_model(self) -> bool:
        """Загрузка нейронной сети"""
        try:
            if not os.path.exists(self.config.MODEL_WEIGHTS):
                logger.warning(f"Файл модели не найден: {self.config.MODEL_WEIGHTS}")
                logger.warning("Детекция будет недоступна. Скачайте модель SSD MobileNet.")
                return False

            self.nn = cv2.dnn.readNetFromCaffe(
                self.config.MODEL_CONFIG,
                self.config.MODEL_WEIGHTS
            )
            logger.info("Модель SSD MobileNet загружена")
            return True
        except Exception as e:
            logger.error(f"Ошибка загрузки модели: {e}")
            return False

    def load_ppe_detector(self, model_path: Optional[str] = None):
        """Загрузка детектора СИЗ"""
        try:
            from detection.core.ppe_detector import PPEDetector
            self.ppe_detector = PPEDetector(
                model_path=model_path,
                confidence=self.ppe_confidence_threshold
            )
            logger.info(f"PPE детектор загружен (тип: {self.ppe_detector.model_type})")
        except Exception as e:
            logger.error(f"Ошибка загрузки PPE детектора: {e}")

    def update_settings(self, settings: dict):
        """Обновление настроек на лету"""
        with self._lock:
            self.confidence_threshold = settings.get('confidence_threshold', self.confidence_threshold)
            self.ppe_confidence_threshold = settings.get('ppe_confidence_threshold', self.ppe_confidence_threshold)
            self.sound_enabled = settings.get('sound_enabled', self.sound_enabled)
            self.recording_enabled = settings.get('recording_enabled', self.recording_enabled)
            self.enhanced_detection = settings.get('enhanced_detection', self.enhanced_detection)

    def update_zones(self, zones: List[dict]):
        """Обновление зон опасности"""
        with self._lock:
            self.zones = zones

    def set_camera_source(self, camera_index: int):
        self.use_camera = True
        self.camera_index = camera_index

    def set_video_source(self, video_path: str):
        self.use_camera = False
        self.video_path = video_path

    def start(self) -> bool:
        """Запуск обработки"""
        if self.running:
            return True

        # Открываем источник видео
        if self.use_camera:
            self.cap = cv2.VideoCapture(self.camera_index)
        else:
            if not self.video_path or not os.path.exists(self.video_path):
                logger.error(f"Видеофайл не найден: {self.video_path}")
                return False
            self.cap = cv2.VideoCapture(self.video_path)

        if not self.cap.isOpened():
            logger.error("Не удалось открыть источник видео")
            return False

        self.running = True
        self._thread = threading.Thread(target=self._processing_loop, daemon=True)
        self._thread.start()
        logger.info("Видеопроцессор запущен")
        return True

    def stop(self):
        """Остановка обработки"""
        self.running = False
        if self._thread:
            self._thread.join(timeout=3.0)
        if self.cap:
            self.cap.release()
            self.cap = None
        self.recorder.stop_recording()
        logger.info("Видеопроцессор остановлен")

    def _processing_loop(self):
        """Главный цикл обработки видео"""
        while self.running:
            ret, frame = self.cap.read()
            if not ret:
                if not self.use_camera:
                    logger.info("Видеофайл завершён")
                    self.running = False
                    break
                time.sleep(0.01)
                continue

            try:
                # Обработка кадра
                processed_frame, metadata = self._process_frame(frame)

                # Запись в буфер
                if self.recording_enabled:
                    self.recorder.add_frame(processed_frame)

                # Кодирование в base64 для WebSocket
                frame_b64 = self._encode_frame(processed_frame)

                # Обновление FPS
                self._update_fps()
                metadata['fps'] = round(self.fps, 1)

                # Отправка через callback
                if self.on_frame:
                    self.on_frame(frame_b64, metadata)

            except Exception as e:
                logger.error(f"Ошибка обработки кадра: {e}")
                time.sleep(0.01)

    def _process_frame(self, frame: np.ndarray) -> Tuple[np.ndarray, dict]:
        """Обработка одного кадра"""
        frame = self._resize_frame(frame)

        with self._lock:
            zones = self.zones.copy()

        metadata = {
            'violations': [],
            'persons': [],
            'ppe_status': [],
            'zone_alerts': [],
            'violation_count': self.violation_count,
        }

        # Детекция людей
        person_detections = []
        if self.nn:
            person_detections = self._detect_persons(frame)

        # Детекция СИЗ
        ppe_results = []
        if self.ppe_detector and person_detections:
            bboxes = [p['bbox'] for p in person_detections]
            ppe_results = self.ppe_detector.detect(frame, bboxes)

        # Проверка зон и нарушений
        current_time = time.time()
        violation_detected = False
        active_zones = set()

        for i, person in enumerate(person_detections):
            x1, y1, x2, y2 = person['bbox']
            cx, cy = (x1 + x2) // 2, (y1 + y2) // 2

            in_danger = False
            danger_zone = None

            for zone in zones:
                if self._point_in_zone(cx, cy, zone):
                    in_danger = True
                    danger_zone = zone
                    active_zones.add(zone['name'])
                    break

            person['in_danger'] = in_danger
            person['zone'] = danger_zone

            # PPE проверка
            ppe = ppe_results[i] if i < len(ppe_results) else None
            missing_ppe = []

            if ppe and danger_zone:
                if danger_zone.get('requires_helmet') and ppe.has_helmet is False:
                    missing_ppe.append('helmet')
                if danger_zone.get('requires_vest') and ppe.has_vest is False:
                    missing_ppe.append('vest')
                if danger_zone.get('requires_gloves') and ppe.has_gloves is False:
                    missing_ppe.append('gloves')
                if danger_zone.get('requires_glasses') and ppe.has_glasses is False:
                    missing_ppe.append('glasses')

            if in_danger:
                violation_detected = True
                zone_key = f"zone_{danger_zone['name']}"

                if (zone_key not in self.last_violation_time or
                        current_time - self.last_violation_time[zone_key] > Config.TTS_COOLDOWN):

                    self.last_violation_time[zone_key] = current_time
                    violation_type = 'zone_intrusion'

                    if missing_ppe:
                        violation_type = 'ppe_violation'
                        if self.sound_enabled:
                            items = ', '.join(missing_ppe)
                            self.tts.speak(f"Нарушение СИЗ! Отсутствует: {items}")
                    else:
                        if self.sound_enabled:
                            self.tts.speak(f"НАРУШЕНИЕ! Покиньте зону {danger_zone['name']}!")

                    metadata['violations'].append({
                        'zone_name': danger_zone['name'],
                        'zone_id': danger_zone.get('id'),
                        'violation_type': violation_type,
                        'missing_ppe': missing_ppe,
                        'person_count': 1,
                    })
                    self.violation_count += 1

            # Отрисовка персоны
            frame = self._draw_person(frame, person, ppe, missing_ppe)

            metadata['persons'].append({
                'bbox': list(person['bbox']),
                'confidence': round(person['confidence'], 3),
                'in_danger': in_danger,
                'zone': danger_zone['name'] if danger_zone else None,
                'missing_ppe': missing_ppe,
            })

        # Запись нарушений
        if self.recording_enabled:
            if violation_detected and not self.recorder.recording:
                zone_name = list(active_zones)[0] if active_zones else 'unknown'
                self.recorder.start_recording(zone_name)
            self.recorder.update(violation_detected)

        # Отрисовка зон
        frame = self._draw_zones(frame, zones, active_zones)

        # Информационная панель
        frame = self._draw_info_panel(frame)

        return frame, metadata

    def _detect_persons(self, frame: np.ndarray) -> List[dict]:
        """Детекция людей через SSD MobileNet"""
        H, W = frame.shape[:2]

        if self.enhanced_detection:
            input_frame = self._enhance_frame(frame)
            input_size = (416, 416)
        else:
            input_frame = frame
            input_size = (300, 300)

        blob = cv2.dnn.blobFromImage(
            cv2.resize(input_frame, input_size),
            0.007843, input_size, 127.5
        )
        self.nn.setInput(blob)
        detections = self.nn.forward()

        candidates = []
        min_conf = self.confidence_threshold * 0.6 if self.enhanced_detection else self.confidence_threshold

        for i in range(detections.shape[2]):
            confidence = detections[0, 0, i, 2]
            if confidence < min_conf:
                continue

            obj_id = int(detections[0, 0, i, 1])
            if obj_id != Config.PERSON_ID:
                continue

            box = detections[0, 0, i, 3:7] * np.array([W, H, W, H])
            x1, y1, x2, y2 = box.astype('int')
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(W, x2), min(H, y2)

            w, h = x2 - x1, y2 - y1
            if w < Config.MIN_DETECTION_WIDTH or h < Config.MIN_DETECTION_HEIGHT:
                continue

            candidates.append({
                'bbox': (x1, y1, x2, y2),
                'confidence': float(confidence),
                'center': ((x1 + x2) // 2, (y1 + y2) // 2),
                'area': w * h,
            })

        return self._nms(candidates)

    def _nms(self, candidates: List[dict]) -> List[dict]:
        """Non-Maximum Suppression"""
        if not candidates:
            return []

        candidates.sort(key=lambda x: x['confidence'], reverse=True)
        result = []

        while candidates:
            best = candidates.pop(0)
            result.append(best)

            remaining = []
            for c in candidates:
                iou = self._calculate_iou(best['bbox'], c['bbox'])
                threshold = Config.NMS_OVERLAP_THRESHOLD
                if c['confidence'] < 0.5:
                    threshold *= 1.5
                if iou < threshold:
                    remaining.append(c)
            candidates = remaining

        return result

    def _calculate_iou(self, box1, box2) -> float:
        x1 = max(box1[0], box2[0])
        y1 = max(box1[1], box2[1])
        x2 = min(box1[2], box2[2])
        y2 = min(box1[3], box2[3])

        if x2 <= x1 or y2 <= y1:
            return 0.0

        intersection = (x2 - x1) * (y2 - y1)
        area1 = (box1[2] - box1[0]) * (box1[3] - box1[1])
        area2 = (box2[2] - box2[0]) * (box2[3] - box2[1])
        union = area1 + area2 - intersection
        return intersection / union if union > 0 else 0.0

    def _point_in_zone(self, x: int, y: int, zone: dict) -> bool:
        shape = zone.get('shape', 'circle')

        if shape == 'circle':
            cx, cy = zone.get('center_x', 0), zone.get('center_y', 0)
            r = zone.get('radius', 50)
            return (x - cx) ** 2 + (y - cy) ** 2 <= r ** 2

        elif shape == 'rectangle':
            return zone.get('x1', 0) <= x <= zone.get('x2', 0) and \
                   zone.get('y1', 0) <= y <= zone.get('y2', 0)

        elif shape == 'polygon':
            pts = zone.get('points', [])
            if len(pts) < 3:
                return False
            contour = np.array(pts, dtype=np.float32)
            result = cv2.pointPolygonTest(contour, (float(x), float(y)), False)
            return result >= 0

        return False

    def _enhance_frame(self, frame: np.ndarray) -> np.ndarray:
        """Улучшение кадра для детекции"""
        lab = cv2.cvtColor(frame, cv2.COLOR_BGR2LAB)
        l, a, b = cv2.split(lab)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        l = clahe.apply(l)
        enhanced = cv2.merge([l, a, b])
        enhanced = cv2.cvtColor(enhanced, cv2.COLOR_LAB2BGR)
        kernel = np.array([[-1, -1, -1], [-1, 9, -1], [-1, -1, -1]])
        return cv2.filter2D(enhanced, -1, kernel)

    def _resize_frame(self, frame: np.ndarray, width: int = 640) -> np.ndarray:
        h, w = frame.shape[:2]
        ratio = width / w
        return cv2.resize(frame, (width, int(h * ratio)))

    def _draw_person(self, frame: np.ndarray, person: dict,
                     ppe=None, missing_ppe: List[str] = None) -> np.ndarray:
        x1, y1, x2, y2 = person['bbox']
        in_danger = person.get('in_danger', False)
        confidence = person.get('confidence', 0)

        # Цвет рамки
        if in_danger and missing_ppe:
            color = (0, 69, 255)  # Оранжевый = нарушение СИЗ
        elif in_danger:
            color = (0, 0, 255)  # Красный = в опасной зоне
        else:
            color = (0, 255, 0)  # Зеленый = безопасно

        thickness = 3 if in_danger else 2

        # Рамка вокруг персоны
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, thickness)

        # Подпись уверенности
        label = f'{confidence * 100:.0f}%'
        label_bg_y = max(y1 - 25, 0)
        cv2.rectangle(frame, (x1, label_bg_y), (x1 + 60, y1), color, -1)
        cv2.putText(frame, label, (x1 + 3, y1 - 5),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 2)

        # PPE иконки
        if ppe is not None:
            self._draw_ppe_badges(frame, x1, y1, ppe, missing_ppe or [])

        return frame

    def _draw_ppe_badges(self, frame, x1, y1, ppe, missing_ppe):
        """Отрисовка бейджей СИЗ"""
        badges = [
            ('H', ppe.has_helmet, 'helmet'),
            ('V', ppe.has_vest, 'vest'),
            ('G', ppe.has_gloves, 'gloves'),
            ('E', ppe.has_glasses, 'glasses'),
        ]

        bx = x1
        by = y1 - 55 if y1 > 55 else y1 + 5

        for i, (icon, status, key) in enumerate(badges):
            if status is None:
                continue

            color = (0, 200, 0) if status else (0, 0, 200)
            cx = bx + i * 22
            cy = by

            cv2.circle(frame, (cx + 9, cy + 9), 9, color, -1)
            cv2.putText(frame, icon, (cx + 5, cy + 14),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.4, (255, 255, 255), 1)

    def _draw_zones(self, frame: np.ndarray, zones: List[dict],
                    active_zones: set) -> np.ndarray:
        t = time.time()
        pulse = int(255 * (0.7 + 0.3 * abs(np.sin(t * 2))))

        overlay = frame.copy()

        for zone in zones:
            name = zone.get('name', '')
            is_active = name in active_zones
            color = (0, 0, pulse) if is_active else (0, pulse // 2, pulse)

            shape = zone.get('shape', 'circle')

            if shape == 'circle':
                cx, cy = zone.get('center_x', 0), zone.get('center_y', 0)
                r = zone.get('radius', 50)
                cv2.circle(overlay, (cx, cy), r, (0, 0, 50), -1)
                cv2.circle(frame, (cx, cy), r, color, 2)
                cv2.circle(frame, (cx, cy), 4, (0, 0, 255), -1)
                cv2.putText(frame, name, (cx - 40, cy - r - 8),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 1)

            elif shape == 'rectangle':
                x1, y1 = zone.get('x1', 0), zone.get('y1', 0)
                x2, y2 = zone.get('x2', 100), zone.get('y2', 100)
                cv2.rectangle(overlay, (x1, y1), (x2, y2), (0, 0, 50), -1)
                cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
                cv2.putText(frame, name, (x1, y1 - 8),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 1)

            elif shape == 'polygon':
                pts = zone.get('points', [])
                if pts:
                    pts_arr = np.array(pts, dtype=np.int32)
                    cv2.fillPoly(overlay, [pts_arr], (0, 0, 50))
                    cv2.polylines(frame, [pts_arr], True, color, 2)

        cv2.addWeighted(overlay, 0.3, frame, 0.7, 0, frame)
        return frame

    def _draw_info_panel(self, frame: np.ndarray) -> np.ndarray:
        """Информационная панель"""
        h, w = frame.shape[:2]

        # Полупрозрачная панель внизу
        panel_h = 30
        overlay = frame.copy()
        cv2.rectangle(overlay, (0, h - panel_h), (w, h), (20, 20, 20), -1)
        cv2.addWeighted(overlay, 0.8, frame, 0.2, 0, frame)

        timestamp = datetime.now().strftime("%d.%m.%Y %H:%M:%S")
        cv2.putText(frame, timestamp, (10, h - 8),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (180, 180, 180), 1)

        fps_text = f"FPS: {self.fps:.0f}"
        cv2.putText(frame, fps_text, (w - 80, h - 8),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (180, 180, 180), 1)

        # Индикатор записи
        if self.recorder.recording:
            cv2.circle(frame, (w - 120, h - 12), 6, (0, 0, 255), -1)

        return frame

    def _encode_frame(self, frame: np.ndarray) -> str:
        """Кодирование кадра в base64 JPEG"""
        _, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
        return base64.b64encode(buffer).decode('utf-8')

    def _update_fps(self):
        self._fps_frames += 1
        elapsed = time.time() - self._fps_time
        if elapsed >= 1.0:
            self.fps = self._fps_frames / elapsed
            self._fps_frames = 0
            self._fps_time = time.time()

    def get_stats(self) -> dict:
        return {
            'running': self.running,
            'fps': round(self.fps, 1),
            'violation_count': self.violation_count,
            'recording': self.recorder.recording,
            'model_loaded': self.nn is not None,
            'ppe_detector': self.ppe_detector.model_type if self.ppe_detector else None,
        }
