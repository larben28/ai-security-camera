from django.contrib import admin
from .models import DangerZone, Violation, AppSettings, MonitoringSession


@admin.register(DangerZone)
class DangerZoneAdmin(admin.ModelAdmin):
    list_display = ['name', 'zone_type', 'shape', 'is_active', 'created_at']
    list_filter = ['zone_type', 'shape', 'is_active']
    search_fields = ['name']


@admin.register(Violation)
class ViolationAdmin(admin.ModelAdmin):
    list_display = ['zone', 'violation_type', 'timestamp', 'person_count', 'is_resolved']
    list_filter = ['violation_type', 'is_resolved']
    date_hierarchy = 'timestamp'


@admin.register(AppSettings)
class AppSettingsAdmin(admin.ModelAdmin):
    pass


@admin.register(MonitoringSession)
class MonitoringSessionAdmin(admin.ModelAdmin):
    list_display = ['started_at', 'ended_at', 'source_type', 'total_violations']
