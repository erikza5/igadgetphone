from django.db.models import Count, F, Q, Value
from django.db.models.functions import Greatest
from django.utils import timezone
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.bookings.models import Booking
from config.cache import safe_get, safe_set

from .models import Device, Promotion
from .serializers import DeviceSerializer, PromotionSerializer


class HealthView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"ok": True, "service": "igadget-api", "version": "v2"})


class CatalogView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        cached_payload = safe_get("public-catalog-v1")
        if cached_payload is not None:
            return Response(cached_payload)
        now = timezone.now()
        reserved = Q(bookings__returned_at__isnull=True) & (
            Q(bookings__status=Booking.Status.APPROVED)
            | (
                Q(bookings__status=Booking.Status.PENDING)
                & (
                    ~Q(bookings__payment_method=Booking.PaymentMethod.QRIS)
                    | Q(bookings__payment_status=Booking.PaymentStatus.PAID)
                    | Q(bookings__qris_expires_at__gt=now)
                )
            )
        )
        units = (
            Device.objects.filter(is_active=True)
            .annotate(reserved_count=Count("bookings", filter=reserved, distinct=True))
            .annotate(available_stock=Greatest(F("stock_quantity") - F("reserved_count"), Value(0)))
        )
        today = timezone.localdate()
        promos = Promotion.objects.filter(is_active=True).filter(
            Q(starts_on__isnull=True) | Q(starts_on__lte=today),
            Q(ends_on__isnull=True) | Q(ends_on__gte=today),
        )
        payload = {
            "ok": True,
            "data": {
                "units": DeviceSerializer(units, many=True).data,
                "promos": PromotionSerializer(promos, many=True).data,
            },
        }
        safe_set("public-catalog-v1", payload, timeout=30)
        return Response(payload)
