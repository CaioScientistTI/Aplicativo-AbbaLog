from __future__ import annotations

from django.conf import settings as dj_settings
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.models import Employee
from django.db.migrations.recorder import MigrationRecorder
import os
from django.db import connection


def _schema_diag():
    try:
        with connection.cursor() as c:
            tables = connection.introspection.table_names(c)
            cols = {}
            for t in ("core_trip", "core_lead"):
                if t in tables:
                    cols[t] = [col.name for col in connection.introspection.get_table_description(c, t)]
            return {"tables_new": [t for t in tables if t in ("core_deliveryproof", "core_internalnotification")], "cols": cols}
    except Exception as exc:
        return {"error": str(exc)[:200]}

@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    is_ephemeral = bool(getattr(dj_settings, "DATABASE_IS_EPHEMERAL", False))
    has_gestor = Employee.objects.filter(
        role=Employee.Role.GESTOR,
        approval_status=Employee.ApprovalStatus.APROVADO,
    ).exists()
    bootstrap_configured = bool(getattr(dj_settings, "GESTOR_BOOTSTRAP_CODE", ""))

    warnings: list[str] = []
    if is_ephemeral:
        warnings.append("Banco efêmero ativo; configure PostgreSQL persistente (DATABASE_URL / Neon).")
    if not has_gestor:
        warnings.append("Nenhum gestor inicial provisionado.")

    return Response(
        {
            "status": "ok",
            "service": "abba-log-api",
            "version": "v1",
            "database_mode": (
                "ephemeral_sqlite_configure_postgres" if is_ephemeral else "persistent"
            ),
            "has_gestor": has_gestor,
            "gestor_bootstrap_configured": bootstrap_configured,
            "production_ready": (not is_ephemeral) and has_gestor,
            "warnings": warnings,
            "migrations_applied": list(MigrationRecorder.Migration.objects.filter(app="core").order_by("applied").values_list("name", flat=True)),
            "schema_diag": _schema_diag(),
            "migrate_error": os.environ.get("ABBA_MIGRATE_ERROR", "")[:300],
        }
    )
