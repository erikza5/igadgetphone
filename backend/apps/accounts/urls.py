from django.urls import path

from .views import CurrentCustomerView, CsrfView, KycSubmissionView, LoginView, LogoutView, ManualKycReviewRequestView, NotificationInboxView, ProfileView, PushConfigView, PushSubscriptionView, RegisterView, WhatsAppOtpView


urlpatterns = [
    path("csrf/", CsrfView.as_view(), name="api-csrf"),
    path("auth/login/", LoginView.as_view(), name="api-login"),
    path("auth/register/", RegisterView.as_view(), name="api-register"),
    path("auth/me/", CurrentCustomerView.as_view(), name="api-current-customer"),
    path("auth/logout/", LogoutView.as_view(), name="api-logout"),
    path("auth/profile/", ProfileView.as_view(), name="api-profile"),
    path("notifications/", NotificationInboxView.as_view(), name="api-notifications"),
    path("notifications/push-config/", PushConfigView.as_view(), name="api-push-config"),
    path("notifications/push-subscription/", PushSubscriptionView.as_view(), name="api-push-subscription"),
    path("verification/whatsapp/", WhatsAppOtpView.as_view(), name="api-whatsapp-otp"),
    path("verification/kyc/", KycSubmissionView.as_view(), name="api-kyc"),
    path("verification/kyc/review-request/", ManualKycReviewRequestView.as_view(), name="api-kyc-review-request"),
]
