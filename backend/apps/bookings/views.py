import json
from datetime import datetime, time, timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Customer
from apps.accounts.notifications import notify_admins, notify_customer
from apps.payments.services import MidtransError, cancel_transaction, transaction_status
from config.cache import safe_delete

from .models import Booking, ShippingRate
from .serializers import BookingSerializer
from .services import BookingInputError, create_booking


class BookingListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        bookings = Booking.objects.select_related("device", "promo", "user")
        if request.user.role != Customer.Role.ADMIN:
            bookings = bookings.filter(user=request.user)
        return Response({"ok": True, "data": BookingSerializer(bookings, many=True).data})

    def post(self, request):
        try:
            booking, message = create_booking(request.user, request.data)
        except BookingInputError as error:
            return Response({"ok": False, "message": str(error)}, status=400)
        safe_delete("public-catalog-v1")
        return Response({"ok": True, "message": message, "data": BookingSerializer(booking).data}, status=201)


class BookingOptionsView(APIView):
    authentication_classes = []

    def get(self, request):
        try:
            villages = json.loads(settings.SUMENEP_VILLAGES_PATH.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return Response({"ok": False, "message": "Data wilayah belum dapat dimuat."}, status=503)
        rates = list(
            ShippingRate.objects.filter(is_active=True)
            .order_by("distance_km", "district")
            .values("district", "distance_km", "shipping_fee")
        )
        return Response({"ok": True, "data": {"villages": villages, "shipping_rates": rates}})


class BookingCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        booking = Booking.objects.filter(pk=booking_id, user=request.user).first()
        if booking is None:
            return Response({"ok": False, "message": "Booking tidak ditemukan."}, status=404)
        if booking.status != Booking.Status.PENDING or booking.payment_status == Booking.PaymentStatus.PAID:
            return Response({"ok": False, "message": "Booking tidak dapat dibatalkan karena statusnya sudah berubah atau pembayaran sudah lunas."}, status=409)

        if booking.payment_method == Booking.PaymentMethod.QRIS and booking.midtrans_order_id:
            try:
                provider = transaction_status(booking.midtrans_order_id)
            except MidtransError as error:
                return Response({"ok": False, "message": str(error)}, status=503)
            if provider["payment_status"] == Booking.PaymentStatus.PAID:
                Booking.objects.filter(pk=booking.pk, user=request.user).update(
                    payment_status=Booking.PaymentStatus.PAID,
                    midtrans_transaction_id=provider["transaction_id"] or booking.midtrans_transaction_id,
                )
                return Response({"ok": False, "message": "Pembayaran QRIS sudah diterima, jadi booking tidak dapat dibatalkan."}, status=409)
            if provider["transaction_status"] == "pending":
                try:
                    cancel_transaction(booking.midtrans_order_id)
                except MidtransError:
                    try:
                        latest = transaction_status(booking.midtrans_order_id)
                    except MidtransError:
                        return Response({"ok": False, "message": "Status QRIS belum dapat dipastikan; booking tetap aktif."}, status=503)
                    if latest["payment_status"] == Booking.PaymentStatus.PAID:
                        Booking.objects.filter(pk=booking.pk, user=request.user).update(payment_status=Booking.PaymentStatus.PAID)
                        return Response({"ok": False, "message": "Pembayaran QRIS sudah diterima, jadi booking tidak dapat dibatalkan."}, status=409)
                    if latest["transaction_status"] not in ("cancel", "expire", "deny", "failure"):
                        return Response({"ok": False, "message": "Transaksi QRIS belum berhasil dibatalkan. Booking tetap aktif."}, status=503)
            elif provider["transaction_status"] not in ("cancel", "expire", "deny", "failure"):
                return Response({"ok": False, "message": "Status QRIS tidak memungkinkan pembatalan."}, status=409)

        with transaction.atomic():
            locked = Booking.objects.select_for_update().filter(pk=booking.pk, user=request.user, status=Booking.Status.PENDING).first()
            if locked is None or locked.payment_status == Booking.PaymentStatus.PAID:
                return Response({"ok": False, "message": "Status booking berubah; muat ulang lalu coba kembali."}, status=409)
            locked.status = Booking.Status.CANCELLED
            locked.save(update_fields=["status"])
        safe_delete("public-catalog-v1")
        notify_admins("booking_cancelled", "Booking dibatalkan", f"{request.user.full_name} membatalkan booking {booking.booking_code}.")
        return Response({"ok": True, "message": "Booking berhasil dibatalkan."})


class BookingReturnRequestView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        with transaction.atomic():
            booking = Booking.objects.select_for_update().filter(
                pk=booking_id,
                user=request.user,
                status=Booking.Status.APPROVED,
                return_requested_at__isnull=True,
            ).first()
            if booking is None:
                return Response({"ok": False, "message": "Permintaan pengembalian tidak dapat diproses."}, status=409)
            Booking.objects.filter(pk=booking.pk).update(return_requested_at=timezone.now())
        notify_admins("return_requested", "Pengembalian diminta", f"{booking.renter_name} meminta pengembalian unit {booking.device.name} ({booking.booking_code}).")
        return Response({"ok": True, "message": "Permintaan pengembalian sudah dikirim."})


class BookingAdminStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, booking_id):
        if request.user.role != Customer.Role.ADMIN:
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        status_value = str(request.data.get("status", ""))
        if status_value not in Booking.Status.values:
            return Response({"ok": False, "message": "Status booking tidak valid."}, status=400)
        admin_note = str(request.data.get("admin_note", "")).strip()
        if len(admin_note) > 500:
            return Response({"ok": False, "message": "Catatan admin maksimal 500 karakter."}, status=400)
        with transaction.atomic():
            booking = Booking.objects.select_for_update().filter(pk=booking_id).first()
            if booking is None:
                return Response({"ok": False, "message": "Booking tidak ditemukan."}, status=404)
            previous_status = booking.status
            previous_payment_status = booking.payment_status
            payment_status = str(request.data.get("payment_status", booking.payment_status))
            if payment_status not in Booking.PaymentStatus.values:
                payment_status = booking.payment_status
            if status_value == Booking.Status.APPROVED and booking.payment_method == Booking.PaymentMethod.QRIS and payment_status != Booking.PaymentStatus.PAID:
                return Response({"ok": False, "message": "Booking QRIS hanya dapat disetujui setelah pembayaran lunas."}, status=409)
            if status_value == Booking.Status.COMPLETED and booking.status != Booking.Status.COMPLETED and not booking.return_requested_at:
                return Response({"ok": False, "message": "Pelanggan harus mengajukan pengembalian sebelum booking diselesaikan."}, status=409)

            booking.status = status_value
            booking.payment_status = payment_status
            booking.admin_note = admin_note
            fields = ["status", "payment_status", "admin_note"]
            now = timezone.now()
            if status_value == Booking.Status.APPROVED and (booking.approved_at is None or booking.due_at is None):
                start_at = datetime.combine(booking.start_date, booking.start_time or time(9, 0))
                if timezone.is_naive(start_at):
                    start_at = timezone.make_aware(start_at)
                if start_at < now:
                    start_at = now
                delta = timedelta(hours=booking.duration_value) if booking.duration_unit == "hour" else timedelta(days=booking.duration_value)
                booking.approved_at = now
                booking.rental_started_at = start_at
                booking.due_at = start_at + delta
                fields.extend(["approved_at", "rental_started_at", "due_at"])
            if status_value == Booking.Status.COMPLETED and booking.returned_at is None:
                booking.returned_at = now
                fields.append("returned_at")
            booking.save(update_fields=fields)
        safe_delete("public-catalog-v1")
        if previous_status != booking.status:
            labels = {Booking.Status.APPROVED: "disetujui", Booking.Status.REJECTED: "ditolak", Booking.Status.COMPLETED: "selesai", Booking.Status.CANCELLED: "dibatalkan", Booking.Status.PENDING: "menunggu ditinjau"}
            notify_customer(booking.user, "booking_status", "Status booking diperbarui", f"Booking {booking.booking_code} {labels.get(booking.status, booking.status)} oleh admin.")
        if previous_payment_status != booking.payment_status:
            payment_message = "Pembayaran booking Anda telah dikonfirmasi lunas." if booking.payment_status == Booking.PaymentStatus.PAID else f"Status pembayaran booking {booking.booking_code} berubah menjadi {booking.payment_status}."
            notify_customer(booking.user, "payment_status", "Status pembayaran diperbarui", payment_message)
        return Response({"ok": True, "data": BookingSerializer(booking).data})


class BookingConfirmReturnView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        if request.user.role != Customer.Role.ADMIN:
            return Response({"ok": False, "message": "Akses admin diperlukan."}, status=403)
        with transaction.atomic():
            booking = Booking.objects.select_for_update().select_related("user", "device").filter(
                pk=booking_id,
                status=Booking.Status.APPROVED,
                return_requested_at__isnull=False,
            ).first()
            if booking is None:
                return Response({"ok": False, "message": "Pengembalian belum diminta atau booking tidak aktif."}, status=409)
            Booking.objects.filter(pk=booking.pk).update(status=Booking.Status.COMPLETED, returned_at=timezone.now())
        safe_delete("public-catalog-v1")
        notify_customer(booking.user, "booking_returned", "Pengembalian dikonfirmasi", f"Unit untuk booking {booking.booking_code} telah diterima kembali.")
        return Response({"ok": True, "message": "Pengembalian booking dikonfirmasi."})
