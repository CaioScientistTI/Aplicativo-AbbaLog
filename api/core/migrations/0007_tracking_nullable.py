from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("core", "0006_portal_canhoto_crm_notificacoes")]
    operations = [
        migrations.AlterField(
            model_name="trip",
            name="tracking_code",
            field=models.CharField(blank=True, db_index=True, default=None, max_length=40, null=True, unique=True),
        ),
    ]
