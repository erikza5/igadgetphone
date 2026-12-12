from django.conf import settings
from django.http import HttpResponse
from django.utils.cache import patch_vary_headers


class LocalFrontendCorsMiddleware:
    """Allow the local React preview to call Django on its own port."""

    def __init__(self, get_response):
        self.get_response = get_response
        self.allowed_origins = set(getattr(settings, "CORS_ALLOWED_ORIGINS", []))

    def __call__(self, request):
        origin = request.headers.get("Origin", "")
        if request.method == "OPTIONS" and origin in self.allowed_origins:
            response = HttpResponse(status=204)
        else:
            response = self.get_response(request)

        if origin in self.allowed_origins:
            response["Access-Control-Allow-Origin"] = origin
            response["Access-Control-Allow-Credentials"] = "true"
            response["Access-Control-Allow-Methods"] = "GET, POST, PATCH, OPTIONS"
            response["Access-Control-Allow-Headers"] = "Accept, Content-Type, X-CSRFToken"
            patch_vary_headers(response, ["Origin"])
        return response
