from rest_framework import serializers

from .models import Device, Promotion


class DeviceSerializer(serializers.ModelSerializer):
    available_stock = serializers.IntegerField(read_only=True)

    class Meta:
        model = Device
        fields = (
            "id",
            "slug",
            "name",
            "series",
            "color",
            "storage",
            "rate_1h",
            "rate_6h",
            "rate_12h",
            "daily_rate",
            "stock_quantity",
            "available_stock",
            "description",
            "image_path",
            "is_active",
        )


class PromotionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Promotion
        fields = ("id", "title", "description", "promo_type", "promo_value", "starts_on", "ends_on", "is_active")
