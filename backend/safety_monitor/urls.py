from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from django.http import JsonResponse


def root_view(request):
    return JsonResponse({
        'service': 'SAFEGUARD API',
        'status': 'running',
        'frontend_url': 'http://localhost:5173',
        'admin_url': 'http://localhost:8000/admin/',
        'api_url': 'http://localhost:8000/api/',
        'note': 'Open http://localhost:5173 in your browser'
    })


urlpatterns = [
    path('', root_view),
    path('admin/', admin.site.urls),
    path('api/', include('detection.urls')),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
