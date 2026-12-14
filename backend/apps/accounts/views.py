import bcrypt
import re
import secrets
import uuid
from datetime import date, timedelta
from urllib.parse import urlsplit

import requests
from django.contrib.auth.hashers import check_password, make_password
from django.conf import settings
from django.db import IntegrityError
from django.db.models import Q
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.utils import timezone
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from config.cache import safe_delete, safe_get, safe_set

from .models import Customer, Notification, WebPushSubscription
from .notifications import notify_admins
from .serializers import PublicCustomerSerializer


def _normalise_phone(value):
    digits = re.sub(r"\D+", "", str(value))
    if digits.startswith("0"):
        digits = "62" + digits[1:]
    elif digits.startswith("8"):
        digits = "62" + digits
    return digits


def _save_image(upload, directory, prefix, max_bytes=5 * 1024 * 1024):
    if not upload or upload.size > max_bytes:
        raise ValueError("File gambar tidak ditemukan atau terlalu besar untuk diproses.")
    try:
        from PIL import Image
        image = Image.open(upload)
        image.verify()
        image_format = image.format
    except Exception as error:
        raise ValueError("File harus berupa gambar JPG, PNG, atau WebP yang valid.") from error
    extension = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}.get(image_format)
    if not extension:
        raise ValueError("File harus berupa gambar JPG, PNG, atau WebP.")
    upload.seek(0)
    directory.mkdir(parents=True, exist_ok=True)
    name = f"{prefix}_{uuid.uuid4().hex}{extension}"
    target = directory / name
    with target.open("wb") as output:
        for chunk in upload.chunks():
            output.write(chunk)
    return target, name


def verify_and_upgrade_password(customer, raw_password):
    encoded = customer.password_hash or ""
    if encoded.startswith(("$2a$", "$2b$", "$2y$")):
        compatible_hash = encoded.encode("utf-8").replace(b"$2y$", b"$2b$", 1)
        try:
            valid = bcrypt.checkpw(raw_password.encode("utf-8"), compatible_hash)
        except ValueError:
            valid = False
        if valid:
            customer.password_hash = make_password(raw_password)
            customer.save(update_fields=["password_hash"])
        return valid
    return check_password(raw_password, encoded)


class CsrfView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        return Response({"ok": True, "csrfToken": get_token(request._request)})


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        identifier = str(request.data.get("identifier", "")).strip()
        password = str(request.data.get("password", ""))
        if not identifier or not password:
            return Response({"ok": False, "message": "Username/nomor WhatsApp dan password wajib diisi."}, status=400)

        customer = Customer.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier) | Q(phone=_normalise_phone(identifier))).first()
        if customer is None or not verify_and_upgrade_password(customer, password):
            return Response({"ok": False, "message": "Username/nomor WhatsApp atau password tidak cocok."}, status=401)
        if not customer.is_active:
            message = "Akun Anda sedang di-suspend." if customer.account_status == Customer.AccountStatus.SUSPENDED else "Akun Anda telah di-banned. Hubungi administrator."
            return Response({"ok": False, "message": message}, status=403)

        request.session.cycle_key()
        request.session["igadget_customer_id"] = customer.pk
        return Response({"ok": True, "data": PublicCustomerSerializer(customer).data})


