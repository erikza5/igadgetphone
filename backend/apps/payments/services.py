import base64
import hashlib
import hmac

import requests
from django.conf import settings


class MidtransError(RuntimeError):
    pass


def _headers():
    if not settings.MIDTRANS_ENABLED:
        raise MidtransError("Midtrans pada backend baru belum diaktifkan untuk cutover webhook.")
    if not settings.MIDTRANS_SERVER_KEY:
        raise MidtransError("Server Key Midtrans belum dikonfigurasi.")
    token = base64.b64encode(f"{settings.MIDTRANS_SERVER_KEY}:".encode()).decode()
    return {"Accept": "application/json", "Content-Type": "application/json", "Authorization": f"Basic {token}"}


def charge_qris(order_id, amount, customer):
    payload = {
        "payment_type": "qris",
        "transaction_details": {"order_id": order_id, "gross_amount": int(amount)},
        "customer_details": {
            "first_name": customer.full_name or "Pelanggan",
            "email": customer.email,
            "phone": customer.phone,
        },
    }
    try:
        response = requests.post(
            f"{settings.MIDTRANS_BASE_URL}/v2/charge",
            json=payload,
            headers=_headers(),
            timeout=20,
        )
        data = response.json()
    except (requests.RequestException, ValueError) as error:
        raise MidtransError("Gagal menghubungi Midtrans.") from error
    if response.status_code not in (200, 201) or str(data.get("status_code", "")) not in ("200", "201"):
        raise MidtransError(data.get("status_message", "Midtrans gagal membuat QRIS."))
    qr_url = next((action.get("url", "") for action in data.get("actions", []) if action.get("name") == "generate-qr-code"), "")
    return {
        "order_id": data.get("order_id", order_id),
        "transaction_id": data.get("transaction_id", ""),
        "qr_url": qr_url,
        "qr_string": data.get("qr_string", ""),
        "expiry_time": data.get("expiry_time", ""),
    }


def transaction_status(order_id):
    try:
        response = requests.get(
            f"{settings.MIDTRANS_BASE_URL}/v2/{order_id}/status",
            headers=_headers(),
            timeout=15,
        )
        data = response.json()
    except (requests.RequestException, ValueError) as error:
        raise MidtransError("Gagal mengecek status Midtrans.") from error
    if response.status_code >= 400 or not data.get("transaction_status"):
        raise MidtransError(data.get("status_message", "Status transaksi tidak ditemukan."))
    tx_status = str(data["transaction_status"])
    payment_status = "paid" if tx_status in ("settlement", "capture") else "pending_verification" if tx_status == "pending" else "unpaid"
    return {"transaction_status": tx_status, "payment_status": payment_status, "transaction_id": data.get("transaction_id", "")}


def cancel_transaction(order_id):
    try:
        response = requests.post(
            f"{settings.MIDTRANS_BASE_URL}/v2/{order_id}/cancel",
            headers=_headers(),
            timeout=15,
        )
        data = response.json()
    except (requests.RequestException, ValueError) as error:
        raise MidtransError("Gagal menghubungi Midtrans untuk membatalkan QRIS.") from error
    if response.status_code >= 300 or data.get("transaction_status") != "cancel":
        raise MidtransError(data.get("status_message", "Midtrans belum mengonfirmasi pembatalan."))
    return data


def verify_notification_signature(payload):
    key = settings.MIDTRANS_SERVER_KEY
    if not key:
        return False
    raw = "".join(str(payload.get(field, "")) for field in ("order_id", "status_code", "gross_amount")) + key
    expected = hashlib.sha512(raw.encode()).hexdigest()
    return hmac.compare_digest(expected, str(payload.get("signature_key", "")))
