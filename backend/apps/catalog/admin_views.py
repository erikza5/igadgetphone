import re
import uuid
import mimetypes
from datetime import timedelta

from django.conf import settings
from django.db.models import Case, Count, F, IntegerField, Max, Q, Sum, Value, When
from django.db.models.functions import Greatest
from django.http import FileResponse
from django.utils import timezone
from PIL import Image
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Customer
from apps.accounts.notifications import notify_customer
from apps.bookings.models import Booking, ShippingRate
from config.cache import safe_delete

from .models import Device, Promotion
from .serializers import DeviceSerializer, PromotionSerializer


def _admin(request):
    return request.user.role == Customer.Role.ADMIN


def _slug(value):
    base = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")[:60] or "unit"
    return f"{base}-{uuid.uuid4().hex[:6]}"


class AdminCatalogView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _admin(request):
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        reserved = Q(bookings__returned_at__isnull=True) & (
            Q(bookings__status=Booking.Status.APPROVED)
            | Q(bookings__status=Booking.Status.PENDING)
            & (~Q(bookings__payment_method="qris") | Q(bookings__payment_status="paid") | Q(bookings__qris_expires_at__gt=timezone.now()))
        )
        units = Device.objects.annotate(
            reserved_count=Count("bookings", filter=reserved, distinct=True)
        ).annotate(available_stock=Greatest(F("stock_quantity") - F("reserved_count"), Value(0)))
        return Response({
            "ok": True,
            "data": {
                "units": DeviceSerializer(units, many=True).data,
                "promos": PromotionSerializer(Promotion.objects.all(), many=True).data,
                "shipping_rates": list(ShippingRate.objects.all().values("id", "district", "distance_km", "shipping_fee", "is_active")),
            },
        })

    def post(self, request):
        if not _admin(request):
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        kind = str(request.data.get("kind", ""))
        if kind == "unit":
            data = request.data
            name = str(data.get("name", "")).strip()
            series = str(data.get("series", "Basic"))
            if not name or len(name) > 100 or series not in ("Basic", "Pro"):
                return Response({"ok": False, "message": "Nama unit atau seri tidak valid."}, status=400)
            try:
                unit_id = int(data.get("id") or 0)
                rates = {key: max(0, int(data.get(key, 0) or 0)) for key in ("rate_1h", "rate_6h", "rate_12h", "daily_rate", "stock_quantity")}
            except (TypeError, ValueError):
                return Response({"ok": False, "message": "Tarif dan stok harus berupa angka."}, status=400)
            if any(rates[key] > 100_000_000 for key in ("rate_1h", "rate_6h", "rate_12h", "daily_rate")) or rates["stock_quantity"] > 100_000:
                return Response({"ok": False, "message": "Tarif atau jumlah stok melebihi batas."}, status=400)
            unit = Device.objects.filter(pk=unit_id).first() if unit_id else Device(slug=_slug(name))
            if unit is None:
                return Response({"ok": False, "message": "Unit tidak ditemukan."}, status=404)
            unit.name, unit.series = name, series
            unit.color = str(data.get("color", "")).strip()[:50]
            unit.storage = str(data.get("storage", "")).strip()[:30]
            unit.description = str(data.get("description", "")).strip()[:500]
            for key, value in rates.items():
                setattr(unit, key, value)
            upload = request.FILES.get("unit_image")
            if upload:
                if upload.size > 8 * 1024 * 1024:
                    return Response({"ok": False, "message": "Foto unit terlalu besar untuk diproses. Pilih gambar JPG, PNG, atau WebP."}, status=400)
                try:
                    image = Image.open(upload)
                    image.verify()
                    ext = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}[image.format]
                except (OSError, KeyError, ValueError):
                    return Response({"ok": False, "message": "Foto unit harus berupa gambar JPG, PNG, atau WebP yang valid."}, status=400)
                upload.seek(0)
                name_file = uuid.uuid4().hex + ext
                target_dir = settings.BASE_DIR.parent / "assets" / "uploads" / "units"
                target_dir.mkdir(parents=True, exist_ok=True)
                with (target_dir / name_file).open("wb") as output:
                    for chunk in upload.chunks():
                        output.write(chunk)
                unit.image_path = f"assets/uploads/units/{name_file}"
            unit.save()
            safe_delete("public-catalog-v1")
            return Response({"ok": True, "data": DeviceSerializer(unit).data})
        if kind == "promo":
            data = request.data
            title = str(data.get("title", "")).strip()
            description = str(data.get("description", "")).strip()
            promo_type = str(data.get("promo_type", "special"))
            if not title or not description or len(title) > 140 or len(description) > 3000 or promo_type not in Promotion.Type.values:
                return Response({"ok": False, "message": "Data promo tidak valid."}, status=400)
            try:
                promo = Promotion.objects.filter(pk=int(data.get("id") or 0)).first() if data.get("id") else Promotion()
            except (TypeError, ValueError):
                promo = None
            if promo is None:
                return Response({"ok": False, "message": "Promo tidak ditemukan."}, status=404)
            promo.title, promo.description, promo.promo_type = title, description, promo_type
            promo.promo_value = str(data.get("promo_value", "")).strip()[:80]
            promo.starts_on = data.get("starts_on") or None
            promo.ends_on = data.get("ends_on") or None
            if promo.starts_on and promo.ends_on and promo.ends_on < promo.starts_on:
                return Response({"ok": False, "message": "Tanggal berakhir promo harus setelah tanggal mulai."}, status=400)
            promo.save()
            safe_delete("public-catalog-v1")
            return Response({"ok": True, "data": PromotionSerializer(promo).data})
        return Response({"ok": False, "message": "Jenis data admin tidak dikenal."}, status=400)

    def patch(self, request):
        if not _admin(request):
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        kind = str(request.data.get("kind", ""))
        try:
            item_id = int(request.data.get("id", 0))
        except (TypeError, ValueError):
            item_id = 0
        if kind == "unit":
            unit = Device.objects.filter(pk=item_id).first()
            if not unit:
                return Response({"ok": False, "message": "Unit tidak ditemukan."}, status=404)
            unit.is_active = not unit.is_active
            unit.save(update_fields=["is_active"])
            safe_delete("public-catalog-v1")
            return Response({"ok": True, "data": DeviceSerializer(unit).data})
        if kind == "promo":
            promo = Promotion.objects.filter(pk=item_id).first()
            if not promo:
                return Response({"ok": False, "message": "Promo tidak ditemukan."}, status=404)
            promo.is_active = not promo.is_active
            promo.save(update_fields=["is_active"])
            safe_delete("public-catalog-v1")
            return Response({"ok": True, "data": PromotionSerializer(promo).data})
        return Response({"ok": False, "message": "Jenis data admin tidak dikenal."}, status=400)


