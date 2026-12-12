from django.db import models
from django.utils import timezone

from apps.accounts.models import Customer
from apps.catalog.models import Device, Promotion


class Booking(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Menunggu"
        APPROVED = "approved", "Disetujui"
        REJECTED = "rejected", "Ditolak"
        COMPLETED = "completed", "Selesai"
        CANCELLED = "cancelled", "Dibatalkan"

    class PaymentMethod(models.TextChoices):
        QRIS = "qris", "QRIS"
        COD = "cod", "COD"

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid", "Belum bayar"
        PENDING_VERIFICATION = "pending_verification", "Menunggu verifikasi"
        PAID = "paid", "Lunas"

    booking_code = models.CharField(max_length=32, unique=True)
    user = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="bookings", null=True, blank=True, db_column="user_id")
    device = models.ForeignKey(Device, on_delete=models.PROTECT, related_name="bookings")
    renter_name = models.CharField(max_length=120)
    renter_phone = models.CharField(max_length=20, blank=True)
    district = models.CharField(max_length=80)
    village = models.CharField(max_length=100, blank=True)
    start_date = models.DateField(null=True, blank=True)
    start_time = models.TimeField(null=True, blank=True)
    duration_days = models.PositiveSmallIntegerField(default=1)
    duration_unit = models.CharField(max_length=8, choices=(("hour", "Jam"), ("day", "Hari")), default="day")
    duration_value = models.PositiveSmallIntegerField(default=1)
    estimated_total = models.PositiveBigIntegerField(default=0)
    delivery_method = models.CharField(max_length=12, choices=(("outlet", "Outlet"), ("delivery", "Diantar")), default="outlet")
    shipping_fee = models.PositiveBigIntegerField(default=0)
    delivery_address = models.CharField(max_length=255, blank=True)
    promo = models.ForeignKey(Promotion, on_delete=models.SET_NULL, related_name="bookings", null=True, blank=True, db_column="promo_id")
    promo_code = models.CharField(max_length=80, blank=True)
    discount_amount = models.PositiveBigIntegerField(default=0)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    payment_method = models.CharField(max_length=8, choices=PaymentMethod.choices, default=PaymentMethod.COD)
    payment_status = models.CharField(max_length=24, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID)
    payment_proof = models.CharField(max_length=255, blank=True)
    midtrans_order_id = models.CharField(max_length=64, blank=True)
    midtrans_transaction_id = models.CharField(max_length=64, blank=True)
    qris_qr_url = models.TextField(blank=True)
    qris_qr_string = models.TextField(blank=True)
    qris_expires_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)
    admin_note = models.TextField(blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    rental_started_at = models.DateTimeField(null=True, blank=True)
    due_at = models.DateTimeField(null=True, blank=True)
    return_requested_at = models.DateTimeField(null=True, blank=True)
    returned_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "booking_bookings"
        ordering = ("-created_at",)


class ShippingRate(models.Model):
    district = models.CharField(max_length=80, unique=True)
    distance_km = models.DecimalField(max_digits=6, decimal_places=1, default=0)
    shipping_fee = models.PositiveBigIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "booking_shipping_rates"
        ordering = ("distance_km", "district")
