from rest_framework import serializers

from .models import Customer


class PublicCustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = (
            "id",
            "full_name",
            "username",
            "email",
            "role",
            "account_status",
            "phone",
            "wa_verified",
            "status_kyc",
            "catatan_kyc",
            "profile_photo",
        )
