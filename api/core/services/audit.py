from __future__ import annotations

from core.models import AuditLog, Employee
from core.services.privacy import sanitize_audit_changes


def record_audit(
    actor: Employee | None,
    action: str,
    entity_type: str,
    entity_id: str | int = "",
    changes: dict | None = None,
) -> AuditLog:
    # Auditoria geral nunca guarda hash de telefone/PIN/token nem telefone
    # em texto livre: sanitização central, não depende de cada chamador.
    return AuditLog.objects.create(
        actor=actor,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        changes=sanitize_audit_changes(changes or {}),
    )
