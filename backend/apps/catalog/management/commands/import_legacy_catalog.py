import os
import shutil
from pathlib import Path

import pymysql
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.core.management.color import no_style
from django.db import connections, transaction

from apps.accounts.models import Customer
from apps.bookings.models import Booking, ShippingRate
from apps.catalog.models import Device, Promotion


class Command(BaseCommand):
    help = "Read users, catalog, promotions, shipping rates, and bookings from legacy MySQL into PostgreSQL."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Read and report rows without writing to PostgreSQL.")

    def handle(self, *args, **options):
        required = ("LEGACY_MYSQL_HOST", "LEGACY_MYSQL_USER", "LEGACY_MYSQL_DATABASE")
        missing = [name for name in required if not os.getenv(name)]
        if missing:
            raise CommandError("Legacy MySQL config is missing: " + ", ".join(missing))

        try:
            connection = pymysql.connect(
                host=os.environ["LEGACY_MYSQL_HOST"],
                port=int(os.getenv("LEGACY_MYSQL_PORT", "3306")),
                user=os.environ["LEGACY_MYSQL_USER"],
                password=os.getenv("LEGACY_MYSQL_PASSWORD", ""),
                database=os.environ["LEGACY_MYSQL_DATABASE"],
                charset="utf8mb4",
                cursorclass=pymysql.cursors.DictCursor,
                connect_timeout=10,
                read_timeout=30,
            )
        except (KeyError, ValueError, pymysql.MySQLError) as error:
            raise CommandError(f"Could not connect to legacy MySQL: {error}") from error

        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT * FROM ig_devices ORDER BY id")
                devices = cursor.fetchall()
                cursor.execute("SELECT * FROM ig_users ORDER BY id")
                users = cursor.fetchall()
                cursor.execute("SELECT * FROM ig_promos ORDER BY id")
                promos = cursor.fetchall()
                cursor.execute("SELECT * FROM ig_shipping_rates ORDER BY id")
                shipping_rates = cursor.fetchall()
                cursor.execute("SELECT * FROM ig_bookings ORDER BY id")
                bookings = cursor.fetchall()
        except pymysql.MySQLError as error:
            raise CommandError(f"Could not read required legacy tables: {error}") from error
        finally:
            connection.close()

        counts = {
            "users": len(users),
            "devices": len(devices),
            "promotions": len(promos),
            "shipping rates": len(shipping_rates),
            "bookings": len(bookings),
        }
        if options["dry_run"]:
            self.stdout.write("Dry run; no PostgreSQL rows were changed.")
            for name, count in counts.items():
                self.stdout.write(f"{name}: {count}")
            return

        try:
            with transaction.atomic():
                for row in users:
                    customer_media = settings.BASE_DIR / "private_media" / "kyc" / str(row["id"])
                    old_media_dir = settings.BASE_DIR.parent / "assets" / "uploads" / "kyc"
                    imported_media = {}
                    for field in ("ktp_file", "selfie_file"):
                        old_name = Path(str(row.get(field) or "")).name
                        source = old_media_dir / old_name
                        target = customer_media / old_name
                        if old_name and source.is_file() and not target.exists():
                            customer_media.mkdir(parents=True, exist_ok=True)
                            shutil.copy2(source, target)
                        imported_media[field] = old_name if old_name and target.is_file() else (row.get(field) or "")
                    Customer.objects.update_or_create(
                        pk=row["id"],
                        defaults={
                            "full_name": row["full_name"],
                            "username": row["username"],
                            "email": row["email"],
                            "password_hash": row["password_hash"],
                            "role": row.get("role") or "customer",
                            "phone": row.get("phone") or "",
                            "wa_verified": bool(row.get("wa_verified", False)),
                            "wa_otp_hash": row.get("wa_otp_hash") or "",
                            "wa_otp_expires": row.get("wa_otp_expires"),
                            "wa_otp_target": row.get("wa_otp_target") or "",
                            "nik": row.get("nik") or "",
                            "kecamatan": row.get("kecamatan") or "",
                            "alamat": row.get("alamat") or "",
                            "ktp_file": imported_media["ktp_file"],
                            "selfie_file": imported_media["selfie_file"],
                            "face_score": row.get("face_score"),
                            "status_kyc": row.get("status_kyc") or "belum",
                            "catatan_kyc": row.get("catatan_kyc") or "",
                            "profile_photo": row.get("profile_photo") or "",
                            "created_at": row.get("created_at"),
                        },
                    )

                for row in devices:
                    Device.objects.update_or_create(
                        pk=row["id"],
                        defaults={
                            "slug": row["slug"],
                            "name": row["name"],
                            "series": row.get("series") or "Basic",
                            "color": row.get("color") or "",
                            "storage": row.get("storage") or "",
                            "rate_1h": row.get("rate_1h") or 0,
                            "rate_6h": row.get("rate_6h") or 0,
                            "rate_12h": row.get("rate_12h") or 0,
                            "daily_rate": row.get("daily_rate") or 0,
                            "stock_quantity": row.get("stock_quantity") or 0,
                            "description": row.get("description") or "",
                            "image_path": row.get("image_path") or "",
                            "is_active": bool(row.get("is_active", True)),
                            "created_at": row.get("created_at"),
                        },
                    )

                for row in promos:
                    Promotion.objects.update_or_create(
                        pk=row["id"],
                        defaults={
                            "title": row["title"],
                            "description": row.get("description") or "",
                            "promo_type": row.get("promo_type") or Promotion.Type.SPECIAL,
                            "promo_value": row.get("promo_value") or "",
                            "starts_on": row.get("starts_on"),
                            "ends_on": row.get("ends_on"),
                            "is_active": bool(row.get("is_active", True)),
                            "created_at": row.get("created_at"),
                        },
                    )

                for row in shipping_rates:
                    ShippingRate.objects.update_or_create(
                        pk=row["id"],
                        defaults={
                            "district": row["district"],
                            "distance_km": row.get("distance_km") or 0,
                            "shipping_fee": row.get("shipping_fee") or 0,
                            "is_active": bool(row.get("is_active", True)),
                        },
                    )

                for row in bookings:
                    Booking.objects.update_or_create(
                        pk=row["id"],
                        defaults={
                            "booking_code": row["booking_code"],
                            "user_id": row.get("user_id"),
                            "device_id": row["device_id"],
                            "renter_name": row.get("renter_name") or "Pelanggan lama",
                            "renter_phone": row.get("renter_phone") or "",
                            "district": row.get("district") or "",
                            "village": row.get("village") or "",
                            "start_date": row.get("start_date"),
                            # PyMySQL may return TIME columns as time or timedelta;
                            # Django's TimeField parser accepts their string form.
                            "start_time": str(row["start_time"]) if row.get("start_time") is not None else None,
                            "duration_days": row.get("duration_days") or 1,
                            "duration_unit": row.get("duration_unit") or "day",
                            "duration_value": row.get("duration_value") or row.get("duration_days") or 1,
                            "estimated_total": row.get("estimated_total") or 0,
                            "delivery_method": row.get("delivery_method") or "outlet",
                            "shipping_fee": row.get("shipping_fee") or 0,
                            "delivery_address": row.get("delivery_address") or "",
                            "promo_id": row.get("promo_id"),
                            "promo_code": row.get("promo_code") or "",
                            "discount_amount": row.get("discount_amount") or 0,
                            "status": row.get("status") or "pending",
                            "payment_method": row.get("payment_method") or "cod",
                            "payment_status": row.get("payment_status") or "unpaid",
                            "payment_proof": row.get("payment_proof") or "",
                            "midtrans_order_id": row.get("midtrans_order_id") or "",
                            "midtrans_transaction_id": row.get("midtrans_transaction_id") or "",
                            "qris_qr_url": row.get("qris_qr_url") or "",
                            "qris_qr_string": row.get("qris_qr_string") or "",
                            "qris_expires_at": row.get("qris_expires_at"),
                            "notes": row.get("notes") or "",
                            "admin_note": row.get("admin_note") or "",
                            "approved_at": row.get("approved_at"),
                            "rental_started_at": row.get("rental_started_at"),
                            "due_at": row.get("due_at"),
                            "return_requested_at": row.get("return_requested_at"),
                            "returned_at": row.get("returned_at"),
                            "created_at": row.get("created_at"),
                        },
                    )
                imported_models = [Customer, Device, Promotion, ShippingRate, Booking]
                with connections["default"].cursor() as cursor:
                    for statement in connections["default"].ops.sequence_reset_sql(no_style(), imported_models):
                        cursor.execute(statement)
        except Exception as error:
            raise CommandError(f"Import rolled back; PostgreSQL was not fully updated: {error}") from error

        for name, count in counts.items():
            self.stdout.write(f"Imported {count} {name}.")
