from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone
from django.db.models import Count, Avg
from datetime import timedelta
import json
import os
import logging

from .models import DangerZone, Violation, AppSettings, MonitoringSession

logger = logging.getLogger(__name__)


# ─── Зоны ────────────────────────────────────────────────────────────────────

@api_view(['GET', 'POST'])
def zones_list(request):
    if request.method == 'GET':
        zones = DangerZone.objects.filter(is_active=True)
        return Response([z.to_dict() for z in zones])

    data = request.data
    zone = DangerZone.objects.create(
        name=data.get('name', 'Новая зона'),
        zone_type=data.get('zone_type', 'other'),
        shape=data.get('shape', 'circle'),
        center_x=data.get('center_x', 0),
        center_y=data.get('center_y', 0),
        radius=data.get('radius', 50),
        x1=data.get('x1', 0),
        y1=data.get('y1', 0),
        x2=data.get('x2', 100),
        y2=data.get('y2', 100),
        requires_helmet=data.get('requires_helmet', True),
        requires_vest=data.get('requires_vest', True),
        requires_gloves=data.get('requires_gloves', False),
        requires_glasses=data.get('requires_glasses', False),
        color=data.get('color', '#FF4444'),
    )
    if data.get('points'):
        zone.set_points(data['points'])
        zone.save()

    # Обновляем зоны в процессоре
    _reload_zones()
    return Response(zone.to_dict(), status=status.HTTP_201_CREATED)