@method_decorator(csrf_protect, name="dispatch")
class RegisterView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        full_name = str(request.data.get("full_name", "")).strip()
        username = str(request.data.get("username", "")).strip().lower()
        phone = _normalise_phone(request.data.get("phone", ""))
        password = str(request.data.get("password", ""))
        if not full_name or not username or not re.fullmatch(r"628\d{7,13}", phone) or len(password) < 8:
            return Response({"ok": False, "message": "Lengkapi nama, username, nomor WhatsApp Indonesia, dan password minimal 8 karakter."}, status=400)
        if len(full_name) > 120 or len(username) > 60 or len(password) > 128:
            return Response({"ok": False, "message": "Ada kolom yang melebihi batas panjang."}, status=400)
        if Customer.objects.filter(Q(username__iexact=username) | Q(phone=phone)).exists():
            return Response({"ok": False, "message": "Username atau nomor WhatsApp sudah terdaftar."}, status=409)
        try:
            customer = Customer.objects.create(
                full_name=full_name,
                username=username,
                email=None,
                phone=phone,
                wa_verified=False,
                password_hash=make_password(password),
            )
        except IntegrityError:
            return Response({"ok": False, "message": "Username atau nomor WhatsApp sudah terdaftar."}, status=409)

        notify_admins("customer_new", "Pelanggan baru mendaftar", f"{customer.full_name} membuat akun pelanggan.", "?view=admin&section=users")
        request.session.cycle_key()
        request.session["igadget_customer_id"] = customer.pk
        return Response({"ok": True, "data": PublicCustomerSerializer(customer).data}, status=201)


class CurrentCustomerView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"ok": True, "data": PublicCustomerSerializer(request.user).data})


class NotificationInboxView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        notifications = Notification.objects.filter(recipient=request.user)
        unread_count = notifications.filter(read_at__isnull=True).count()
        items = notifications[:30]
        return Response({"ok": True, "data": {
            "unread_count": unread_count,
            "items": [{
                "id": item.id,
                "kind": item.kind,
                "title": item.title,
                "message": item.message,
                "target_url": item.target_url,
                "created_at": item.created_at,
                "read_at": item.read_at,
            } for item in items],
        }})

    @method_decorator(csrf_protect)
    def post(self, request):
        notifications = Notification.objects.filter(recipient=request.user, read_at__isnull=True)
        ids = request.data.get("ids", [])
        if request.data.get("all") is True:
            updated = notifications.update(read_at=timezone.now())
        elif isinstance(ids, list):
            valid_ids = [value for value in ids if isinstance(value, int) and value > 0]
            updated = notifications.filter(pk__in=valid_ids).update(read_at=timezone.now()) if valid_ids else 0
        else:
            return Response({"ok": False, "message": "Daftar notifikasi tidak valid."}, status=400)
        return Response({"ok": True, "updated": updated})


class PushConfigView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"ok": True, "data": {"public_key": settings.VAPID_PUBLIC_KEY, "configured": bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY_PATH.is_file())}})


class PushSubscriptionView(APIView):
    permission_classes = [IsAuthenticated]
    allowed_push_hosts = ("fcm.googleapis.com", "push.services.mozilla.com", "mozilla.com", "mozilla.org", "push.apple.com", "notify.windows.com", "push.services.opera.com")

    def post(self, request):
        action = str(request.data.get("action", "subscribe"))
        endpoint = str(request.data.get("endpoint", "")).strip()
        if action == "unsubscribe":
            deleted, _ = WebPushSubscription.objects.filter(recipient=request.user, endpoint=endpoint).delete()
            return Response({"ok": True, "deleted": bool(deleted)})
        if action != "subscribe" or not settings.VAPID_PUBLIC_KEY:
            return Response({"ok": False, "message": "Notifikasi push belum dikonfigurasi di server."}, status=503)
        try:
            parsed = urlsplit(endpoint)
            host = (parsed.hostname or "").lower()
            allowed_host = any(host == suffix or host.endswith("." + suffix) for suffix in self.allowed_push_hosts)
            if parsed.scheme != "https" or not allowed_host or parsed.username or parsed.password or parsed.port not in (None, 443) or len(endpoint) > 2048:
                raise ValueError
        except (TypeError, ValueError):
            return Response({"ok": False, "message": "Alamat push browser tidak valid."}, status=400)
        keys = request.data.get("keys") or {}
        p256dh = str(keys.get("p256dh", "")).strip()
        auth = str(keys.get("auth", "")).strip()
        if not p256dh or len(p256dh) > 255 or not auth or len(auth) > 128:
            return Response({"ok": False, "message": "Kunci langganan push tidak valid."}, status=400)
        WebPushSubscription.objects.update_or_create(
            endpoint=endpoint,
            defaults={"recipient": request.user, "p256dh": p256dh, "auth": auth},
        )
        return Response({"ok": True})


