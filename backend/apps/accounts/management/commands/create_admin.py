from getpass import getpass

from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import Customer


class Command(BaseCommand):
    help = "Create an administrator account for the React/Django application."

    def add_arguments(self, parser):
        parser.add_argument("--name", required=True, help="Administrator display name.")
        parser.add_argument("--username", required=True)
        parser.add_argument("--email", required=True)

    def handle(self, *args, **options):
        name = options["name"].strip()
        username = options["username"].strip().lower()
        email = options["email"].strip().lower()
        if not name or len(name) > 120 or len(username) > 60 or len(email) > 120:
            raise CommandError("Name, username, or email is invalid or too long.")
        if Customer.objects.filter(username__iexact=username).exists() or Customer.objects.filter(email__iexact=email).exists():
            raise CommandError("That username or email is already registered.")
        password = getpass("New admin password (min 12 characters): ")
        confirm = getpass("Confirm password: ")
        if len(password) < 12 or password != confirm:
            raise CommandError("Passwords must match and contain at least 12 characters.")
        Customer.objects.create(
            full_name=name,
            username=username,
            email=email,
            password_hash=make_password(password),
            role=Customer.Role.ADMIN,
        )
        self.stdout.write(self.style.SUCCESS(f"Admin account created for {email}."))
