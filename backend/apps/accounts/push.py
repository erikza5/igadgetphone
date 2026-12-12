import json
import logging
from threading import Thread

from django.conf import settings
from django.db import close_old_connections

from .models import Notification

logger = logging.getLogger(__name__)


def queue_notification_push(notification_id):
    if not settings.VAPID_PUBLIC_KEY or not settings.VAPID_PRIVATE_KEY_PATH:
        return
    Thread(target=_send_notification_push, args=(notification_id,), daemon=True).start()


def _send_notification_push(notification_id):
    close_old_connections()
    try:
        try:
            from pywebpush import WebPushException, webpush
        except ImportError:
            logger.error("Web push is configured but pywebpush is not installed.")
            return
        notification = Notification.objects.select_related("recipient").filter(pk=notification_id).first()
        if notification is None:
            return
        data = json.dumps({
            "title": notification.title,
            "body": notification.message,
            "url": notification.target_url or "?view=bookings",
            "tag": f"igadget-{notification.kind}-{notification.id}",
        })
        for subscription in list(notification.recipient.push_subscriptions.all()):
            try:
                webpush(
                    subscription_info={
                        "endpoint": subscription.endpoint,
                        "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
                    },
                    data=data,
                    vapid_private_key=str(settings.VAPID_PRIVATE_KEY_PATH),
                    vapid_claims={"sub": settings.VAPID_SUBJECT},
                    ttl=60,
                    timeout=5,
                )
            except WebPushException as error:
                response = getattr(error, "response", None)
                status_code = getattr(response, "status_code", None)
                if status_code in (404, 410):
                    subscription.delete()
                logger.warning("Web push delivery failed (HTTP %s).", status_code or "unknown")
            except Exception:
                logger.exception("Web push delivery failed.")
    finally:
        close_old_connections()
