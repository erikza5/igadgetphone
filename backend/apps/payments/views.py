from django.db import transaction
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.bookings.models import Booking
from apps.accounts.notifications import notify_customer
from .services import MidtransError, transaction_status, verify_notification_signature


class MidtransWebhookView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        payload = request.data
        if not isinstance(payload, dict):
            return Response({"ok": False, "message": "Payload notifikasi tidak valid."}, status=400)
        if not verify_notification_signature(payload):
            return Response({"ok": False, "message": "Signature tidak valid."}, status=403)
        order_id = str(payload.get("order_id", ""))
        tx_status = str(payload.get("transaction_status", ""))
        tx_id = str(payload.get("transaction_id", ""))
        new_status = "paid" if tx_status in ("settlement", "capture") else "pending_verification" if tx_status == "pending" else "unpaid"

        with transaction.atomic():
            booking = Booking.objects.select_for_update().filter(booking_code=order_id).first()
            if booking is None:
                booking = Booking.objects.select_for_update().filter(midtrans_order_id=order_id).first()
            if booking is None:
                return Response({"ok": False, "message": "Booking tidak ditemukan."}, status=404)
            try:
                gross_amount = int(float(payload.get("gross_amount", "0")))
            except (TypeError, ValueError):
                return Response({"ok": False, "message": "Nilai transaksi tidak valid."}, status=400)
            if gross_amount != booking.estimated_total:
                return Response({"ok": False, "message": "Nilai transaksi tidak cocok dengan booking."}, status=400)
            previous_payment_status = booking.payment_status
            if booking.payment_status != Booking.PaymentStatus.PAID:
                booking.payment_status = new_status
            if tx_id:
                booking.midtrans_transaction_id = tx_id
            booking.save(update_fields=["payment_status", "midtrans_transaction_id"])
        if previous_payment_status != booking.payment_status:
            title = "Pembayaran berhasil" if booking.payment_status == Booking.PaymentStatus.PAID else "Status pembayaran diperbarui"
            message = f"Pembayaran booking {booking.booking_code} telah dikonfirmasi lunas." if booking.payment_status == Booking.PaymentStatus.PAID else f"Status pembayaran booking {booking.booking_code} berubah menjadi {booking.payment_status}."
            notify_customer(booking.user, "payment_status", title, message)
        return Response({"ok": True, "payment_status": booking.payment_status})


class QrisStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        code = str(request.query_params.get("code", "")).strip()
        booking = Booking.objects.filter(booking_code=code, user=request.user).first()
        if booking is None:
            return Response({"ok": False, "message": "Booking tidak ditemukan."}, status=404)
        if booking.payment_status == Booking.PaymentStatus.PAID:
            return Response({"ok": True, "payment_status": "paid", "message": "Pembayaran sudah lunas."})
        order_id = booking.midtrans_order_id or booking.booking_code
        try:
            status = transaction_status(order_id)
        except MidtransError as error:
            return Response({"ok": False, "payment_status": booking.payment_status, "message": str(error)}, status=503)
        with transaction.atomic():
            locked = Booking.objects.select_for_update().get(pk=booking.pk)
            previous_payment_status = locked.payment_status
            if locked.payment_status != Booking.PaymentStatus.PAID:
                locked.payment_status = status["payment_status"]
            if status["transaction_id"]:
                locked.midtrans_transaction_id = status["transaction_id"]
            locked.save(update_fields=["payment_status", "midtrans_transaction_id"])
        if previous_payment_status != locked.payment_status:
            title = "Pembayaran berhasil" if locked.payment_status == Booking.PaymentStatus.PAID else "Status pembayaran diperbarui"
            message = f"Pembayaran booking {locked.booking_code} telah dikonfirmasi lunas." if locked.payment_status == Booking.PaymentStatus.PAID else f"Status pembayaran booking {locked.booking_code} berubah menjadi {locked.payment_status}."
            notify_customer(locked.user, "payment_status", title, message)
        return Response({
            "ok": True,
            "transaction_status": status["transaction_status"],
            "payment_status": locked.payment_status,
        })
