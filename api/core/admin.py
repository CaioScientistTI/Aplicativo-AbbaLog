"""Django Admin sem bypass de PII.

Lead/AuditLog/Employee/Trip/GPS/foto/alerta nunca expõem telefone, nome
completo de cliente, gclid, hash, PIN ou coordenadas cruas — nem para
superusuário. Telefone completo só pelo reveal auditado do Gestor; Admin é
leitura operacional mascarada, sem add/change/delete nos sensíveis.
"""

from django.contrib import admin

from .models import (
    Alert,
    AuditLog,
    DeliveryProof,
    InternalNotification,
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
from .services.privacy import (
    mask_click_id,
    mask_person_name,
    mask_phone,
    redact_pii,
    sanitize_audit_changes,
)


class ReadOnlyMaskedAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def get_fields(self, request, obj=None):
        # Só campos declarados: campo sensível novo não vaza por padrão.
        return list(self.readonly_fields)


@admin.register(Lead)
class LeadAdmin(ReadOnlyMaskedAdmin):
    list_display = ("id", "contact_masked", "whatsapp_masked", "service_redacted", "stage", "created_at")
    # Só stage (choices): filtro por campo livre exibiria valores crus.
    list_filter = ("stage",)
    search_fields = ("id",)
    readonly_fields = (
        "id", "service_redacted", "origin_redacted", "destination_redacted",
        "cargo_redacted", "desired_date", "contact_masked",
        "whatsapp_masked", "summary_redacted", "source_redacted", "gclid_masked",
        "utm_redacted", "stage",
        "loss_reason_redacted", "notes_redacted", "qualified_at",
        "created_at", "updated_at",
    )

    def _red(self, obj, value):
        return redact_pii(value or "", obj.whatsapp, obj.contact_name)

    @admin.display(description="Serviço")
    def service_redacted(self, obj):
        return self._red(obj, obj.service)

    @admin.display(description="Origem")
    def origin_redacted(self, obj):
        return self._red(obj, obj.origin)

    @admin.display(description="Destino")
    def destination_redacted(self, obj):
        return self._red(obj, obj.destination)

    @admin.display(description="Carga/peso/volume/urgência")
    def cargo_redacted(self, obj):
        return self._red(obj, " · ".join(x for x in [obj.cargo_type, obj.weight, obj.volume, obj.urgency] if x))

    @admin.display(description="Página origem")
    def source_redacted(self, obj):
        return self._red(obj, obj.source_page)

    @admin.display(description="UTM")
    def utm_redacted(self, obj):
        return self._red(obj, " / ".join(x for x in [obj.utm_source, obj.utm_medium, obj.utm_campaign] if x))

    @admin.display(description="Contato")
    def contact_masked(self, obj):
        return mask_person_name(obj.contact_name)

    @admin.display(description="WhatsApp")
    def whatsapp_masked(self, obj):
        return mask_phone(obj.whatsapp)

    @admin.display(description="gclid")
    def gclid_masked(self, obj):
        return mask_click_id(obj.gclid) or "—"

    @admin.display(description="Resumo (redigido)")
    def summary_redacted(self, obj):
        return redact_pii(obj.summary_text, obj.whatsapp, obj.contact_name)

    @admin.display(description="Motivo perda (redigido)")
    def loss_reason_redacted(self, obj):
        return redact_pii(obj.loss_reason, obj.whatsapp, obj.contact_name)

    @admin.display(description="Notas (redigidas)")
    def notes_redacted(self, obj):
        return redact_pii(obj.notes, obj.whatsapp, obj.contact_name)


@admin.register(AuditLog)
class AuditLogAdmin(ReadOnlyMaskedAdmin):
    list_display = ("id", "action", "entity_type", "entity_id", "actor", "created_at")
    list_filter = ("action", "entity_type")
    search_fields = ("action", "entity_type", "entity_id")
    readonly_fields = ("id", "actor", "action", "entity_type", "entity_id", "changes_sanitized", "created_at")

    @admin.display(description="Alterações (sanitizadas)")
    def changes_sanitized(self, obj):
        return sanitize_audit_changes(obj.changes or {})


@admin.register(Employee)
class EmployeeAdmin(ReadOnlyMaskedAdmin):
    list_display = ("id", "name", "matricula", "role", "approval_status")
    list_filter = ("role", "approval_status")
    readonly_fields = ("id", "name", "matricula", "role", "approval_status", "helper_photo_required", "created_at", "updated_at")


@admin.register(Trip)
class TripAdmin(ReadOnlyMaskedAdmin):
    list_display = ("id", "employee", "status", "started_at", "distance_km", "calculated_cost")
    list_filter = ("status",)
    readonly_fields = (
        "id", "employee", "role_snapshot", "vehicle", "region",
        "customer_masked", "destination_redacted", "status", "started_at",
        "ended_at", "distance_km", "gps_distance_km", "distance_source",
        "calculated_cost", "created_at", "updated_at",
    )

    @admin.display(description="Cliente")
    def customer_masked(self, obj):
        return mask_person_name(obj.customer_name) if obj.customer_name else "—"

    @admin.display(description="Destino")
    def destination_redacted(self, obj):
        return redact_pii(obj.destination_label or "", None, obj.customer_name or None)


@admin.register(TripGpsPoint)
class TripGpsPointAdmin(ReadOnlyMaskedAdmin):
    list_display = ("id", "trip", "recorded_at", "accuracy_m", "is_mock_suspected")
    readonly_fields = ("id", "trip", "recorded_at", "accuracy_m", "speed_kmh", "is_mock_suspected", "source")


@admin.register(TripPhoto)
class TripPhotoAdmin(ReadOnlyMaskedAdmin):
    list_display = ("id", "trip", "kind", "captured_at")
    readonly_fields = ("id", "trip", "kind", "content_type", "size_bytes", "captured_at")


@admin.register(Alert)
class AlertAdmin(ReadOnlyMaskedAdmin):
    list_display = ("id", "alert_type", "severity", "employee", "created_at")
    list_filter = ("alert_type", "severity")
    readonly_fields = ("id", "alert_type", "severity", "trip", "employee", "message_redacted", "details_sanitized", "acknowledged_by", "acknowledged_at", "created_at")

    @admin.display(description="Mensagem (redigida)")
    def message_redacted(self, obj):
        return redact_pii(obj.message)

    @admin.display(description="Detalhes (sanitizados)")
    def details_sanitized(self, obj):
        return sanitize_audit_changes(obj.details or {})


@admin.register(DeliveryProof)
class DeliveryProofAdmin(ReadOnlyMaskedAdmin):
    list_display = ("id", "trip", "receiver_masked", "delivered_at")
    readonly_fields = ("id", "trip", "receiver_masked", "notes_redacted", "delivered_at", "created_by", "created_at")
    @admin.display(description="Recebedor")
    def receiver_masked(self, obj):
        return mask_person_name(obj.receiver_name)
    @admin.display(description="Notas (redigidas)")
    def notes_redacted(self, obj):
        return redact_pii(obj.notes, None, obj.receiver_name)

@admin.register(InternalNotification)
class InternalNotificationAdmin(ReadOnlyMaskedAdmin):
    list_display = ("id", "kind", "title", "created_at", "read_at")
    list_filter = ("kind",)
    readonly_fields = ("id", "kind", "title", "message_redacted", "entity_type", "entity_id", "created_at", "read_at")
    @admin.display(description="Mensagem (redigida)")
    def message_redacted(self, obj):
        return redact_pii(obj.message)

for model in [Vehicle, TariffRate, OperationRegion, OperationalSettings]:
    admin.site.register(model)
