from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0009_customer_email_optional"),
    ]

    operations = [
        migrations.AlterField(
            model_name="customer",
            name="selfie_file",
            field=models.CharField(blank=True, max_length=255, null=True),
        ),
    ]
