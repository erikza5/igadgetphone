from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="customer",
            name="account_status",
            field=models.CharField(
                choices=[("active", "Aktif"), ("suspended", "Suspend"), ("banned", "Banned")],
                default="active",
                max_length=12,
            ),
        ),
        migrations.AddField(
            model_name="customer",
            name="account_status_note",
            field=models.CharField(blank=True, max_length=255),
        ),
    ]
