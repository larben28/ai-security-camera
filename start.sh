#!/bin/bash
# Запуск всего проекта

set -e

echo "🏭 SAFEGUARD — запуск системы..."

# Backend
echo "▶ Запуск backend..."
cd backend
python manage.py migrate --run-syncdb 2>/dev/null || true
daphne -b 0.0.0.0 -p 8000 safety_monitor.asgi:application &
BACKEND_PID=$!

# Frontend
echo "▶ Запуск frontend..."
cd ../frontend
npm run dev &
FRONTEND_PID=$!

echo "✅ Система запущена!"
echo "   Frontend: http://localhost:5173"
echo "   Backend:  http://localhost:8000"
echo "   Admin:    http://localhost:8000/admin"
echo ""
echo "Нажмите Ctrl+C для остановки..."

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null" EXIT
wait