class AdminShippingView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        if not _admin(request):
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        changes = request.data.get("rates", [])
        if not isinstance(changes, list):
            return Response({"ok": False, "message": "Daftar tarif tidak valid."}, status=400)
        for item in changes:
            try:
                rate = ShippingRate.objects.get(pk=int(item.get("id")))
                rate.distance_km = max(0, float(item.get("distance_km", 0)))
                rate.shipping_fee = max(0, int(item.get("shipping_fee", 0)))
                rate.is_active = bool(item.get("is_active"))
                rate.save(update_fields=["distance_km", "shipping_fee", "is_active"])
            except (TypeError, ValueError, ShippingRate.DoesNotExist):
                return Response({"ok": False, "message": "Salah satu tarif tidak valid."}, status=400)
        return Response({"ok": True})


class AdminUsersView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _admin(request):
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        activity = Q(bookings__status__in=[Booking.Status.PENDING, Booking.Status.APPROVED, Booking.Status.COMPLETED])
        paid_activity = Q(bookings__payment_status=Booking.PaymentStatus.PAID) & ~Q(bookings__status__in=[Booking.Status.CANCELLED, Booking.Status.REJECTED])
        users = Customer.objects.annotate(
            booking_count=Count("bookings", filter=activity),
            paid_total=Sum("bookings__estimated_total", filter=paid_activity),
            last_booking=Max("bookings__created_at"),
        ).annotate(kyc_order=Case(
            When(status_kyc=Customer.KycStatus.REVIEW, then=0),
            When(status_kyc=Customer.KycStatus.REJECTED, then=1),
            When(status_kyc=Customer.KycStatus.NEW, then=2),
            default=3, output_field=IntegerField(),
        )).order_by("kyc_order", "-created_at", "-id")
        return Response({"ok": True, "data": [{
            "id": user.id, "full_name": user.full_name, "username": user.username,
            "email": user.email, "role": user.role, "phone": user.phone,
            "account_status": user.account_status,
            "account_status_note": user.account_status_note,
            "wa_verified": user.wa_verified, "nik": user.nik, "birth_place": user.birth_place,
            "birth_date": user.birth_date, "marital_status": user.marital_status, "kecamatan": user.kecamatan,
            "alamat": user.alamat, "face_score": user.face_score,
            "liveness_passed": user.liveness_passed,
            "ocr_completed": user.ocr_completed,
            "kyc_consent_at": user.kyc_consent_at,
            "status_kyc": user.status_kyc, "catatan_kyc": user.catatan_kyc,
            "has_kyc_media": bool(user.ktp_file or user.selfie_file),
            "has_ktp": bool(user.ktp_file),
            "has_selfie": bool(user.selfie_file),
            "profile_photo": user.profile_photo,
            "booking_count": user.booking_count,
            "paid_total": user.paid_total or 0,
            "last_booking": user.last_booking,
            "created_at": user.created_at,
        } for user in users]})

    def patch(self, request, user_id):
        if not _admin(request):
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        user = Customer.objects.filter(pk=user_id).first()
        status = str(request.data.get("status_kyc", ""))
        note = str(request.data.get("catatan_kyc", "")).strip()
        if not user or user.role != Customer.Role.CUSTOMER:
            return Response({"ok": False, "message": "Pelanggan tidak ditemukan."}, status=404)
        if status not in (Customer.KycStatus.VERIFIED, Customer.KycStatus.REJECTED) or len(note) > 255:
            return Response({"ok": False, "message": "Status atau catatan verifikasi tidak valid."}, status=400)
        if user.status_kyc not in (Customer.KycStatus.REVIEW, Customer.KycStatus.REJECTED):
            return Response({"ok": False, "message": "Hanya pengajuan menunggu atau ditolak yang dapat ditinjau."}, status=409)
        if status == Customer.KycStatus.VERIFIED and (len(re.sub(r"\D+", "", user.nik)) != 16 or not user.ktp_file or not user.selfie_file):
            return Response({"ok": False, "message": "Tidak dapat menyetujui e-KYC: NIK 16 digit, foto e-KTP, dan selfie wajib tersedia."}, status=400)
        user.status_kyc, user.catatan_kyc = status, note
        user.save(update_fields=["status_kyc", "catatan_kyc"])
        label = "terverifikasi" if status == Customer.KycStatus.VERIFIED else "ditolak" if status == Customer.KycStatus.REJECTED else "perlu melengkapi data"
        notify_customer(user, "kyc_status", "Status e-KYC diperbarui", f"Pengajuan e-KYC Anda {label}." + (f" Catatan admin: {note}" if note else ""), "?view=kyc")
        return Response({"ok": True})


class AdminUserStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, user_id):
        if not _admin(request):
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        user = Customer.objects.filter(pk=user_id, role=Customer.Role.CUSTOMER).first()
        if not user:
            return Response({"ok": False, "message": "Pelanggan tidak ditemukan."}, status=404)
        status = str(request.data.get("account_status", ""))
        note = str(request.data.get("account_status_note", "")).strip()
        if status not in Customer.AccountStatus.values or len(note) > 255:
            return Response({"ok": False, "message": "Status atau catatan akun tidak valid."}, status=400)
        user.account_status = status
        user.account_status_note = note if status != Customer.AccountStatus.ACTIVE else ""
        user.save(update_fields=["account_status", "account_status_note"])
        return Response({"ok": True, "data": {"id": user.id, "account_status": user.account_status, "account_status_note": user.account_status_note}})


class AdminPrivateMediaView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, user_id, kind):
        if not _admin(request) or kind not in ("ktp", "selfie"):
            return Response({"ok": False, "message": "Media tidak ditemukan."}, status=404)
        user = Customer.objects.filter(pk=user_id).first()
        filename = getattr(user, "ktp_file" if kind == "ktp" else "selfie_file", "") if user else ""
        path = settings.BASE_DIR / "private_media" / "kyc" / str(user_id) / filename
        if not filename or not path.is_file() or path.parent.resolve() not in path.resolve().parents:
            return Response({"ok": False, "message": "Media tidak ditemukan."}, status=404)
        response = FileResponse(path.open("rb"), content_type=mimetypes.guess_type(path.name)[0] or "application/octet-stream")
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class AdminReportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _admin(request):
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        now = timezone.now()
        today = timezone.localdate()
        paid_booking_filter = Q(payment_status=Booking.PaymentStatus.PAID) & ~Q(status__in=[Booking.Status.CANCELLED, Booking.Status.REJECTED])
        customer_paid_booking_filter = Q(bookings__payment_status=Booking.PaymentStatus.PAID) & ~Q(bookings__status__in=[Booking.Status.CANCELLED, Booking.Status.REJECTED])
        month_start = today.replace(day=1)
        start_month = (month_start.replace(year=month_start.year - 1, month=month_start.month + 1)
                       if month_start.month == 1 else month_start.replace(month=month_start.month - 11))
        recent = Booking.objects.filter(created_at__date__gte=start_month).values("created_at__year", "created_at__month").annotate(
            revenue=Sum("estimated_total", filter=paid_booking_filter), bookings=Count("id"),
        ).order_by("created_at__year", "created_at__month")
        monthly_by_key = {(row["created_at__year"], row["created_at__month"]): row for row in recent}
        monthly = []
        for offset in range(12):
            month = (start_month.replace(day=1) + timedelta(days=32 * offset)).replace(day=1)
            row = monthly_by_key.get((month.year, month.month), {})
            monthly.append({"year": month.year, "month_number": month.month, "revenue": row.get("revenue") or 0, "bookings": row.get("bookings") or 0})
        totals = {
            "bookings": Booking.objects.count(),
            "paid_revenue": Booking.objects.filter(paid_booking_filter).aggregate(total=Sum("estimated_total"))["total"] or 0,
            "customers": Customer.objects.filter(role=Customer.Role.CUSTOMER).count(),
            "units": Device.objects.filter(is_active=True).count(),
        }
        statuses = list(Booking.objects.values("status").annotate(total=Count("id")).order_by("status"))
        areas = list(Booking.objects.exclude(status=Booking.Status.CANCELLED).values("district").annotate(total=Count("id")).order_by("-total"))
        top_units = list(Device.objects.annotate(
            booking_count=Count("bookings", filter=~Q(bookings__status__in=[Booking.Status.CANCELLED, Booking.Status.REJECTED])),
            revenue=Sum("bookings__estimated_total", filter=Q(bookings__payment_status=Booking.PaymentStatus.PAID) & ~Q(bookings__status__in=[Booking.Status.CANCELLED, Booking.Status.REJECTED])),
        ).values("name", "booking_count", "revenue").order_by("-booking_count")[:8])
        payments = list(Booking.objects.values("payment_method", "payment_status").annotate(total=Count("id")).order_by("payment_method", "payment_status"))
        activity = Q(bookings__status__in=[Booking.Status.PENDING, Booking.Status.APPROVED, Booking.Status.COMPLETED])
        customer_stats = Customer.objects.filter(role=Customer.Role.CUSTOMER).annotate(
            active_bookings=Count("bookings", filter=activity),
            paid_total=Sum("bookings__estimated_total", filter=customer_paid_booking_filter),
            paid_booking_count=Count("bookings", filter=customer_paid_booking_filter),
            last_booking=Max("bookings__created_at"),
        ).filter(active_bookings__gt=0).order_by("-paid_total", "-paid_booking_count", "-active_bookings", "full_name")
        customer_rows = list(customer_stats[:10].values("id", "full_name", "username", "email", "profile_photo", "status_kyc", "active_bookings", "paid_total", "paid_booking_count", "last_booking"))
        customer_activity = list(customer_stats.values_list("active_bookings", "paid_total"))
        active_customers = len(customer_activity)
        repeat_customers = sum(1 for count, _ in customer_activity if count >= 2)
        paid_values = [int(amount) for _, amount in customer_activity if amount is not None]
        average_paid = round(sum(paid_values) / len(paid_values)) if paid_values else 0
        return Response({"ok": True, "data": {"totals": totals, "monthly": monthly, "statuses": statuses, "areas": areas, "top_units": top_units, "payments": payments, "royal_customers": customer_rows, "royal_summary": {"active_customers": active_customers, "repeat_customers": repeat_customers, "average_paid": average_paid}}})
