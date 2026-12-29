from django.db import migrations, models
class Migration(migrations.Migration):
    dependencies=[("core","0004_matricula")]
    operations=[migrations.AddField(model_name="tripexpense",name="lat",field=models.FloatField(blank=True,null=True)),migrations.AddField(model_name="tripexpense",name="lng",field=models.FloatField(blank=True,null=True)),migrations.AddField(model_name="tripexpense",name="client_sync_id",field=models.CharField(blank=True,db_index=True,max_length=80,null=True,unique=True))]
