@echo off
chcp 65001 > nul
echo ============================================
echo   SAFEGUARD — Система мониторинга безопасности
echo ============================================

python --version 2>nul
if errorlevel 1 (
    echo ОШИБКА: Python не найден. Установите Python 3.10+
    pause & exit /b 1
)

cd /d "%~dp0backend"

if not exist "db.sqlite3" (
    echo Инициализация базы данных...
    python manage.py migrate --run-syncdb
)

echo Запуск backend на порту 8000...
start "SAFEGUARD Backend" cmd /k "title SAFEGUARD Backend && python -m daphne -b 0.0.0.0 -p 8000 safety_monitor.asgi:application"

timeout /t 2 /nobreak > nul

cd /d "%~dp0frontend"

if not exist "node_modules" (
    echo Установка зависимостей frontend...
    npm install
)

echo Запуск frontend на порту 5173...
start "SAFEGUARD Frontend" cmd /k "title SAFEGUARD Frontend && npm run dev"

timeout /t 3 /nobreak > nul
echo.
echo  Система запущена!
echo  Откройте: http://localhost:5173
echo  Admin:    http://localhost:8000/admin
start http://localhost:5173
pause