@api_view(['GET', 'PUT', 'DELETE'])
def zone_detail(request, pk):
    try:
        zone = DangerZone.objects.get(pk=pk)
    except DangerZone.DoesNotExist:
        return Response({'error': 'Зона не найдена'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        return Response(zone.to_dict())

    elif request.method == 'PUT':
        data = request.data
        fields = ['name', 'zone_type', 'shape', 'center_x', 'center_y', 'radius',
                  'x1', 'y1', 'x2', 'y2', 'requires_helmet', 'requires_vest',
                  'requires_gloves', 'requires_glasses', 'color', 'is_active']
        for field in fields:
            if field in data:
                setattr(zone, field, data[field])
        if 'points' in data:
            zone.set_points(data['points'])
        zone.save()
        _reload_zones()
        return Response(zone.to_dict())

    elif request.method == 'DELETE':
        zone.is_active = False
        zone.save()
        _reload_zones()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ─── Нарушения ───────────────────────────────────────────────────────────────

@api_view(['GET'])
def violations_list(request):
    limit = int(request.query_params.get('limit', 50))
    offset = int(request.query_params.get('offset', 0))
    violation_type = request.query_params.get('type')
    zone_id = request.query_params.get('zone_id')
    days = int(request.query_params.get('days', 7))

    qs = Violation.objects.all()

    if violation_type:
        qs = qs.filter(violation_type=violation_type)
    if zone_id:
        qs = qs.filter(zone_id=zone_id)
    if days:
        since = timezone.now() - timedelta(days=days)
        qs = qs.filter(timestamp__gte=since)

    total = qs.count()
    violations = qs[offset:offset + limit]

    return Response({
        'total': total,
        'results': [v.to_dict() for v in violations],
    })


@api_view(['PUT'])
def resolve_violation(request, pk):
    try:
        v = Violation.objects.get(pk=pk)
        v.is_resolved = True
        v.save()
        return Response(v.to_dict())
    except Violation.DoesNotExist:
        return Response({'error': 'Не найдено'}, status=404)


# ─── Статистика ───────────────────────────────────────────────────────────────

@api_view(['GET'])
def statistics(request):
    now = timezone.now()
    days = int(request.query_params.get('days', 7))
    since = now - timedelta(days=days)

    violations = Violation.objects.filter(timestamp__gte=since)

    total = violations.count()
    by_type = list(violations.values('violation_type').annotate(count=Count('id')))
    by_zone = list(
        violations.values('zone__name').annotate(count=Count('id')).order_by('-count')[:5]
    )

    # По дням
    daily = []
    for i in range(days):
        day = now - timedelta(days=i)
        day_start = day.replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        count = violations.filter(timestamp__gte=day_start, timestamp__lt=day_end).count()
        daily.append({
            'date': day_start.strftime('%d.%m'),
            'count': count,
        })
    daily.reverse()

    # По часам (сегодня)
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    today_violations = Violation.objects.filter(timestamp__gte=today)
    hourly = []
    for h in range(24):
        hour_start = today.replace(hour=h)
        hour_end = hour_start + timedelta(hours=1)
        count = today_violations.filter(
            timestamp__gte=hour_start, timestamp__lt=hour_end
        ).count()
        hourly.append({'hour': f'{h:02d}:00', 'count': count})

    return Response({
        'total': total,
        'by_type': by_type,
        'by_zone': by_zone,
        'daily': daily,
        'hourly': hourly,
        'zone_count': DangerZone.objects.filter(is_active=True).count(),
        'unresolved': violations.filter(is_resolved=False).count(),
    })


# ─── Настройки ───────────────────────────────────────────────────────────────

@api_view(['GET', 'PUT'])
def settings_view(request):
    s = AppSettings.get_settings()

    if request.method == 'GET':
        return Response(s.to_dict())

    data = request.data
    fields = ['confidence_threshold', 'ppe_confidence_threshold', 'sound_enabled',
              'recording_enabled', 'enhanced_detection', 'buffer_seconds',
              'post_violation_seconds', 'camera_index']
    for field in fields:
        if field in data:
            setattr(s, field, data[field])
    s.save()

    # Применяем настройки к процессору
    try:
        from .consumers import get_video_processor
        proc = get_video_processor()
        proc.update_settings(s.to_dict())
    except Exception as e:
        logger.error(f"Ошибка обновления настроек процессора: {e}")

    return Response(s.to_dict())


# ─── Записи ───────────────────────────────────────────────────────────────────

@api_view(['GET'])
def recordings_list(request):
    from django.conf import settings as django_settings
    clips_dir = str(django_settings.VIDEO_CLIPS_DIR)

    try:
        files = [
            f for f in os.listdir(clips_dir)
            if f.endswith('.avi') or f.endswith('.mp4')
        ]
        files.sort(reverse=True)

        recordings = []
        for f in files:
            filepath = os.path.join(clips_dir, f)
            size = os.path.getsize(filepath)
            mtime = os.path.getmtime(filepath)
            recordings.append({
                'filename': f,
                'path': f'/media/video_clips/{f}',
                'size': size,
                'size_mb': round(size / 1024 / 1024, 2),
                'modified': mtime,
            })

        return Response(recordings)
    except Exception as e:
        return Response({'error': str(e)}, status=500)


@api_view(['DELETE'])
def delete_recording(request, filename):
    from django.conf import settings as django_settings
    clips_dir = str(django_settings.VIDEO_CLIPS_DIR)

    filepath = os.path.join(clips_dir, filename)
    if not os.path.exists(filepath):
        return Response({'error': 'Файл не найден'}, status=404)

    # Проверка безопасности пути
    if not os.path.abspath(filepath).startswith(os.path.abspath(clips_dir)):
        return Response({'error': 'Недопустимый путь'}, status=400)

    os.remove(filepath)
    return Response(status=204)


# ─── Статус системы ───────────────────────────────────────────────────────────

@api_view(['GET'])
def system_status(request):
    try:
        from .consumers import get_video_processor
        proc = get_video_processor()
        stats = proc.get_stats()
    except Exception as e:
        stats = {'error': str(e)}

    import platform
    return Response({
        'processor': stats,
        'platform': platform.system(),
        'zones_count': DangerZone.objects.filter(is_active=True).count(),
        'violations_today': Violation.objects.filter(
            timestamp__date=timezone.now().date()
        ).count(),
    })


# ─── Камеры ───────────────────────────────────────────────────────────────────

@api_view(['GET'])
def available_cameras(request):
    import cv2
    cameras = []
    for i in range(6):
        cap = cv2.VideoCapture(i)
        if cap.isOpened():
            ret, _ = cap.read()
            if ret:
                cameras.append({'index': i, 'name': f'Камера {i}'})
            cap.release()
    return Response(cameras)


def _reload_zones():
    """Перезагрузка зон в видеопроцессоре"""
    try:
        from .consumers import get_video_processor
        proc = get_video_processor()
        zones = list(DangerZone.objects.filter(is_active=True).values(
            'id', 'name', 'zone_type', 'shape',
            'center_x', 'center_y', 'radius',
            'x1', 'y1', 'x2', 'y2', 'points',
            'requires_helmet', 'requires_vest',
            'requires_gloves', 'requires_glasses', 'color'
        ))
        proc.update_zones(zones)
    except Exception as e:
        logger.error(f"Ошибка перезагрузки зон: {e}")
