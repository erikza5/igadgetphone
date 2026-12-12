from rest_framework.authentication import SessionAuthentication

from .models import Customer


class CustomerSessionAuthentication(SessionAuthentication):
    """Authenticate the migration-era customer session and enforce CSRF."""

    def authenticate(self, request):
        customer_id = request._request.session.get("igadget_customer_id")
        if not customer_id:
            return None
        try:
            customer = Customer.objects.get(pk=customer_id)
        except (Customer.DoesNotExist, ValueError, TypeError):
            request._request.session.pop("igadget_customer_id", None)
            return None

        if not customer.is_active:
            request._request.session.flush()
            return None

        request._request.user = customer
        self.enforce_csrf(request)
        return customer, None
