from __future__ import annotations

import math
from decimal import Decimal

from rest_framework import serializers

from .models import (
    Alert,
    AuditLog,
    Employee,
    EmployeeSession,
    Lead,
    OperationalSettings,
    OperationRegion,
    TariffRate,
    Trip,
    TripGpsPoint,
    TripPhoto,
    Vehicle,
)

from .services.privacy import mask_click_id, mask_person_name, mask_phone, redact_pii, sanitize_audit_changes

PUBLIC_EMPLOYEE_ROLES = [
    (Employee.Role.MOTORISTA, Employee.Role.MOTORISTA.label),
    (Employee.Role.AJUDANTE, Employee.Role.AJUDANTE.label),
    (Employee.Role.ESCRITORIO, Employee.Role.ESCRITORIO.label),
]


def _validate_finite_coord(value: float | None, min_v: float, max_v: float, label: str) -> float | None:
    if value is None:
        return None
    if not math.isfinite(value):
        raise serializers.ValidationError(f"{label} deve ser um número finito válido.")
    if value < min_v or value > max_v:
        raise serializers.ValidationError(f"{label} deve estar entre {min_v} e {max_v}.")
    return value


def _validate_non_negative_float(value: float | None, label: str) -> float | None:
    if value is None:
        return None
    if not math.isfinite(value) or value < 0:
        raise serializers.ValidationError(f"{label} não pode ser negativo ou inválido.")
    return value


class EmployeeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Employee
        fields = [
            "id",
            "name",
            "matricula",
            "role",
            "approval_status",
            "helper_photo_required",
            "lgpd_gps_consent_at",
            "created_at",
        ]
        read_only_fields = ["id", "matricula", "created_at", "lgpd_gps_consent_at"]


class EmployeeSessionSerializer(serializers.ModelSerializer):
    is_active = serializers.BooleanField(read_only=True)

    class Meta:
        model = EmployeeSession
        fields = ["id", "device_info", "created_at", "expires_at", "revoked_at", "is_active"]
        read_only_fields = fields


class EmployeeRegisterSerializer(serializers.Serializer):
    """Cadastro publico restrito a perfis operacionais (nunca GESTOR)."""

    name = serializers.CharField(max_length=120)
    role = serializers.CharField(max_length=20)
    pin = serializers.CharField(min_length=4, max_length=8, write_only=True)

    def validate_name(self, value: str) -> str:
        clean = " ".join(value.strip().split())
        if len(clean) < 2:
            raise serializers.ValidationError("Informe seu nome completo.")
        return clean

    def validate_role(self, value: str) -> str:
        allowed = {Employee.Role.MOTORISTA, Employee.Role.AJUDANTE, Employee.Role.ESCRITORIO}
        if value == Employee.Role.GESTOR:
            raise serializers.ValidationError(
                "Perfil Gestor não pode ser escolhido no cadastro público. "
                "Use o provisionamento protegido ou peça promoção a um gestor existente."
            )
        if value not in allowed:
            raise serializers.ValidationError("Função inválida.")
        return value

    def validate_pin(self, value: str) -> str:
        if not value.isdigit():
            raise serializers.ValidationError("O PIN deve conter apenas números (4 a 8 dígitos).")
        return value


class GestorBootstrapSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    pin = serializers.CharField(min_length=4, max_length=8, write_only=True)
    bootstrap_code = serializers.CharField(min_length=6, max_length=200, write_only=True)
    device_info = serializers.CharField(max_length=200, required=False, allow_blank=True)

    def validate_pin(self, value: str) -> str:
        if not value.isdigit():
            raise serializers.ValidationError("O PIN deve conter apenas números (4 a 8 dígitos).")
        return value


class EmployeeLoginSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120, required=False, allow_blank=True)
    matricula = serializers.IntegerField(required=False, min_value=1001)
    identifier = serializers.CharField(max_length=120, required=False, allow_blank=True)
    pin = serializers.CharField(min_length=4, max_length=8, write_only=True)
    device_info = serializers.CharField(max_length=200, required=False, allow_blank=True)


class LeadPublicCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Lead
        fields = [
            "id",
            "service",
            "origin",
            "destination",
            "cargo_type",
            "weight",
            "volume",
            "desired_date",
            "urgency",
            "contact_name",
            "whatsapp",
            "summary_text",
            "source_page",
            "gclid",
            "utm_source",
            "utm_medium",
            "utm_campaign",
            "utm_term",
            "utm_content",
            "stage",
            "created_at",
        ]
        read_only_fields = ["id", "stage", "created_at"]

    def validate_whatsapp(self, value: str) -> str:
        digits = "".join(ch for ch in value if ch.isdigit())
        if len(digits) < 10 or len(digits) > 15:
            raise serializers.ValidationError("Informe um WhatsApp válido com DDD.")
        return value.strip()


class LeadGestorSerializer(serializers.ModelSerializer):
    """Lead para o Gestor com PII mascarada NO SERVIDOR.

    `whatsapp` sai sempre mascarado; o número completo só sai pelo
    endpoint auditado POST /leads/<id>/reveal-contact/ (perfil Gestor).
    `summary_text`/`notes` são redigidos na leitura porque o resumo da
    cotação embute o telefone em texto livre. Escrita (estágio, notas)
    continua funcionando como antes.
    """

    whatsapp_masked = serializers.SerializerMethodField()
    whatsapp_revealed = serializers.SerializerMethodField()
    has_gclid = serializers.SerializerMethodField()

    class Meta:
        model = Lead
        fields = [
            "id", "service", "origin", "destination", "cargo_type", "weight",
            "volume", "desired_date", "urgency", "contact_name", "whatsapp",
            "whatsapp_masked", "whatsapp_revealed", "summary_text", "source_page",
            "gclid", "has_gclid", "utm_source", "utm_medium", "utm_campaign", "utm_term",
            "utm_content", "stage", "loss_reason", "notes", "qualified_at",
            "offline_conversion_payload", "estimated_value", "closed_value", "assigned_to", "created_at", "updated_at",
        ]
        # whatsapp/summary saem mascarados/redigidos: read-only para um PATCH
        # nunca sobrescrever o número real com o valor mascarado da tela.
        read_only_fields = [
            "id", "created_at", "updated_at", "qualified_at",
            "offline_conversion_payload", "whatsapp", "summary_text",
            "contact_name", "gclid", "source_page",
            "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
        ]

    def validate_estimated_value(self, value):
        if value is not None and value < 0: raise serializers.ValidationError("Valor estimado não pode ser negativo.")
        return value
    def validate_closed_value(self, value):
        if value is not None and value < 0: raise serializers.ValidationError("Valor fechado não pode ser negativo.")
        return value
    def validate_assigned_to(self, value):
        if value is not None and value.approval_status != Employee.ApprovalStatus.APROVADO:
            raise serializers.ValidationError("Responsável precisa ser funcionário aprovado.")
        return value
    def validate_notes(self, value: str) -> str:
        # Nota livre não vira depósito de PII: redige antes de salvar.
        known = self.instance.whatsapp if self.instance else None
        name = self.instance.contact_name if self.instance else None
        return redact_pii(value, known, name)

    def validate_loss_reason(self, value: str) -> str:
        known = self.instance.whatsapp if self.instance else None
        name = self.instance.contact_name if self.instance else None
        return redact_pii(value, known, name)

    def get_has_gclid(self, obj) -> bool:
        return bool(obj.gclid)

    def get_whatsapp_masked(self, obj) -> str:
        return mask_phone(obj.whatsapp)

    def get_whatsapp_revealed(self, obj) -> bool:
        return False

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["whatsapp"] = mask_phone(instance.whatsapp)
        # Lista/detalhe: nome parcial e gclid truncado; completo só na
        # exportação offline Ads (Gestor) e reveal auditado (telefone).
        data["contact_name"] = mask_person_name(instance.contact_name)
        data["gclid"] = mask_click_id(instance.gclid)
        for field in ("service", "summary_text", "notes", "origin", "destination", "cargo_type", "weight", "volume", "urgency", "source_page", "loss_reason", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"):
            if isinstance(data.get(field), str):
                data[field] = redact_pii(data[field], instance.whatsapp, instance.contact_name)
        if data.get("offline_conversion_payload"):
            # Hash/gclid completos são para importação Ads, não para a tela.
            payload = dict(data["offline_conversion_payload"])
            payload.pop("hashed_phone_sha256", None)
            if payload.get("gclid"):
                payload["gclid"] = mask_click_id(str(payload["gclid"]))
            data["offline_conversion_payload"] = sanitize_audit_changes(payload)
        return data


class VehicleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vehicle
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_axles(self, value: int) -> int:
        if value < 1 or value > 12:
            raise serializers.ValidationError("Número de eixos deve estar entre 1 e 12.")
        return value

    def validate_plate(self, value: str) -> str:
        clean = value.strip().upper().replace(" ", "")
        if len(clean) < 6:
            raise serializers.ValidationError("Informe uma placa válida.")
        return clean


class TariffRateSerializer(serializers.ModelSerializer):
    class Meta:
        model = TariffRate
        fields = "__all__"
        read_only_fields = ["id", "updated_at"]

    def validate_axles(self, value: int) -> int:
        if value < 1 or value > 12:
            raise serializers.ValidationError("Número de eixos deve estar entre 1 e 12.")
        return value

    def validate_cost_per_km(self, value: Decimal) -> Decimal:
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Custo por km deve ser maior que zero.")
        return value


class OperationRegionSerializer(serializers.ModelSerializer):
    class Meta:
        model = OperationRegion
        fields = "__all__"
        read_only_fields = ["id", "updated_at"]

    def validate_region_factor(self, value: Decimal) -> Decimal:
        if value <= Decimal("0.000"):
            raise serializers.ValidationError("Fator regional deve ser maior que zero.")
        return value

    def validate_center_lat(self, value: float | None) -> float | None:
        return _validate_finite_coord(value, -90.0, 90.0, "Latitude do centro")

    def validate_center_lng(self, value: float | None) -> float | None:
        return _validate_finite_coord(value, -180.0, 180.0, "Longitude do centro")

    def validate_radius_km(self, value: float | None) -> float | None:
        if value is not None and (not math.isfinite(value) or value <= 0):
            raise serializers.ValidationError("Raio da cerca virtual deve ser maior que zero.")
        return value

    def validate(self, attrs):
        lat = attrs.get("center_lat", getattr(self.instance, "center_lat", None))
        lng = attrs.get("center_lng", getattr(self.instance, "center_lng", None))
        if (lat is None) != (lng is None):
            raise serializers.ValidationError(
                "Informe latitude e longitude juntas para definir a cerca virtual."
            )
        return attrs


class OperationalSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = OperationalSettings
        fields = [
            "max_stopped_minutes",
            "max_jump_kmh",
            "gps_signal_timeout_minutes",
            "gps_retention_days",
            "tracker_api_provider",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]

    def validate_max_stopped_minutes(self, value: int) -> int:
        if value < 1:
            raise serializers.ValidationError("Limite de parada deve ser pelo menos 1 minuto.")
        return value

    def validate_max_jump_kmh(self, value: int) -> int:
        if value < 20:
            raise serializers.ValidationError("Limite de velocidade de salto deve ser >= 20 km/h.")
        return value

    def validate_gps_signal_timeout_minutes(self, value: int) -> int:
        if value < 1:
            raise serializers.ValidationError("Timeout de sinal GPS deve ser >= 1 minuto.")
        return value

    def validate_gps_retention_days(self, value: int) -> int:
        if value < 1:
            raise serializers.ValidationError("Retenção LGPD deve ser >= 1 dia.")
        return value


class TripStartSerializer(serializers.Serializer):
    client_sync_id = serializers.CharField(max_length=80, required=False, allow_blank=True, allow_null=True)
    vehicle = serializers.IntegerField(required=False, allow_null=True)
    region = serializers.IntegerField(required=False, allow_null=True)
    customer_name = serializers.CharField(max_length=160, required=False, allow_blank=True, default="")
    destination_label = serializers.CharField(max_length=180, required=False, allow_blank=True, default="")
    service_description = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    gps_consent_confirmed = serializers.BooleanField(required=False, default=False)
    started_at = serializers.DateTimeField(required=False, allow_null=True)
    start_lat = serializers.FloatField(required=False, allow_null=True)
    start_lng = serializers.FloatField(required=False, allow_null=True)
    accuracy_m = serializers.FloatField(required=False, allow_null=True)
    is_mock_suspected = serializers.BooleanField(required=False, default=False)
    source = serializers.CharField(max_length=30, required=False, default="PWA_GPS")
    selfie_data_url = serializers.CharField(required=False, allow_blank=True, allow_null=True)

    def validate_start_lat(self, value: float | None) -> float | None:
        return _validate_finite_coord(value, -90.0, 90.0, "Latitude inicial")

    def validate_start_lng(self, value: float | None) -> float | None:
        return _validate_finite_coord(value, -180.0, 180.0, "Longitude inicial")

    def validate_accuracy_m(self, value: float | None) -> float | None:
        return _validate_non_negative_float(value, "Precisão GPS")

    def validate(self, attrs):
        if (attrs.get("start_lat") is None) != (attrs.get("start_lng") is None):
            raise serializers.ValidationError(
                "Latitude e longitude iniciais devem ser enviadas juntas."
            )
        return attrs


class TripStopSerializer(serializers.Serializer):
    client_sync_id = serializers.CharField(max_length=80, required=False, allow_blank=True, allow_null=True)
    ended_at = serializers.DateTimeField(required=False, allow_null=True)
    end_lat = serializers.FloatField(required=False, allow_null=True)
    end_lng = serializers.FloatField(required=False, allow_null=True)
    accuracy_m = serializers.FloatField(required=False, allow_null=True)
    is_mock_suspected = serializers.BooleanField(required=False, default=False)
    source = serializers.CharField(max_length=30, required=False, default="PWA_GPS")
    selfie_data_url = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    occurrences = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")
    manual_distance_km = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, allow_null=True
    )

    def validate_end_lat(self, value: float | None) -> float | None:
        return _validate_finite_coord(value, -90.0, 90.0, "Latitude final")

    def validate_end_lng(self, value: float | None) -> float | None:
        return _validate_finite_coord(value, -180.0, 180.0, "Longitude final")

    def validate_accuracy_m(self, value: float | None) -> float | None:
        return _validate_non_negative_float(value, "Precisão GPS")

    def validate_manual_distance_km(self, value: Decimal | None) -> Decimal | None:
        if value is not None:
            if value < Decimal("0.00"):
                raise serializers.ValidationError("Distância manual não pode ser negativa.")
            if value > Decimal("50000.00"):
                raise serializers.ValidationError("Distância manual acima do limite operacional (50.000 km).")
        return value

    def validate(self, attrs):
        if (attrs.get("end_lat") is None) != (attrs.get("end_lng") is None):
            raise serializers.ValidationError(
                "Latitude e longitude finais devem ser enviadas juntas."
            )
        return attrs


