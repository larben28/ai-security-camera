from django.db import models
from django.utils import timezone
import json


class DangerZone(models.Model):
    ZONE_TYPES = [
        ('machine', 'Станок'),
        ('press', 'Пресс'),
        ('conveyor', 'Конвейер'),
        ('storage', 'Склад'),
        ('chemical', 'Химическая зона'),
        ('electrical', 'Электрощит'),
        ('other', 'Другое'),
    ]
    ZONE_SHAPES = [
        ('circle', 'Круг'),
        ('rectangle', 'Прямоугольник'),
        ('polygon', 'Полигон'),
    ]

    name = models.CharField(max_length=100, verbose_name='Название')
    zone_type = models.CharField(max_length=20, choices=ZONE_TYPES, default='other')
    shape = models.CharField(max_length=20, choices=ZONE_SHAPES, default='circle')

    # For circle zones
    center_x = models.IntegerField(default=0)
    center_y = models.IntegerField(default=0)
    radius = models.IntegerField(default=50)

    # For rectangle zones
    x1 = models.IntegerField(default=0)
    y1 = models.IntegerField(default=0)
    x2 = models.IntegerField(default=100)
    y2 = models.IntegerField(default=100)

    # For polygon zones (JSON list of points)
    points = models.TextField(default='[]')

    # PPE requirements for this zone
    requires_helmet = models.BooleanField(default=True)
    requires_vest = models.BooleanField(default=True)
    requires_gloves = models.BooleanField(default=False)
    requires_glasses = models.BooleanField(default=False)

    color = models.CharField(max_length=7, default='#FF4444')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        verbose_name = 'Опасная зона'
        verbose_name_plural = 'Опасные зоны'

    def __str__(self):
        return self.name

    def get_points(self):
        try:
            return json.loads(self.points)
        except:
            return []

    def set_points(self, pts):
        self.points = json.dumps(pts)

    def contains_point(self, x, y):
        if self.shape == 'circle':
            dx = x - self.center_x
            dy = y - self.center_y
            return (dx * dx + dy * dy) <= self.radius ** 2
        elif self.shape == 'rectangle':
            return self.x1 <= x <= self.x2 and self.y1 <= y <= self.y2
        elif self.shape == 'polygon':
            pts = self.get_points()
            if len(pts) < 3:
                return False
            import cv2
            import numpy as np
            contour = np.array(pts, dtype=np.float32)
            result = cv2.pointPolygonTest(contour, (float(x), float(y)), False)
            return result >= 0
        return False

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'zone_type': self.zone_type,
            'shape': self.shape,
            'center_x': self.center_x,
            'center_y': self.center_y,
            'radius': self.radius,
            'x1': self.x1,
            'y1': self.y1,
            'x2': self.x2,
            'y2': self.y2,
            'points': self.get_points(),
            'requires_helmet': self.requires_helmet,
            'requires_vest': self.requires_vest,
            'requires_gloves': self.requires_gloves,
            'requires_glasses': self.requires_glasses,
            'color': self.color,
            'is_active': self.is_active,
        }


class Violation(models.Model):
    VIOLATION_TYPES = [
        ('zone_intrusion', 'Проникновение в зону'),
        ('no_helmet', 'Отсутствие каски'),
        ('no_vest', 'Отсутствие жилета'),
        ('no_gloves', 'Отсутствие перчаток'),
        ('no_glasses', 'Отсутствие очков'),
        ('ppe_violation', 'Нарушение СИЗ'),
    ]

    zone = models.ForeignKey(DangerZone, on_delete=models.SET_NULL, null=True, blank=True,
                             related_name='violations', verbose_name='Зона')
    violation_type = models.CharField(max_length=30, choices=VIOLATION_TYPES, default='zone_intrusion')
    timestamp = models.DateTimeField(default=timezone.now)
    duration = models.FloatField(default=0.0, verbose_name='Длительность (сек)')
    person_count = models.IntegerField(default=1, verbose_name='Кол-во человек')
    video_path = models.CharField(max_length=500, blank=True, verbose_name='Путь к видео')
    thumbnail_path = models.CharField(max_length=500, blank=True, verbose_name='Превью')
    ppe_missing = models.TextField(default='[]', verbose_name='Отсутствующие СИЗ')
    confidence = models.FloatField(default=0.0)
    is_resolved = models.BooleanField(default=False)

    class Meta:
        verbose_name = 'Нарушение'
        verbose_name_plural = 'Нарушения'
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.get_violation_type_display()} - {self.timestamp.strftime('%d.%m.%Y %H:%M')}"

    def get_ppe_missing(self):
        try:
            return json.loads(self.ppe_missing)
        except:
            return []

    def to_dict(self):
        return {
            'id': self.id,
            'zone_name': self.zone.name if self.zone else 'Неизвестно',
            'zone_id': self.zone.id if self.zone else None,
            'violation_type': self.violation_type,
            'violation_type_display': self.get_violation_type_display(),
            'timestamp': self.timestamp.isoformat(),
            'duration': self.duration,
            'person_count': self.person_count,
            'video_path': self.video_path,
            'thumbnail_path': self.thumbnail_path,
            'ppe_missing': self.get_ppe_missing(),
            'confidence': self.confidence,
            'is_resolved': self.is_resolved,
        }


class MonitoringSession(models.Model):
    started_at = models.DateTimeField(default=timezone.now)
    ended_at = models.DateTimeField(null=True, blank=True)
    source_type = models.CharField(max_length=20, default='camera')
    source_path = models.CharField(max_length=500, blank=True)
    total_violations = models.IntegerField(default=0)

    class Meta:
        verbose_name = 'Сессия мониторинга'
        ordering = ['-started_at']


class AppSettings(models.Model):
    """Singleton settings model"""
    confidence_threshold = models.FloatField(default=0.5)
    ppe_confidence_threshold = models.FloatField(default=0.4)
    sound_enabled = models.BooleanField(default=True)
    recording_enabled = models.BooleanField(default=True)
    enhanced_detection = models.BooleanField(default=True)
    buffer_seconds = models.IntegerField(default=5)
    post_violation_seconds = models.IntegerField(default=3)
    camera_index = models.IntegerField(default=0)

    class Meta:
        verbose_name = 'Настройки'

    @classmethod
    def get_settings(cls):
        obj, _ = cls.objects.get_or_create(id=1)
        return obj

    def to_dict(self):
        return {
            'confidence_threshold': self.confidence_threshold,
            'ppe_confidence_threshold': self.ppe_confidence_threshold,
            'sound_enabled': self.sound_enabled,
            'recording_enabled': self.recording_enabled,
            'enhanced_detection': self.enhanced_detection,
            'buffer_seconds': self.buffer_seconds,
            'post_violation_seconds': self.post_violation_seconds,
            'camera_index': self.camera_index,
        }
