from rest_framework import serializers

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


class EmployeeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Employee
        fields = [
            "id",
            "name",
            "role",
            "approval_status",
            "helper_photo_required",
            "lgpd_gps_consent_at",
            "created_at",
        ]
        read_only_fields = ["id", "created_at", "lgpd_gps_consent_at"]


class EmployeeRegisterSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    role = serializers.ChoiceField(choices=Employee.Role.choices)
    pin = serializers.CharField(min_length=4, max_length=8, write_only=True)

    def validate_pin(self, value: str) -> str:
        if not value.isdigit():
            raise serializers.ValidationError("O PIN deve conter apenas números (4 a 8 dígitos).")
        return value


class EmployeeLoginSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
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


class LeadGestorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Lead
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at", "qualified_at", "offline_conversion_payload"]


class VehicleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vehicle
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]


class TariffRateSerializer(serializers.ModelSerializer):
    class Meta:
        model = TariffRate
        fields = "__all__"
        read_only_fields = ["id", "updated_at"]


class OperationRegionSerializer(serializers.ModelSerializer):
    class Meta:
        model = OperationRegion
        fields = "__all__"
        read_only_fields = ["id", "updated_at"]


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


class TripPhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model = TripPhoto
        fields = ["id", "client_sync_id", "kind", "image_data_url", "caption", "captured_at"]
        read_only_fields = ["id"]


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
    vehicle_axles = serializers.IntegerField(source="vehicle.axles", read_only=True)
    region_name = serializers.CharField(source="region.name", read_only=True)
    gps_points = TripGpsPointSerializer(many=True, read_only=True)
    photos_count = serializers.IntegerField(source="photos.count", read_only=True)
    alerts_count = serializers.IntegerField(source="alerts.count", read_only=True)

    class Meta:
        model = Trip
        fields = [
            "id",
            "client_sync_id",
            "employee",
            "employee_name",
            "role_snapshot",
            "vehicle",
            "vehicle_plate",
            "vehicle_axles",
            "helper",
            "region",
            "region_name",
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
            "distance_km",
            "applied_cost_per_km",
            "applied_region_factor",
            "calculated_cost",
            "occurrences",
            "gps_points",
            "photos_count",
            "alerts_count",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "employee",
            "role_snapshot",
            "status",
            "distance_km",
            "applied_cost_per_km",
            "applied_region_factor",
            "calculated_cost",
            "created_at",
        ]


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.name", read_only=True)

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
