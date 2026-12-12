from django.urls import path

from .views import (
    BookingAdminStatusView,
    BookingCancelView,
    BookingConfirmReturnView,
    BookingListCreateView,
    BookingOptionsView,
    BookingReturnRequestView,
)


urlpatterns = [
    path("booking-options/", BookingOptionsView.as_view(), name="api-booking-options"),
    path("bookings/", BookingListCreateView.as_view(), name="api-bookings"),
    path("bookings/<int:booking_id>/cancel/", BookingCancelView.as_view(), name="api-booking-cancel"),
    path("bookings/<int:booking_id>/return-request/", BookingReturnRequestView.as_view(), name="api-booking-return-request"),
    path("admin/bookings/<int:booking_id>/status/", BookingAdminStatusView.as_view(), name="api-admin-booking-status"),
    path("admin/bookings/<int:booking_id>/confirm-return/", BookingConfirmReturnView.as_view(), name="api-admin-booking-return"),
]
