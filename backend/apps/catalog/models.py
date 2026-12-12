from django.db import models
from django.utils import timezone


class Device(models.Model):
    slug = models.SlugField(max_length=80, unique=True)
    name = models.CharField(max_length=100)
    series = models.CharField(max_length=50)
    color = models.CharField(max_length=50, blank=True)
    storage = models.CharField(max_length=30, blank=True)
    rate_1h = models.PositiveBigIntegerField(default=0)
    rate_6h = models.PositiveBigIntegerField(default=0)
    rate_12h = models.PositiveBigIntegerField(default=0)
    daily_rate = models.PositiveBigIntegerField(default=0)
    stock_quantity = models.PositiveBigIntegerField(default=1)
    description = models.TextField(blank=True)
    image_path = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "catalog_devices"
        ordering = ("name",)


class Promotion(models.Model):
    class Type(models.TextChoices):
        DISCOUNT = "discount", "Diskon"
        BONUS = "bonus", "Bonus"
        SPECIAL = "special", "Spesial"

    title = models.CharField(max_length=140)
    description = models.TextField()
    promo_type = models.CharField(max_length=16, choices=Type.choices, default=Type.SPECIAL)
    promo_value = models.CharField(max_length=80, blank=True)
    starts_on = models.DateField(null=True, blank=True)
    ends_on = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "catalog_promotions"
        ordering = ("-created_at",)