@method_decorator(csrf_protect, name="dispatch")
class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        request.session.flush()
        return Response({"ok": True})


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        customer = request.user
        full_name = str(request.data.get("full_name", "")).strip()
        phone = _normalise_phone(request.data.get("phone", customer.phone))
        if not full_name or len(full_name) > 120:
            return Response({"ok": False, "message": "Nama tidak valid."}, status=400)
        if phone != customer.phone:
            return Response({"ok": False, "message": "Ganti nomor WhatsApp melalui verifikasi OTP di pengaturan akun."}, status=400)
        customer.full_name = full_name
        upload = request.FILES.get("profile_photo")
        if upload:
            try:
                path, filename = _save_image(upload, settings.BASE_DIR.parent / "assets" / "uploads" / "profiles", f"profile_{customer.pk}")
            except ValueError as error:
                return Response({"ok": False, "message": str(error)}, status=400)
            customer.profile_photo = f"assets/uploads/profiles/{filename}"
        customer.save(update_fields=["full_name", "profile_photo"])
        return Response({"ok": True, "data": PublicCustomerSerializer(customer).data})


class WhatsAppOtpView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        customer = request.user
        if customer.role != Customer.Role.CUSTOMER:
            return Response({"ok": False, "message": "OTP WhatsApp hanya untuk akun pelanggan."}, status=403)
        action = str(request.data.get("action", "send"))
        if action == "send":
            phone = _normalise_phone(request.data.get("phone", ""))
            if not re.fullmatch(r"628[0-9]{7,13}", phone):
                return Response({"ok": False, "message": "Masukkan nomor WhatsApp Indonesia yang valid."}, status=400)
            if Customer.objects.filter(phone=phone).exclude(pk=customer.pk).exists():
                return Response({"ok": False, "message": "Nomor WhatsApp ini sudah terhubung ke akun lain."}, status=409)
            throttle_key = f"wa-otp:{customer.pk}"
            attempts = safe_get(throttle_key) or 0
            if attempts >= 5:
                return Response({"ok": False, "message": "Batas permintaan OTP tercapai. Coba lagi nanti."}, status=429)
            code = f"{secrets.randbelow(900000) + 100000}"
            customer.wa_otp_hash = make_password(code)
            customer.wa_otp_target = phone
            customer.wa_otp_expires = timezone.now() + timedelta(minutes=5)
            customer.save(update_fields=["wa_otp_hash", "wa_otp_target", "wa_otp_expires"])
            safe_set(throttle_key, attempts + 1, timeout=3600)
            gateway = settings.WA_GATEWAY_URL
            token = settings.WA_GATEWAY_TOKEN
            if gateway and token:
                try:
                    response = requests.post(gateway, data={"target": phone, "message": f"Kode OTP iGadget Phone: {code}. Berlaku 5 menit."}, headers={"Authorization": token}, timeout=15)
                    response.raise_for_status()
                    result = response.json()
                    if result.get("status") is False:
                        raise ValueError("Gateway WhatsApp menolak pengiriman OTP.")
                except (requests.RequestException, ValueError) as error:
                    return Response({"ok": False, "message": "OTP gagal dikirim melalui WhatsApp gateway."}, status=503)
                return Response({"ok": True, "mode": "gateway", "wa_number": phone, "message": "Kode OTP dikirim dan berlaku selama 5 menit."})
            if settings.DEBUG:
                return Response({"ok": True, "mode": "dev", "wa_number": phone, "dev_otp": code, "message": "Mode lokal: OTP belum dikirim melalui gateway."})
            return Response({"ok": False, "message": "Gateway WhatsApp belum dikonfigurasi."}, status=503)

        code = re.sub(r"\D+", "", str(request.data.get("otp_code", "")))
        customer.refresh_from_db()
        if len(code) != 6 or not customer.wa_otp_hash or not customer.wa_otp_target:
            return Response({"ok": False, "message": "Kirim OTP lalu masukkan 6 digit kode."}, status=400)
        if not customer.wa_otp_expires or customer.wa_otp_expires <= timezone.now():
            return Response({"ok": False, "message": "OTP sudah kedaluwarsa. Minta kode baru."}, status=400)
        if not check_password(code, customer.wa_otp_hash):
            return Response({"ok": False, "message": "Kode OTP tidak cocok."}, status=400)
        customer.phone = customer.wa_otp_target
        customer.wa_verified = True
        customer.wa_otp_hash = ""
        customer.wa_otp_target = ""
        customer.wa_otp_expires = None
        customer.save(update_fields=["phone", "wa_verified", "wa_otp_hash", "wa_otp_target", "wa_otp_expires"])
        safe_delete(f"wa-otp:{customer.pk}")
        return Response({"ok": True, "wa_number": customer.phone, "data": PublicCustomerSerializer(customer).data})


class KycSubmissionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        customer = request.user
        if customer.role != Customer.Role.CUSTOMER:
            return Response({"ok": False, "message": "e-KYC hanya untuk akun pelanggan."}, status=403)
        return Response({"ok": True, "data": {
            "nik": customer.nik,
            "birth_place": customer.birth_place,
            "birth_date": customer.birth_date,
            "marital_status": customer.marital_status,
            "full_name": customer.full_name,
            "phone": customer.phone,
            "kecamatan": customer.kecamatan,
            "alamat": customer.alamat,
            "face_score": customer.face_score,
            "liveness_passed": customer.liveness_passed,
            "ocr_completed": customer.ocr_completed,
            "kyc_consent_at": customer.kyc_consent_at,
            "status_kyc": customer.status_kyc,
            "catatan_kyc": customer.catatan_kyc,
            "has_ktp": bool(customer.ktp_file),
            "has_selfie": bool(customer.selfie_file),
        }})

    def post(self, request):
        customer = request.user
        if customer.role != Customer.Role.CUSTOMER:
            return Response({"ok": False, "message": "e-KYC hanya untuk akun pelanggan."}, status=403)
        if customer.status_kyc == Customer.KycStatus.VERIFIED:
            return Response({"ok": False, "message": "Akun ini sudah terverifikasi."}, status=409)
        if customer.status_kyc == Customer.KycStatus.REVIEW:
            return Response({"ok": False, "message": "Pengajuan e-KYC Anda sedang ditinjau admin."}, status=409)
        nik = re.sub(r"\D+", "", str(request.data.get("nik", "")))
        full_name = str(request.data.get("full_name", "")).strip()
        birth_place = str(request.data.get("birth_place", "")).strip()
        birth_date_raw = str(request.data.get("birth_date", "")).strip()
        marital_status = str(request.data.get("marital_status", "")).strip()
        consent = str(request.data.get("kyc_consent", "")).lower() in ("on", "true", "1")
        phone = _normalise_phone(request.data.get("phone", ""))
        district = str(request.data.get("kecamatan", "")).strip()
        address = str(request.data.get("alamat", "")).strip()
        raw_score = request.data.get("face_score", "")
        try:
            score = round(float(raw_score), 2) if raw_score not in (None, "") else None
        except (TypeError, ValueError):
            score = None
        raw_liveness = request.data.get("liveness_passed")
        liveness_passed = str(raw_liveness).lower() == "true" if raw_liveness not in (None, "") else None
        raw_ocr = request.data.get("ocr_completed")
        ocr_completed = str(raw_ocr).lower() == "true" if raw_ocr not in (None, "") else None
        try:
            birth_date = date.fromisoformat(birth_date_raw) if birth_date_raw else None
        except ValueError:
            return Response({"ok": False, "message": "Tanggal lahir hasil OCR tidak valid. Periksa kembali tanggalnya."}, status=400)
        if not consent:
            return Response({"ok": False, "message": "Setujui pemrosesan foto identitas sebelum mengirim pengajuan."}, status=400)
        if liveness_passed is not True or ocr_completed is not True or score is None or not 0 <= score <= 100:
            return Response({"ok": False, "message": "Selesaikan OCR, tantangan selfie, dan pencocokan wajah terlebih dahulu."}, status=400)
        if len(nik) != 16 or not full_name or not phone or not district or not address:
            return Response({"ok": False, "message": "Lengkapi data e-KTP, kontak, alamat, dan pemeriksaan awal foto."}, status=400)
        if phone != customer.phone:
            return Response({"ok": False, "message": "Ganti nomor WhatsApp melalui pengaturan akun dan verifikasi OTP terlebih dahulu."}, status=400)
        base = settings.BASE_DIR / "private_media" / "kyc" / str(customer.pk)
        saved = []
        try:
            ktp_path, ktp_name = _save_image(request.FILES.get("ktp_file"), base, "ktp", max_bytes=8 * 1024 * 1024)
            saved.append(ktp_path)
            selfie_path, selfie_name = _save_image(request.FILES.get("selfie_file"), base, "selfie", max_bytes=8 * 1024 * 1024)
            saved.append(selfie_path)
        except ValueError as error:
            for path in saved:
                path.unlink(missing_ok=True)
            return Response({"ok": False, "message": str(error)}, status=400)
        customer.full_name = full_name
        customer.nik = nik
        customer.birth_place = birth_place
        customer.birth_date = birth_date
        customer.marital_status = marital_status
        customer.kecamatan = district
        customer.alamat = address
        customer.ktp_file = ktp_name
        customer.selfie_file = selfie_name
        customer.face_score = score
        customer.liveness_passed = liveness_passed
        customer.ocr_completed = ocr_completed
        customer.kyc_consent_at = timezone.now()
        # Face matching is a browser-side aid only. Final identity approval must
        # be made by an admin after reviewing the private documents.
        customer.status_kyc = Customer.KycStatus.REVIEW
        customer.catatan_kyc = ""
        customer.save(update_fields=["full_name", "nik", "birth_place", "birth_date", "marital_status", "kecamatan", "alamat", "ktp_file", "selfie_file", "face_score", "liveness_passed", "ocr_completed", "kyc_consent_at", "status_kyc", "catatan_kyc"])
        if customer.status_kyc == Customer.KycStatus.REVIEW:
            notify_admins("kyc_review", "Pengajuan e-KYC menunggu", f"{customer.full_name} mengirim dokumen e-KYC untuk ditinjau.", "?view=admin&section=users&users_view=kyc")
        return Response({"ok": True, "message": "Dokumen e-KYC berhasil dikirim dan sedang menunggu pemeriksaan admin.", "data": PublicCustomerSerializer(customer).data})


