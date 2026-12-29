from django.db import migrations, models

def assign(apps, schema_editor):
    Employee=apps.get_model("core","Employee")
    nxt=1001
    for emp in Employee.objects.order_by("id"):
        emp.matricula=nxt; nxt+=1; emp.save(update_fields=["matricula"])
    Counter=apps.get_model("core","MatriculaCounter"); Counter.objects.update_or_create(singleton_id=1,defaults={"next_value":nxt})

class Migration(migrations.Migration):
    dependencies=[("core","0003_trilha_rota_bi")]
    operations=[migrations.CreateModel(name="MatriculaCounter",fields=[("singleton_id",models.PositiveIntegerField(default=1,primary_key=True,serialize=False)),("next_value",models.PositiveIntegerField(default=1001))]),migrations.AddField(model_name="employee",name="matricula",field=models.PositiveIntegerField(blank=True,db_index=True,null=True,unique=True)),migrations.RunPython(assign,migrations.RunPython.noop)]