class TripDistanceAdjustSerializer(serializers.Serializer):
    distance_km = serializers.DecimalField(max_digits=10, decimal_places=2)
    reason = serializers.CharField(min_length=5, max_length=280)

    def validate_distance_km(self, value: Decimal) -> Decimal:
        if value < Decimal("0.00"):
            raise serializers.ValidationError("Distância ajustada não pode ser negativa.")
        if value > Decimal("50000.00"):
            raise serializers.ValidationError("Distância ajustada acima do limite operacional (50.000 km).")
        return value

    def validate_reason(self, value: str) -> str:
        clean = value.strip()
        if len(clean) < 5:
            raise serializers.ValidationError("Informe uma justificativa clara (mínimo 5 caracteres).")
        return clean


class TripGpsPointSerializer(serializers.ModelSerializer):
    class Meta:
        model = TripGpsPoint
        fields = [
            "id",
            "client_sync_id",
            "recorded_at",
            "lat",
            "lng",
            "accuracy_m",
            "speed_kmh",
            "is_mock_suspected",
            "source",
        ]
        read_only_fields = ["id"]

    def validate_lat(self, value: float) -> float:
        return _validate_finite_coord(value, -90.0, 90.0, "Latitude")  # type: ignore[return-value]

    def validate_lng(self, value: float) -> float:
        return _validate_finite_coord(value, -180.0, 180.0, "Longitude")  # type: ignore[return-value]

    def validate_accuracy_m(self, value: float | None) -> float | None:
        return _validate_non_negative_float(value, "Precisão GPS")

    def validate_speed_kmh(self, value: float | None) -> float | None:
        return _validate_non_negative_float(value, "Velocidade")


