"""
PPE (Personal Protective Equipment) Detector
Детектор средств индивидуальной защиты (СИЗ)

Детектирует:
- Каска (hard hat)
- Защитный жилет (safety vest)
- Перчатки (gloves)
- Защитные очки (safety glasses)

Использует YOLOv8 или цветовой анализ как fallback.
"""

import cv2
import numpy as np
import logging
from dataclasses import dataclass
from typing import List, Optional, Tuple
import os

logger = logging.getLogger(__name__)


@dataclass
class PPEDetection:
    """Результат детекции СИЗ для одного человека"""
    person_bbox: Tuple[int, int, int, int]  # (x1, y1, x2, y2)
    has_helmet: Optional[bool] = None
    has_vest: Optional[bool] = None
    has_gloves: Optional[bool] = None
    has_glasses: Optional[bool] = None
    helmet_confidence: float = 0.0
    vest_confidence: float = 0.0
    gloves_confidence: float = 0.0
    glasses_confidence: float = 0.0
    missing_ppe: List[str] = None

    def __post_init__(self):
        if self.missing_ppe is None:
            self.missing_ppe = []

    def get_missing_for_zone(self, zone) -> List[str]:
        """Возвращает список отсутствующих СИЗ для данной зоны"""
        missing = []
        if zone.requires_helmet and self.has_helmet is False:
            missing.append('helmet')
        if zone.requires_vest and self.has_vest is False:
            missing.append('vest')
        if zone.requires_gloves and self.has_gloves is False:
            missing.append('gloves')
        if zone.requires_glasses and self.has_glasses is False:
            missing.append('glasses')
        return missing

    @property
    def is_compliant(self) -> bool:
        return len(self.missing_ppe) == 0


