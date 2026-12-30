import secrets
from django.db import migrations, models
import django.db.models.deletion
import django.utils.timezone


def fill_tracking(apps, schema_editor):
    Trip = apps.get_model("core", "Trip")
    for trip in Trip.objects.filter(tracking_code__isnull=True):
        trip.tracking_code = secrets.token_urlsafe(18)
        trip.save(update_fields=["tracking_code"])


class Migration(migrations.Migration):
    dependencies = [("core", "0005_expense_coordinates")]
    operations = [
        migrations.AddField(model_name="lead", name="estimated_value", field=models.DecimalField(blank=True, decimal_places=2, max_digits=12, null=True)),
        migrations.AddField(model_name="lead", name="closed_value", field=models.DecimalField(blank=True, decimal_places=2, max_digits=12, null=True)),
        migrations.AddField(model_name="lead", name="assigned_to", field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="assigned_leads", to="core.employee")),
        migrations.AddField(model_name="trip", name="revenue_amount", field=models.DecimalField(blank=True, decimal_places=2, max_digits=12, null=True)),
        migrations.AddField(model_name="trip", name="lead", field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="trips", to="core.lead")),
        migrations.AddField(model_name="trip", name="tracking_code", field=models.CharField(blank=True, db_index=True, default=None, max_length=40, null=True)),
        migrations.RunPython(fill_tracking, migrations.RunPython.noop),
        migrations.AlterField(model_name="trip", name="tracking_code", field=models.CharField(blank=True, db_index=True, default=None, max_length=40, null=True, unique=True)),
        migrations.AlterField(model_name="tripphoto", name="kind", field=models.CharField(choices=[("SELFIE_INICIO", "Selfie início"), ("SELFIE_FIM", "Selfie fim"), ("OCORRENCIA", "Ocorrência"), ("SERVICO", "Serviço"), ("ENTREGA", "Entrega")], max_length=20)),
        migrations.CreateModel(name="DeliveryProof", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("client_sync_id", models.CharField(blank=True, db_index=True, max_length=80, null=True, unique=True)),
            ("receiver_name", models.CharField(max_length=160)),
            ("signature_data_url", models.TextField()),
            ("notes", models.CharField(blank=True, default="", max_length=280)),
            ("delivered_at", models.DateTimeField(default=django.utils.timezone.now)),
            ("created_at", models.DateTimeField(auto_now_add=True)),
            ("created_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="delivery_proofs", to="core.employee")),
            ("trip", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="delivery_proof", to="core.trip")),
        ]),
        migrations.CreateModel(name="InternalNotification", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("for_gestores", models.BooleanField(db_index=True, default=True)),
            ("kind", models.CharField(choices=[("LEAD_NOVO", "Lead novo"), ("ENTREGA", "Entrega registrada"), ("VIAGEM_CONCLUIDA", "Viagem concluída"), ("ALERTA", "Alerta")], db_index=True, max_length=30)),
            ("title", models.CharField(max_length=160)),
            ("message", models.CharField(blank=True, default="", max_length=280)),
            ("entity_type", models.CharField(blank=True, default="", max_length=60)),
            ("entity_id", models.CharField(blank=True, default="", max_length=64)),
            ("read_at", models.DateTimeField(blank=True, null=True)),
            ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
            ("recipient", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name="notifications", to="core.employee")),
        ], options={"ordering": ["-created_at"]}),
    ]