class TripPhotoUploadSerializer(serializers.Serializer):
    client_sync_id = serializers.CharField(max_length=80, required=False, allow_blank=True, allow_null=True)
    kind = serializers.ChoiceField(choices=TripPhoto.Kind.choices)
    image_data_url = serializers.CharField(write_only=True)
    caption = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    captured_at = serializers.DateTimeField(required=False, allow_null=True)


class TripPhotoSerializer(serializers.ModelSerializer):
    content_url = serializers.SerializerMethodField()

    class Meta:
        model = TripPhoto
        fields = [
            "id",
            "client_sync_id",
            "kind",
            "storage_key",
            "storage_backend",
            "content_type",
            "size_bytes",
            "sha256_hash",
            "caption",
            "captured_at",
            "content_url",
        ]
        read_only_fields = fields

    def get_content_url(self, obj: TripPhoto) -> str:
        return f"/api/v1/trips/{obj.trip_id}/photos/{obj.id}/content/"


class AlertSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source="employee.name", read_only=True)
    acknowledged_by_name = serializers.CharField(
        source="acknowledged_by.name", read_only=True
    )

    class Meta:
        model = Alert
        fields = [
            "id",
            "alert_type",
            "severity",
            "trip",
            "employee",
            "employee_name",
            "message",
            "details",
            "acknowledged_by",
            "acknowledged_by_name",
            "acknowledged_at",
            "created_at",
        ]
        read_only_fields = ["id", "created_at", "acknowledged_by", "acknowledged_at"]


class TripSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source="employee.name", read_only=True)
    vehicle_plate = serializers.CharField(source="vehicle.plate", read_only=True)
    vehicle_axles = serializers.SerializerMethodField()
    region_name = serializers.SerializerMethodField()
    distance_adjusted_by_name = serializers.CharField(
        source="distance_adjusted_by.name", read_only=True
    )
    gps_points = TripGpsPointSerializer(many=True, read_only=True)
    photos = TripPhotoSerializer(many=True, read_only=True)
    photos_count = serializers.IntegerField(source="photos.count", read_only=True)
    alerts_count = serializers.IntegerField(source="alerts.count", read_only=True)
    margin_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Trip
        fields = [
            "id",
            "client_sync_id",
            "stop_sync_id",
            "employee",
            "employee_name",
            "role_snapshot",
            "vehicle",
            "vehicle_plate",
            "vehicle_axles",
            "applied_vehicle_axles",
            "helper",
            "region",
            "region_name",
            "applied_region_name",
            "customer_name",
            "destination_label",
            "service_description",
            "status",
            "gps_consent_confirmed",
            "started_at",
            "ended_at",
            "start_lat",
            "start_lng",
            "end_lat",
            "end_lng",
            "gps_distance_km",
            "manual_distance_km",
            "distance_km",
            "distance_source",
            "distance_adjustment_reason",
            "distance_adjusted_by",
            "distance_adjusted_by_name",
            "distance_adjusted_at",
            "applied_cost_per_km",
            "applied_region_factor",
            "rates_locked_at",
            "calculated_cost",
            "revenue_amount",
            "margin_amount",
            "lead",
            "tracking_code",
            "occurrences",
            "gps_points",
            "photos",
            "photos_count",
            "alerts_count",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "employee",
            "role_snapshot",
            "status",
            "gps_distance_km",
            "distance_km",
            "distance_source",
            "applied_vehicle_axles",
            "applied_region_name",
            "applied_cost_per_km",
            "applied_region_factor",
            "rates_locked_at",
            "calculated_cost",
            "tracking_code", "revenue_amount", "lead",
            "created_at",
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request") if self.context else None
        user = getattr(request, "user", None)
        if not (isinstance(user, Employee) and user.role == Employee.Role.GESTOR):
            for f in ("revenue_amount", "margin_amount", "lead"):
                data.pop(f, None)
        return data
    def get_vehicle_axles(self, obj: Trip) -> int | None:
        if obj.applied_vehicle_axles is not None:
            return obj.applied_vehicle_axles
        return obj.vehicle.axles if obj.vehicle else None

    def get_region_name(self, obj: Trip) -> str | None:
        if obj.applied_region_name:
            return obj.applied_region_name
        return obj.region.name if obj.region else None


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.name", read_only=True)
    changes = serializers.SerializerMethodField()

    def get_changes(self, obj):
        # Logs históricos também saem sanitizados (hash/telefone fora da tela).
        return sanitize_audit_changes(obj.changes or {})

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor",
            "actor_name",
            "action",
            "entity_type",
            "entity_id",
            "changes",
            "created_at",
        ]
