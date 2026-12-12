from django.urls import path

from .views import MidtransWebhookView, QrisStatusView


urlpatterns = [
    path("payments/midtrans/webhook/", MidtransWebhookView.as_view(), name="midtrans-webhook"),
    path("payments/qris/status/", QrisStatusView.as_view(), name="qris-status"),
]
