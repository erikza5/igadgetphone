from rest_framework import serializers

from .models import Booking


class BookingSerializer(serializers.ModelSerializer):
    unit_name = serializers.CharField(source="device.name", read_only=True)
    unit_image = serializers.CharField(source="device.image_path", read_only=True)
    promo_id = serializers.IntegerField(read_only=True)
    user_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = Booking
        fields = (
            "id",
            "user_id",
            "booking_code",
            "device",
            "unit_name",
            "unit_image",
            "renter_name",
            "renter_phone",
            "district",
            "village",
            "start_date",
            "start_time",
            "duration_days",
            "duration_unit",
            "duration_value",
            "estimated_total",
            "delivery_method",
            "shipping_fee",
            "delivery_address",
            "promo_id",
            "promo_code",
            "discount_amount",
            "status",
            "payment_method",
            "payment_status",
            "payment_proof",
            "midtrans_order_id",
            "qris_qr_url",
            "qris_qr_string",
            "qris_expires_at",
            "notes",
            "admin_note",
            "approved_at",
            "rental_started_at",
            "due_at",
            "return_requested_at",
            "returned_at",
            "created_at",
        )
        read_only_fields = fields