class ManualKycReviewRequestView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        customer = request.user
        if customer.role != Customer.Role.CUSTOMER:
            return Response({"ok": False, "message": "Permintaan pemeriksaan hanya untuk akun pelanggan."}, status=403)
        if customer.status_kyc == Customer.KycStatus.VERIFIED:
            return Response({"ok": False, "message": "Akun ini sudah terverifikasi."}, status=409)
        if customer.status_kyc == Customer.KycStatus.REVIEW:
            return Response({"ok": False, "message": "Permintaan Anda sudah menunggu pemeriksaan admin."}, status=409)
        if not customer.ktp_file or not customer.selfie_file:
            return Response({"ok": False, "message": "Kirim data e-KTP dan selfie terlebih dahulu."}, status=400)
        customer.status_kyc = Customer.KycStatus.REVIEW
        customer.catatan_kyc = ""
        customer.save(update_fields=["status_kyc", "catatan_kyc"])
        notify_admins("kyc_review", "Pengajuan e-KYC menunggu", f"{customer.full_name} meminta pemeriksaan dokumen e-KYC.", "?view=admin&section=users&users_view=kyc")
        return Response({"ok": True, "message": "Permintaan pemeriksaan sudah dikirim kepada admin.", "data": PublicCustomerSerializer(customer).data})
