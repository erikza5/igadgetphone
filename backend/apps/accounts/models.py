from django.db import models
from django.utils import timezone


class Customer(models.Model):
    class Role(models.TextChoices):
        ADMIN = "admin", "Admin"
        CUSTOMER = "customer", "Pelanggan"

    class KycStatus(models.TextChoices):
        NEW = "belum", "Belum"
        REVIEW = "menunggu", "Menunggu"
        VERIFIED = "terverifikasi", "Terverifikasi"
        REJECTED = "ditolak", "Ditolak"

    class AccountStatus(models.TextChoices):
        ACTIVE = "active", "Aktif"
        SUSPENDED = "suspended", "Suspend"
        BANNED = "banned", "Banned"

    full_name = models.CharField(max_length=120)
    username = models.CharField(max_length=60, unique=True)
    email = models.EmailField(max_length=120, unique=True, null=True, blank=True)
    password_hash = models.CharField(max_length=255)
    role = models.CharField(max_length=8, choices=Role.choices, default=Role.CUSTOMER)
    account_status = models.CharField(max_length=12, choices=AccountStatus.choices, default=AccountStatus.ACTIVE)
    account_status_note = models.CharField(max_length=255, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    wa_verified = models.BooleanField(default=False)
    wa_otp_hash = models.CharField(max_length=255, blank=True)
    wa_otp_expires = models.DateTimeField(null=True, blank=True)
    wa_otp_target = models.CharField(max_length=32, blank=True)
    nik = models.CharField(max_length=20, blank=True)
    birth_place = models.CharField(max_length=80, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    marital_status = models.CharField(max_length=30, blank=True)
    kecamatan = models.CharField(max_length=60, blank=True)
    alamat = models.CharField(max_length=255, blank=True)
    ktp_file = models.CharField(max_length=255, blank=True)
    selfie_file = models.CharField(max_length=255, null=True, blank=True)
    face_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    liveness_passed = models.BooleanField(null=True, blank=True)
    ocr_completed = models.BooleanField(null=True, blank=True)
    kyc_consent_at = models.DateTimeField(null=True, blank=True)
    status_kyc = models.CharField(max_length=16, choices=KycStatus.choices, default=KycStatus.NEW)
    catatan_kyc = models.CharField(max_length=255, blank=True)
    profile_photo = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "accounts_customers"

    @property
    def is_authenticated(self):
        return True

    @property
    def is_anonymous(self):
        return False

    @property
    def is_active(self):
        return self.account_status == self.AccountStatus.ACTIVE


class Notification(models.Model):
    recipient = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=32)
    title = models.CharField(max_length=120)
    message = models.CharField(max_length=255)
    target_url = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "accounts_notifications"
        ordering = ("-created_at", "-id")
        indexes = [models.Index(fields=("recipient", "read_at", "created_at"), name="acct_notif_inbox_idx")]


class WebPushSubscription(models.Model):
    recipient = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name="push_subscriptions")
    endpoint = models.URLField(max_length=2048, unique=True)
    p256dh = models.CharField(max_length=255)
    auth = models.CharField(max_length=128)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "accounts_push_subscriptions"
