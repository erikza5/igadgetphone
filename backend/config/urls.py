from django.urls import include, path


urlpatterns = [
    path("api/v2/", include("apps.accounts.urls")),
    path("api/v2/", include("apps.bookings.urls")),
    path("api/v2/", include("apps.catalog.urls")),
    path("api/v2/", include("apps.payments.urls")),
]
