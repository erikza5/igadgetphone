import json
import math
import re
import secrets
from datetime import date, datetime, time, timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from apps.accounts.models import Customer
from apps.accounts.notifications import notify_admins
from apps.catalog.models import Device, Promotion
from apps.payments.services import MidtransError, charge_qris

from .models import Booking, ShippingRate


class BookingInputError(ValueError):
    pass


def _village_map():
    try:
        return json.loads(settings.SUMENEP_VILLAGES_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise BookingInputError("Data kecamatan/desa belum dapat dimuat.") from error


def _duration(data):
    package = str(data.get("duration_package", "")).strip()
    match = re.fullmatch(r"(1|6|12|24)_hour", package)
    if match:
        return "hour", int(match.group(1)), 1
    match = re.fullmatch(r"([1-9]|[12][0-9]|30)_day", package)
    if match:
        days = int(match.group(1))
        return "day", days, days
    try:
        legacy_days = int(data.get("duration_days", 0))
    except (TypeError, ValueError):
        legacy_days = 0
    if 1 <= legacy_days <= 30:
        return "day", legacy_days, legacy_days
    raise BookingInputError("Paket durasi booking tidak valid.")


def _booking_active_query(now):
    return Q(returned_at__isnull=True) & (
        Q(status=Booking.Status.APPROVED)
        | (
            Q(status=Booking.Status.PENDING)
            & (
                ~Q(payment_method=Booking.PaymentMethod.QRIS)
                | Q(payment_status=Booking.PaymentStatus.PAID)
                | Q(qris_expires_at__gt=now)
            )
        )
    )


def _calculate_base_total(device, unit, value):
    if unit == "hour":
        rate = {1: device.rate_1h, 6: device.rate_6h, 12: device.rate_12h, 24: device.daily_rate}.get(value, 0)
        return int(rate)
    return int(device.daily_rate) * value


def _discount_for(total, promo):
    if not promo or promo.promo_type != Promotion.Type.DISCOUNT or not promo.promo_value:
        return 0
    value = promo.promo_value.strip()
    if value.endswith("%"):
        try:
            percent = min(100.0, max(0.0, float(value[:-1].strip())))
        except ValueError:
            return 0
        return min(total, int(math.floor(total * percent / 100 + 0.5)))
    digits = re.sub(r"\D+", "", value)
    return min(total, max(0, int(digits or "0")))


def create_booking(customer: Customer, data):
    if customer.role != Customer.Role.CUSTOMER:
        raise BookingInputError("Akun admin tidak dapat membuat booking pelanggan.")
    if not customer.wa_verified:
        raise BookingInputError("Booking wajib memverifikasi nomor WhatsApp terlebih dahulu.")
    if customer.status_kyc != Customer.KycStatus.VERIFIED:
        raise BookingInputError("Booking hanya dapat dilakukan setelah verifikasi e-KTP dan wajah.")

    now = timezone.now()
    if Booking.objects.filter(user=customer).filter(_booking_active_query(now)).exists():
        raise BookingInputError("Selesaikan booking yang sedang menunggu atau pengembalian unit sebelum membuat booking baru.")

    try:
        device_id = int(data.get("unit_id", 0))
    except (TypeError, ValueError):
        raise BookingInputError("Unit booking tidak valid.")
    district = str(data.get("district", "")).strip()
    village = str(data.get("village", "")).strip()
    villages = _village_map()
    start_date_text = str(data.get("start_date", ""))
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", start_date_text):
        raise BookingInputError("Tanggal booking tidak valid.")
    try:
        start_date = date.fromisoformat(start_date_text)
    except ValueError:
        raise BookingInputError("Tanggal booking tidak valid.")
    if start_date < timezone.localdate() or not district or village not in villages.get(district, []):
        raise BookingInputError("Periksa kembali kecamatan, desa, dan tanggal booking.")

    start_time_text = str(data.get("start_time", "09:00")).strip()
    try:
        start_time = time.fromisoformat(start_time_text)
    except ValueError:
        start_time = time(9, 0)
    if start_time.second or start_time.microsecond:
        start_time = time(start_time.hour, start_time.minute)
    duration_unit, duration_value, duration_days_compat = _duration(data)
    notes = str(data.get("notes", "")).strip()
    if len(notes) > 500:
        raise BookingInputError("Catatan booking maksimal 500 karakter.")

    delivery_method = str(data.get("delivery_method", "outlet"))
    if delivery_method not in ("outlet", "delivery"):
        delivery_method = "outlet"
    delivery_address = str(data.get("delivery_address", "")).strip()
    if delivery_method == "delivery" and (not delivery_address or len(delivery_address) > 255):
        raise BookingInputError("Harap isi alamat lengkap pengantaran (maksimal 255 karakter).")
    if delivery_method == "outlet":
        delivery_address = ""

    payment_method = str(data.get("payment_method", "cod"))
    if payment_method not in ("qris", "cod"):
        payment_method = "cod"

    promo = None
    promo_id = data.get("promo_id")
    voucher = str(data.get("voucher_code", "")).strip()
    today = timezone.localdate()
    active_promos = Promotion.objects.filter(is_active=True).filter(
        Q(starts_on__isnull=True) | Q(starts_on__lte=today),
        Q(ends_on__isnull=True) | Q(ends_on__gte=today),
    )
    if promo_id:
        try:
            promo = active_promos.filter(pk=int(promo_id)).first()
        except (TypeError, ValueError):
            promo = None
    elif voucher:
        promo = active_promos.filter(Q(promo_value=voucher) | Q(title=voucher)).first()

    with transaction.atomic():
        device = Device.objects.select_for_update().filter(pk=device_id, is_active=True).first()
        if device is None:
            raise BookingInputError("Unit tidak ditemukan atau sedang tidak aktif.")
        if device.daily_rate < 1 and device.rate_1h < 1:
            raise BookingInputError("Unit belum tersedia untuk booking online.")

        base_total = _calculate_base_total(device, duration_unit, duration_value)
        if base_total < 1:
            raise BookingInputError("Paket durasi yang dipilih belum tersedia untuk unit ini.")
        discount_amount = _discount_for(base_total, promo)
        shipping_fee = 0
        if delivery_method == "delivery":
            rate = ShippingRate.objects.filter(district=district, is_active=True).first()
            if rate is None:
                raise BookingInputError("Pengantaran ke kecamatan tersebut belum tersedia.")
            shipping_fee = int(rate.shipping_fee)

        total = max(0, base_total - discount_amount) + shipping_fee
        available_count = Booking.objects.filter(device=device).filter(_booking_active_query(now)).count()
        if available_count >= device.stock_quantity:
            raise BookingInputError("Stok unit sedang habis. Silakan pilih unit lain atau coba lagi nanti.")

        booking_code = f"IGD-{timezone.localdate():%y%m%d}-{secrets.token_hex(3).upper()}"
        payment_status = Booking.PaymentStatus.UNPAID
        qris_details = {}
        qris_error = ""
        if payment_method == Booking.PaymentMethod.QRIS and total > 0:
            try:
                qris_details = charge_qris(booking_code, total, customer)
                payment_status = Booking.PaymentStatus.PENDING_VERIFICATION
            except MidtransError as error:
                qris_error = str(error)

        qris_expiry = parse_datetime(qris_details.get("expiry_time", "")) if qris_details else None
        if qris_expiry and timezone.is_naive(qris_expiry):
            qris_expiry = timezone.make_aware(qris_expiry)
        if qris_details and not qris_expiry:
            qris_expiry = now + timedelta(minutes=15)

        booking = Booking.objects.create(
            booking_code=booking_code,
            user=customer,
            device=device,
            renter_name=customer.full_name,
            renter_phone=customer.phone,
            district=district,
            village=village,
            start_date=start_date,
            start_time=start_time,
            duration_days=duration_days_compat,
            duration_unit=duration_unit,
            duration_value=duration_value,
            estimated_total=total,
            delivery_method=delivery_method,
            shipping_fee=shipping_fee,
            delivery_address=delivery_address,
            promo=promo,
            promo_code=(promo.promo_value or promo.title) if promo else "",
            discount_amount=discount_amount,
            payment_method=payment_method,
            payment_status=payment_status,
            midtrans_order_id=qris_details.get("order_id", ""),
            midtrans_transaction_id=qris_details.get("transaction_id", ""),
            qris_qr_url=qris_details.get("qr_url", ""),
            qris_qr_string=qris_details.get("qr_string", ""),
            qris_expires_at=qris_expiry,
            notes=notes,
        )

    notify_admins(
        "booking_new",
        "Booking baru masuk",
        f"{customer.full_name} mengajukan rental {booking.device.name} ({booking.booking_code}).",
    )
    message = "Booking berhasil dibuat."
    if payment_method == Booking.PaymentMethod.QRIS:
        message = f"Booking {booking_code} dibuat."
        message += " QRIS siap dipindai." if qris_details else f" QRIS belum terbentuk: {qris_error}"
    return booking, message
