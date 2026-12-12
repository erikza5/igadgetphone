from .models import Customer, Notification
from .push import queue_notification_push


def notify_customer(customer, kind, title, message, target_url="?view=bookings"):
    if customer:
        notification = Notification.objects.create(
            recipient=customer,
            kind=kind,
            title=title[:120],
            message=message[:255],
            target_url=target_url[:255],
        )
        queue_notification_push(notification.pk)


def notify_admins(kind, title, message, target_url="?view=admin&section=bookings"):
    notifications = Notification.objects.bulk_create([
        Notification(recipient=admin, kind=kind, title=title[:120], message=message[:255], target_url=target_url[:255])
        for admin in Customer.objects.filter(role=Customer.Role.ADMIN, account_status=Customer.AccountStatus.ACTIVE)
    ])
    for notification in notifications:
        if notification.pk:
            queue_notification_push(notification.pk)
