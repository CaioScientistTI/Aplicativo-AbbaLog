from __future__ import annotations

from core.models import AuditLog, Employee


def record_audit(
    actor: Employee | None,
    action: str,
    entity_type: str,
    entity_id: str | int = "",
    changes: dict | None = None,
) -> AuditLog:
    return AuditLog.objects.create(
        actor=actor,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        changes=changes or {},
    )
