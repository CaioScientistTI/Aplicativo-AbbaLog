from django.contrib import admin

from .models import (
    Alert,
    AuditLog,
    Employee,
    Lead,
    OperationalSettings,
    OperationRegion,
    TariffRate,
    Trip,
    TripGpsPoint,
    TripPhoto,
    Vehicle,
)

for model in [
    Employee,
    Lead,
    Vehicle,
    TariffRate,
    OperationRegion,
    OperationalSettings,
    Trip,
    TripGpsPoint,
    TripPhoto,
    Alert,
    AuditLog,
]:
    admin.site.register(model)
