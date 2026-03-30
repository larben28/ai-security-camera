# SAFEGUARD — Система мониторинга безопасности

## Требования
- **Python 3.10, 3.11 или 3.12** (рекомендуется 3.11)
- **Node.js 18+**

> ⚠️ **Windows**: убедитесь что `python --version` показывает 3.10+

---

## Установка (Windows)

### Шаг 1 — Python зависимости

```bat
cd backend
pip install --upgrade pip setuptools wheel
pip install -r requirements.txt
```

### Шаг 2 — База данных

```bat
cd backend
python manage.py migrate
```

### Шаг 3 — Frontend (один раз)

```bat
cd frontend
npm install
```

### Шаг 4 — Модели нейросетей (папка backend/models/)

**SSD MobileNet (детекция людей):**

Скачайте и переименуйте:
- `mobilenet_iter_73000.caffemodel` → `SSD_MobileNet.caffemodel`
- `deploy.prototxt` → `SSD_MobileNet_prototxt.txt`

```
https://github.com/chuanqi305/MobileNet-SSD/raw/master/mobilenet_iter_73000.caffemodel
https://raw.githubusercontent.com/chuanqi305/MobileNet-SSD/master/deploy.prototxt
```

PPE детектор работает автоматически (YOLOv8n скачивается сам, или цветовой анализ без файлов).

---

## Запуск

**Двойной клик:** `start.bat`

**Или вручную:**
```bat
:: Терминал 1
cd backend
python -m daphne -b 0.0.0.0 -p 8000 safety_monitor.asgi:application

:: Терминал 2
cd frontend
npm run dev
```

Открыть: **http://localhost:5173**

---

## Решение проблем

**numpy ошибка при установке:**
```bat
pip install --upgrade pip setuptools wheel
pip install numpy
pip install -r requirements.txt
```

**manage.py not found:** Запускайте из папки `backend/`, не из корня.

**Порт занят:**
```bat
netstat -ano | findstr :8000
taskkill /PID <номер> /F
```
