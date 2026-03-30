from django.urls import path
from . import views

urlpatterns = [
    # Зоны
    path('zones/', views.zones_list, name='zones-list'),
    path('zones/<int:pk>/', views.zone_detail, name='zone-detail'),

    # Нарушения
    path('violations/', views.violations_list, name='violations-list'),
    path('violations/<int:pk>/resolve/', views.resolve_violation, name='violation-resolve'),

    # Статистика
    path('statistics/', views.statistics, name='statistics'),

    # Настройки
    path('settings/', views.settings_view, name='settings'),

    # Записи
    path('recordings/', views.recordings_list, name='recordings-list'),
    path('recordings/<str:filename>/', views.delete_recording, name='recording-delete'),

    # Система
    path('status/', views.system_status, name='system-status'),
    path('cameras/', views.available_cameras, name='cameras'),
]
