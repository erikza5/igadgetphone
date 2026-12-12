from django.urls import path

from .views import CatalogView, HealthView
from .admin_views import AdminCatalogView, AdminPrivateMediaView, AdminReportView, AdminShippingView, AdminUserStatusView, AdminUsersView


urlpatterns = [
    path("health/", HealthView.as_view(), name="api-health"),
    path("catalog/", CatalogView.as_view(), name="api-catalog"),
    path("admin/catalog/", AdminCatalogView.as_view(), name="api-admin-catalog"),
    path("admin/shipping-rates/", AdminShippingView.as_view(), name="api-admin-shipping"),
    path("admin/users/", AdminUsersView.as_view(), name="api-admin-users"),
    path("admin/users/<int:user_id>/kyc/", AdminUsersView.as_view(), name="api-admin-user-kyc"),
    path("admin/users/<int:user_id>/status/", AdminUserStatusView.as_view(), name="api-admin-user-status"),
    path("admin/users/<int:user_id>/media/<str:kind>/", AdminPrivateMediaView.as_view(), name="api-admin-private-media"),
    path("admin/reports/", AdminReportView.as_view(), name="api-admin-reports"),
]