class PPEDetector:
    """
    Детектор СИЗ с поддержкой YOLO и цветового анализа.
    
    Приоритет:
    1. Кастомная модель PPE (если файл существует)
    2. YOLOv8 общая модель (автоскачивание)  
    3. Цветовой анализ (всегда доступен)
    """

    # PPE классы для YOLOv8-PPE моделей (Roboflow/HuggingFace)
    PPE_CLASS_MAP = {
        'hardhat': 'helmet',
        'hard hat': 'helmet',
        'helmet': 'helmet',
        'safety helmet': 'helmet',
        'no-hardhat': 'no_helmet',
        'no hardhat': 'no_helmet',
        'no helmet': 'no_helmet',
        'safety vest': 'vest',
        'vest': 'vest',
        'safety-vest': 'vest',
        'no-safety vest': 'no_vest',
        'no vest': 'no_vest',
        'gloves': 'gloves',
        'safety gloves': 'gloves',
        'no-gloves': 'no_gloves',
        'no gloves': 'no_gloves',
        'glasses': 'glasses',
        'safety glasses': 'glasses',
        'goggles': 'glasses',
        'no-glasses': 'no_glasses',
        'no glasses': 'no_glasses',
        'person': 'person',
    }

    def __init__(self, model_path: Optional[str] = None, confidence: float = 0.4):
        self.confidence = confidence
        self.model = None
        self.model_type = None
        self._load_model(model_path)

    def _load_model(self, model_path: Optional[str] = None):
        """Попытка загрузки модели в порядке приоритета"""
        # 1. Попытка загрузить кастомную PPE модель
        if model_path and os.path.exists(model_path):
            try:
                from ultralytics import YOLO
                self.model = YOLO(model_path)
                self.model_type = 'custom_ppe'
                logger.info(f"Загружена кастомная PPE модель: {model_path}")
                return
            except Exception as e:
                logger.warning(f"Не удалось загрузить кастомную модель: {e}")

        # 2. Попытка загрузить YOLOv8 nano (быстрая, небольшая)
        try:
            from ultralytics import YOLO
            self.model = YOLO('yolov8n.pt')
            self.model_type = 'yolo_general'
            logger.info("Загружена YOLOv8n модель для детекции")
            return
        except Exception as e:
            logger.warning(f"Не удалось загрузить YOLOv8: {e}")

        # 3. Fallback на цветовой анализ
        self.model_type = 'color_analysis'
        logger.info("Используется цветовой анализ для детекции СИЗ")

    def detect(self, frame: np.ndarray,
               person_bboxes: List[Tuple[int, int, int, int]]) -> List[PPEDetection]:
        """
        Детекция СИЗ для списка персон.
        
        Args:
            frame: BGR кадр
            person_bboxes: Список bounding box'ов персон (x1,y1,x2,y2)
            
        Returns:
            Список PPEDetection для каждой персоны
        """
        if not person_bboxes:
            return []

        if self.model_type in ('custom_ppe', 'yolo_general'):
            return self._detect_yolo(frame, person_bboxes)
        else:
            return self._detect_color_analysis(frame, person_bboxes)

    def _detect_yolo(self, frame: np.ndarray,
                     person_bboxes: List[Tuple]) -> List[PPEDetection]:
        """Детекция через YOLO"""
        try:
            results = self.model(frame, conf=self.confidence, verbose=False)
            detections = []

            for bbox in person_bboxes:
                ppe = self._analyze_person_region_yolo(results, bbox, frame)
                detections.append(ppe)

            return detections
        except Exception as e:
            logger.error(f"Ошибка YOLO детекции: {e}")
            return self._detect_color_analysis(frame, person_bboxes)

    def _analyze_person_region_yolo(self, results, person_bbox: Tuple,
                                    frame: np.ndarray) -> PPEDetection:
        """Анализ области персоны на наличие СИЗ через YOLO"""
        px1, py1, px2, py2 = person_bbox
        ppe = PPEDetection(person_bbox=person_bbox)

        found = {
            'helmet': False, 'no_helmet': False,
            'vest': False, 'no_vest': False,
            'gloves': False, 'no_gloves': False,
            'glasses': False, 'no_glasses': False,
        }
        conf = {k: 0.0 for k in found}

        for result in results:
            if result.boxes is None:
                continue
            for box in result.boxes:
                bx1, by1, bx2, by2 = map(int, box.xyxy[0].tolist())
                box_conf = float(box.conf[0])

                # Получаем имя класса
                if result.names and int(box.cls[0]) in result.names:
                    class_name = result.names[int(box.cls[0])].lower()
                else:
                    continue

                mapped = self.PPE_CLASS_MAP.get(class_name)
                if not mapped or mapped == 'person':
                    continue

                # Проверяем перекрытие с областью персоны
                ix1 = max(px1, bx1)
                iy1 = max(py1, by1)
                ix2 = min(px2, bx2)
                iy2 = min(py2, by2)

                if ix2 > ix1 and iy2 > iy1:
                    intersection = (ix2 - ix1) * (iy2 - iy1)
                    box_area = (bx2 - bx1) * (by2 - by1)
                    if box_area > 0 and intersection / box_area > 0.3:
                        if box_conf > conf.get(mapped, 0):
                            found[mapped] = True
                            conf[mapped] = box_conf

        # Определяем наличие СИЗ
        ppe.has_helmet = found['helmet'] or (not found['no_helmet'] and not found['helmet'])
        if found['no_helmet']:
            ppe.has_helmet = False
        elif found['helmet']:
            ppe.has_helmet = True
        else:
            ppe.has_helmet = None  # неизвестно

        ppe.has_vest = self._resolve_ppe(found['vest'], found['no_vest'])
        ppe.has_gloves = self._resolve_ppe(found['gloves'], found['no_gloves'])
        ppe.has_glasses = self._resolve_ppe(found['glasses'], found['no_glasses'])

        ppe.helmet_confidence = conf.get('helmet', conf.get('no_helmet', 0))
        ppe.vest_confidence = conf.get('vest', conf.get('no_vest', 0))
        ppe.gloves_confidence = conf.get('gloves', conf.get('no_gloves', 0))
        ppe.glasses_confidence = conf.get('glasses', conf.get('no_glasses', 0))

        # Если YOLO не обнаружил ничего про СИЗ - используем цветовой анализ как дополнение
        if ppe.has_helmet is None:
            color_result = self._analyze_head_region(frame, person_bbox)
            ppe.has_helmet = color_result['has_helmet']
            ppe.helmet_confidence = color_result['helmet_confidence']

        if ppe.has_vest is None:
            color_result = self._analyze_torso_region(frame, person_bbox)
            ppe.has_vest = color_result['has_vest']
            ppe.vest_confidence = color_result['vest_confidence']

        return ppe

    def _resolve_ppe(self, detected: bool, not_detected: bool) -> Optional[bool]:
        if detected:
            return True
        if not_detected:
            return False
        return None  # неизвестно

    def _detect_color_analysis(self, frame: np.ndarray,
                               person_bboxes: List[Tuple]) -> List[PPEDetection]:
        """Детекция СИЗ через цветовой анализ"""
        results = []
        for bbox in person_bboxes:
            ppe = PPEDetection(person_bbox=bbox)
            head_result = self._analyze_head_region(frame, bbox)
            torso_result = self._analyze_torso_region(frame, bbox)
            hands_result = self._analyze_hands_region(frame, bbox)

            ppe.has_helmet = head_result['has_helmet']
            ppe.helmet_confidence = head_result['helmet_confidence']
            ppe.has_vest = torso_result['has_vest']
            ppe.vest_confidence = torso_result['vest_confidence']
            ppe.has_gloves = hands_result['has_gloves']
            ppe.gloves_confidence = hands_result['gloves_confidence']
            ppe.has_glasses = None  # сложно определить цветовым анализом

            results.append(ppe)
        return results

    def _analyze_head_region(self, frame: np.ndarray, bbox: Tuple) -> dict:
        """Анализ области головы на наличие каски"""
        x1, y1, x2, y2 = bbox
        h = y2 - y1
        
        # Верхняя 20% области персоны = голова
        head_y2 = y1 + int(h * 0.2)
        head_y2 = min(head_y2, frame.shape[0])
        head_x1 = max(0, x1)
        head_x2 = min(x2, frame.shape[1])
        head_y1 = max(0, y1)

        if head_y2 <= head_y1 or head_x2 <= head_x1:
            return {'has_helmet': None, 'helmet_confidence': 0.0}

        region = frame[head_y1:head_y2, head_x1:head_x2]
        if region.size == 0:
            return {'has_helmet': None, 'helmet_confidence': 0.0}

        hsv = cv2.cvtColor(region, cv2.COLOR_BGR2HSV)

        # Типичные цвета касок: желтый, белый, красный, синий, оранжевый
        helmet_masks = [
            cv2.inRange(hsv, np.array([20, 100, 100]), np.array([35, 255, 255])),  # Желтый
            cv2.inRange(hsv, np.array([0, 0, 200]), np.array([180, 30, 255])),     # Белый
            cv2.inRange(hsv, np.array([0, 150, 100]), np.array([10, 255, 255])),   # Красный
            cv2.inRange(hsv, np.array([100, 100, 100]), np.array([130, 255, 255])), # Синий
            cv2.inRange(hsv, np.array([10, 150, 100]), np.array([20, 255, 255])),  # Оранжевый
        ]

        combined_mask = np.zeros(region.shape[:2], dtype=np.uint8)
        for mask in helmet_masks:
            combined_mask = cv2.bitwise_or(combined_mask, mask)

        total_pixels = region.shape[0] * region.shape[1]
        helmet_pixels = cv2.countNonZero(combined_mask)
        ratio = helmet_pixels / total_pixels if total_pixels > 0 else 0

        has_helmet = ratio > 0.25
        confidence = min(ratio * 2, 1.0)

        return {'has_helmet': has_helmet, 'helmet_confidence': confidence}

    def _analyze_torso_region(self, frame: np.ndarray, bbox: Tuple) -> dict:
        """Анализ области торса на наличие жилета"""
        x1, y1, x2, y2 = bbox
        h = y2 - y1

        # Средняя часть (20%-70%) = торс
        torso_y1 = y1 + int(h * 0.2)
        torso_y2 = y1 + int(h * 0.7)
        torso_y1 = max(0, torso_y1)
        torso_y2 = min(torso_y2, frame.shape[0])
        torso_x1 = max(0, x1)
        torso_x2 = min(x2, frame.shape[1])

        if torso_y2 <= torso_y1 or torso_x2 <= torso_x1:
            return {'has_vest': None, 'vest_confidence': 0.0}

        region = frame[torso_y1:torso_y2, torso_x1:torso_x2]
        if region.size == 0:
            return {'has_vest': None, 'vest_confidence': 0.0}

        hsv = cv2.cvtColor(region, cv2.COLOR_BGR2HSV)

        # Жилеты: ярко-желтый, оранжевый, зеленый (хай-вис)
        vest_masks = [
            cv2.inRange(hsv, np.array([25, 200, 200]), np.array([35, 255, 255])),  # Ярко-желтый
            cv2.inRange(hsv, np.array([10, 200, 200]), np.array([25, 255, 255])),  # Оранжевый
            cv2.inRange(hsv, np.array([60, 200, 150]), np.array([80, 255, 255])),  # Зеленый
        ]

        combined = np.zeros(region.shape[:2], dtype=np.uint8)
        for mask in vest_masks:
            combined = cv2.bitwise_or(combined, mask)

        total_pixels = region.shape[0] * region.shape[1]
        vest_pixels = cv2.countNonZero(combined)
        ratio = vest_pixels / total_pixels if total_pixels > 0 else 0

        has_vest = ratio > 0.15
        confidence = min(ratio * 3, 1.0)

        return {'has_vest': has_vest, 'vest_confidence': confidence}

    def _analyze_hands_region(self, frame: np.ndarray, bbox: Tuple) -> dict:
        """Анализ области рук на наличие перчаток"""
        x1, y1, x2, y2 = bbox
        h = y2 - y1

        # Нижняя часть (60%-90%) = руки
        hands_y1 = y1 + int(h * 0.6)
        hands_y2 = y1 + int(h * 0.9)
        hands_y1 = max(0, hands_y1)
        hands_y2 = min(hands_y2, frame.shape[0])
        hands_x1 = max(0, x1)
        hands_x2 = min(x2, frame.shape[1])

        if hands_y2 <= hands_y1 or hands_x2 <= hands_x1:
            return {'has_gloves': None, 'gloves_confidence': 0.0}

        region = frame[hands_y1:hands_y2, hands_x1:hands_x2]
        if region.size == 0:
            return {'has_gloves': None, 'gloves_confidence': 0.0}

        hsv = cv2.cvtColor(region, cv2.COLOR_BGR2HSV)

        # Перчатки: синие, черные, оранжевые, желтые
        glove_masks = [
            cv2.inRange(hsv, np.array([100, 80, 50]), np.array([130, 255, 200])),  # Синие
            cv2.inRange(hsv, np.array([0, 0, 0]), np.array([180, 50, 60])),        # Черные
            cv2.inRange(hsv, np.array([10, 150, 150]), np.array([20, 255, 255])),  # Оранжевые
        ]

        combined = np.zeros(region.shape[:2], dtype=np.uint8)
        for mask in glove_masks:
            combined = cv2.bitwise_or(combined, mask)

        total_pixels = region.shape[0] * region.shape[1]
        glove_pixels = cv2.countNonZero(combined)
        ratio = glove_pixels / total_pixels if total_pixels > 0 else 0

        has_gloves = ratio > 0.20
        confidence = min(ratio * 2.5, 1.0)

        return {'has_gloves': has_gloves, 'gloves_confidence': confidence}

    def draw_ppe_annotations(self, frame: np.ndarray,
                             ppe_detections: List[PPEDetection]) -> np.ndarray:
        """Отрисовка аннотаций СИЗ на кадре"""
        for ppe in ppe_detections:
            x1, y1, x2, y2 = ppe.person_bbox

            # Иконки СИЗ справа от персоны
            icon_x = x2 + 5
            icon_y = y1
            icon_size = 20
            spacing = 25

            ppe_items = [
                ('H', ppe.has_helmet, 'Каска'),
                ('V', ppe.has_vest, 'Жилет'),
                ('G', ppe.has_gloves, 'Перчатки'),
                ('E', ppe.has_glasses, 'Очки'),
            ]

            for i, (icon, status, name) in enumerate(ppe_items):
                if status is None:
                    color = (128, 128, 128)  # Серый = неизвестно
                elif status:
                    color = (0, 255, 0)  # Зеленый = есть
                else:
                    color = (0, 0, 255)  # Красный = нет

                cy = icon_y + i * spacing
                cx = icon_x

                # Круглый бейдж
                cv2.circle(frame, (cx + icon_size // 2, cy + icon_size // 2),
                           icon_size // 2, color, -1)
                cv2.putText(frame, icon,
                            (cx + icon_size // 2 - 5, cy + icon_size // 2 + 5),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 2)

        return frame
