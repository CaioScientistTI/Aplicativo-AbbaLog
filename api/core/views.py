from decimal import Decimal
import csv
import io

from django.db.models import Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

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
from .permissions import IsApprovedEmployee, IsGestor
from .serializers import (
    AlertSerializer,
    AuditLogSerializer,
    EmployeeLoginSerializer,
    EmployeeRegisterSerializer,
    EmployeeSerializer,
    LeadGestorSerializer,
    LeadPublicCreateSerializer,
    OperationalSettingsSerializer,
    OperationRegionSerializer,
    TariffRateSerializer,
    TripGpsPointSerializer,
    TripPhotoSerializer,
    TripSerializer,
    VehicleSerializer,
)
from .services import (
    build_offline_conversion_payload,
    evaluate_gps_point_alerts,
    generate_cost_report_csv,
    generate_cost_report_pdf,
    recalculate_trip_metrics,
    record_audit,
)


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    from django.conf import settings as dj_settings

    return Response(
        {
            "status": "ok",
            "service": "abba-log-api",
            "version": "v1",
            "database_mode": (
                "ephemeral_sqlite_configure_postgres"
                if getattr(dj_settings, "DATABASE_IS_EPHEMERAL", False)
                else "persistent"
            ),
            "has_gestor": Employee.objects.filter(
                role=Employee.Role.GESTOR,
                approval_status=Employee.ApprovalStatus.APROVADO,
            ).exists(),
        }
    )


# -------------------- AUTENTICACAO POR PIN (HASH) --------------------


@api_view(["POST"])
@permission_classes([AllowAny])
def auth_register(request):
    """
    Cadastro unico do funcionario (nome + funcao + PIN com hash).
    Todo novo cadastro nasce PENDENTE ate o Gestor aprovar — excecao segura apenas
    quando ainda nao existe NENHUM gestor aprovado no sistema (primeiro setup).
    """
    ser = EmployeeRegisterSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    name = ser.validated_data["name"].strip()
    role = ser.validated_data["role"]
    pin = ser.validated_data["pin"]
    norm = Employee.normalize_name(name)

    if Employee.objects.filter(normalized_name=norm).exists():
        return Response(
            {"detail": "Já existe um cadastro com este nome. Faça login com seu PIN."},
            status=status.HTTP_409_CONFLICT,
        )

    no_gestor_yet = not Employee.objects.filter(
        role=Employee.Role.GESTOR,
        approval_status=Employee.ApprovalStatus.APROVADO,
    ).exists()
    initial_status = (
        Employee.ApprovalStatus.APROVADO
        if (role == Employee.Role.GESTOR and no_gestor_yet)
        else Employee.ApprovalStatus.PENDENTE
    )

    emp = Employee(name=name, role=role, approval_status=initial_status)
    emp.set_pin(pin)
    emp.save()

    record_audit(
        emp,
        "EMPLOYEE_REGISTERED",
        "Employee",
        emp.id,
        {"role": emp.role, "approval_status": emp.approval_status},
    )

    payload = {
        "employee": EmployeeSerializer(emp).data,
        "message": (
            "Gestor inicial criado e aprovado."
            if initial_status == Employee.ApprovalStatus.APROVADO
            else "Cadastro enviado. Aguarde a aprovação do gestor para acessar."
        ),
    }
    if initial_status == Employee.ApprovalStatus.APROVADO:
        session, raw_token = EmployeeSession.issue_for(emp, request.META.get("HTTP_USER_AGENT", ""))
        payload["token"] = raw_token
        payload["expires_at"] = session.expires_at.isoformat()

    return Response(payload, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([AllowAny])
def auth_login(request):
    ser = EmployeeLoginSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    norm = Employee.normalize_name(ser.validated_data["name"])
    pin = ser.validated_data["pin"]
    device = ser.validated_data.get("device_info", "") or request.META.get(
        "HTTP_USER_AGENT", ""
    )

    emp = Employee.objects.filter(normalized_name=norm).first()
    if not emp or not emp.verify_pin(pin):
        return Response(
            {"detail": "Nome ou PIN incorretos."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if emp.approval_status == Employee.ApprovalStatus.PENDENTE:
        return Response(
            {
                "detail": "Seu cadastro está pendente de aprovação pelo gestor.",
                "approval_status": emp.approval_status,
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    if emp.approval_status == Employee.ApprovalStatus.BLOQUEADO:
        return Response(
            {
                "detail": "Acesso bloqueado. Procure o gestor da operação.",
                "approval_status": emp.approval_status,
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    session, raw_token = EmployeeSession.issue_for(emp, device)
    record_audit(emp, "EMPLOYEE_LOGIN", "Employee", emp.id, {"role": emp.role})
    return Response(
        {
            "token": raw_token,
            "expires_at": session.expires_at.isoformat(),
            "employee": EmployeeSerializer(emp).data,
        }
    )


@api_view(["GET"])
@permission_classes([IsApprovedEmployee])
def auth_me(request):
    return Response(
        {
            "employee": EmployeeSerializer(request.user).data,
            "expires_at": request.auth.expires_at.isoformat() if request.auth else None,
        }
    )


@api_view(["POST"])
@permission_classes([IsApprovedEmployee])
def auth_logout(request):
    if request.auth:
        request.auth.revoked_at = timezone.now()
        request.auth.save(update_fields=["revoked_at"])
    record_audit(request.user, "EMPLOYEE_LOGOUT", "Employee", request.user.id)
    return Response({"status": "logged_out"})


# -------------------- LEADS & CRM (SITE -> GESTOR) --------------------


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def leads_collection(request):
    if request.method == "POST":
        ser = LeadPublicCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        lead = ser.save()
        record_audit(
            None,
            "LEAD_CREATED",
            "Lead",
            lead.id,
            {
                "service": lead.service,
                "source_page": lead.source_page,
                "utm_source": lead.utm_source,
                "has_gclid": bool(lead.gclid),
            },
        )
        return Response(LeadPublicCreateSerializer(lead).data, status=status.HTTP_201_CREATED)

    # GET restrito ao Gestor
    if not IsGestor().has_permission(request, None):
        return Response(
            {"detail": "Acesso restrito ao perfil Gestor."},
            status=status.HTTP_403_FORBIDDEN if request.user else status.HTTP_401_UNAUTHORIZED,
        )

    qs = Lead.objects.all()
    stage = request.query_params.get("stage")
    if stage:
        qs = qs.filter(stage=stage)
    return Response(LeadGestorSerializer(qs, many=True).data)


@api_view(["GET", "PATCH"])
@permission_classes([IsGestor])
def lead_detail(request, pk: int):
    lead = get_object_or_404(Lead, pk=pk)
    if request.method == "GET":
        return Response(LeadGestorSerializer(lead).data)

    prev_stage = lead.stage
    ser = LeadGestorSerializer(lead, data=request.data, partial=True)
    ser.is_valid(raise_exception=True)
    new_stage = ser.validated_data.get("stage", prev_stage)

    if new_stage == Lead.Stage.PERDIDO and not ser.validated_data.get(
        "loss_reason", lead.loss_reason
    ).strip():
        return Response(
            {"detail": "Informe o motivo da perda ao marcar o lead como perdido."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    lead = ser.save()

    # Evento de conversao offline lead_qualified (Briefing p. 8 e p. 14)
    if new_stage == Lead.Stage.QUALIFICADO and prev_stage != Lead.Stage.QUALIFICADO:
        lead.qualified_at = timezone.now()
        lead.offline_conversion_payload = build_offline_conversion_payload(lead)
        lead.save(update_fields=["qualified_at", "offline_conversion_payload", "updated_at"])
        record_audit(
            request.user,
            "LEAD_QUALIFIED_OFFLINE_CONVERSION",
            "Lead",
            lead.id,
            lead.offline_conversion_payload,
        )
    else:
        record_audit(
            request.user,
            "LEAD_UPDATED",
            "Lead",
            lead.id,
            {"from_stage": prev_stage, "to_stage": lead.stage, "loss_reason": lead.loss_reason},
        )

    return Response(LeadGestorSerializer(lead).data)


@api_view(["GET"])
@permission_classes([IsGestor])
def leads_offline_conversions_csv(request):
    """Exportacao pronta para importacao de conversoes offline no Google Ads (gclid)."""
    qualified = Lead.objects.filter(qualified_at__isnull=False).order_by("-qualified_at")
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Google Click ID",
            "Conversion Name",
            "Conversion Time",
            "Lead ID",
            "UTM Source",
            "UTM Campaign",
            "Hashed Phone SHA256",
        ]
    )
    for item in qualified:
        payload = item.offline_conversion_payload or {}
        writer.writerow(
            [
                item.gclid,
                "lead_qualified",
                item.qualified_at.isoformat() if item.qualified_at else "",
                item.id,
                item.utm_source,
                item.utm_campaign,
                payload.get("hashed_phone_sha256", ""),
            ]
        )
    resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = 'attachment; filename="abbalog-lead-qualified-offline.csv"'
    return resp


# -------------------- FUNCIONARIOS (APROVACAO DO GESTOR) --------------------


@api_view(["GET"])
@permission_classes([IsGestor])
def employees_list(request):
    return Response(EmployeeSerializer(Employee.objects.order_by("name"), many=True).data)


@api_view(["PATCH"])
@permission_classes([IsGestor])
def employee_update(request, pk: int):
    emp = get_object_or_404(Employee, pk=pk)
    before = {
        "approval_status": emp.approval_status,
        "role": emp.role,
        "helper_photo_required": emp.helper_photo_required,
    }
    ser = EmployeeSerializer(emp, data=request.data, partial=True)
    ser.is_valid(raise_exception=True)
    emp = ser.save()

    # Se bloqueado, revoga sessoes ativas imediatamente
    if emp.approval_status == Employee.ApprovalStatus.BLOQUEADO:
        emp.sessions.filter(revoked_at__isnull=True).update(revoked_at=timezone.now())

    record_audit(
        request.user,
        "EMPLOYEE_UPDATED",
        "Employee",
        emp.id,
        {
            "before": before,
            "after": {
                "approval_status": emp.approval_status,
                "role": emp.role,
                "helper_photo_required": emp.helper_photo_required,
            },
        },
    )
    return Response(EmployeeSerializer(emp).data)


# -------------------- CADASTROS: FROTA, TARIFAS, REGIOES, CONFIGS --------------------


@api_view(["GET", "POST"])
@permission_classes([IsApprovedEmployee])
def vehicles_collection(request):
    if request.method == "GET":
        qs = Vehicle.objects.all()
        if request.user.role != Employee.Role.GESTOR:
            qs = qs.filter(active=True)
        return Response(VehicleSerializer(qs, many=True).data)

    if request.user.role != Employee.Role.GESTOR:
        return Response({"detail": "Apenas o Gestor cadastra veículos."}, status=status.HTTP_403_FORBIDDEN)

    ser = VehicleSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    vehicle = ser.save()
    record_audit(request.user, "VEHICLE_CREATED", "Vehicle", vehicle.id, {"plate": vehicle.plate, "axles": vehicle.axles})
    return Response(VehicleSerializer(vehicle).data, status=status.HTTP_201_CREATED)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsGestor])
def vehicle_detail(request, pk: int):
    vehicle = get_object_or_404(Vehicle, pk=pk)
    if request.method == "DELETE":
        plate = vehicle.plate
        vehicle.active = False
        vehicle.save(update_fields=["active", "updated_at"])
        record_audit(request.user, "VEHICLE_DEACTIVATED", "Vehicle", pk, {"plate": plate})
        return Response({"status": "deactivated"})

    ser = VehicleSerializer(vehicle, data=request.data, partial=True)
    ser.is_valid(raise_exception=True)
    vehicle = ser.save()
    record_audit(request.user, "VEHICLE_UPDATED", "Vehicle", vehicle.id, ser.validated_data)
    return Response(VehicleSerializer(vehicle).data)


@api_view(["GET", "POST"])
@permission_classes([IsGestor])
def tariffs_collection(request):
    if request.method == "GET":
        return Response(TariffRateSerializer(TariffRate.objects.all(), many=True).data)

    axles = request.data.get("axles")
    existing = TariffRate.objects.filter(axles=axles).first() if axles is not None else None
    ser = TariffRateSerializer(existing, data=request.data)
    ser.is_valid(raise_exception=True)
    tariff = ser.save()
    record_audit(
        request.user,
        "TARIFF_UPSERTED",
        "TariffRate",
        tariff.id,
        {"axles": tariff.axles, "cost_per_km": str(tariff.cost_per_km)},
    )
    return Response(
        TariffRateSerializer(tariff).data,
        status=status.HTTP_200_OK if existing else status.HTTP_201_CREATED,
    )


@api_view(["GET", "POST"])
@permission_classes([IsApprovedEmployee])
def regions_collection(request):
    if request.method == "GET":
        qs = OperationRegion.objects.all()
        if request.user.role != Employee.Role.GESTOR:
            qs = qs.filter(active=True)
        return Response(OperationRegionSerializer(qs, many=True).data)

    if request.user.role != Employee.Role.GESTOR:
        return Response({"detail": "Apenas o Gestor cadastra regiões."}, status=status.HTTP_403_FORBIDDEN)

    ser = OperationRegionSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    region = ser.save()
    record_audit(
        request.user,
        "REGION_CREATED",
        "OperationRegion",
        region.id,
        {"name": region.name, "region_factor": str(region.region_factor), "radius_km": region.radius_km},
    )
    return Response(OperationRegionSerializer(region).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "PATCH"])
@permission_classes([IsGestor])
def operational_settings_view(request):
    cfg = OperationalSettings.get_current()
    if request.method == "GET":
        return Response(OperationalSettingsSerializer(cfg).data)

    ser = OperationalSettingsSerializer(cfg, data=request.data, partial=True)
    ser.is_valid(raise_exception=True)
    cfg = ser.save()
    record_audit(request.user, "SETTINGS_UPDATED", "OperationalSettings", cfg.id, ser.validated_data)
    return Response(OperationalSettingsSerializer(cfg).data)


# -------------------- JORNADAS, VIAGENS, GPS, FOTOS E FILA OFFLINE --------------------


@api_view(["GET", "POST"])
@permission_classes([IsApprovedEmployee])
def trips_collection(request):
    if request.method == "GET":
        qs = Trip.objects.select_related("employee", "vehicle", "region").prefetch_related("gps_points", "photos", "alerts")
        if request.user.role != Employee.Role.GESTOR:
            qs = qs.filter(employee=request.user)
        return Response(TripSerializer(qs[:100], many=True).data)

    # POST iniciar jornada/viagem (idempotente por client_sync_id para fila offline)
    client_sync_id = (request.data.get("client_sync_id") or "").strip() or None
    if client_sync_id:
        existing = Trip.objects.filter(client_sync_id=client_sync_id).first()
        if existing:
            return Response(TripSerializer(existing).data, status=status.HTTP_200_OK)

    vehicle_id = request.data.get("vehicle")
    vehicle = get_object_or_404(Vehicle, pk=vehicle_id) if vehicle_id else None
    if request.user.role == Employee.Role.MOTORISTA and not vehicle:
        return Response(
            {"detail": "Motorista deve selecionar o caminhão por placa antes de iniciar."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    region_id = request.data.get("region")
    region = get_object_or_404(OperationRegion, pk=region_id) if region_id else None

    gps_consent = bool(request.data.get("gps_consent_confirmed", False))
    if gps_consent and request.user.lgpd_gps_consent_at is None:
        request.user.lgpd_gps_consent_at = timezone.now()
        request.user.save(update_fields=["lgpd_gps_consent_at"])

    started_at_raw = request.data.get("started_at")
    started_at = parse_datetime(started_at_raw) if started_at_raw else None
    if started_at is None:
        started_at = timezone.now()
    elif timezone.is_naive(started_at):
        started_at = timezone.make_aware(started_at)

    start_lat = request.data.get("start_lat")
    start_lng = request.data.get("start_lng")
    tariff = TariffRate.objects.filter(axles=vehicle.axles).first() if vehicle else None

    trip = Trip.objects.create(
        client_sync_id=client_sync_id,
        employee=request.user,
        role_snapshot=request.user.role,
        vehicle=vehicle,
        region=region,
        customer_name=(request.data.get("customer_name") or "").strip(),
        destination_label=(request.data.get("destination_label") or "").strip(),
        service_description=(request.data.get("service_description") or "").strip(),
        gps_consent_confirmed=gps_consent,
        started_at=started_at,
        start_lat=float(start_lat) if start_lat is not None else None,
        start_lng=float(start_lng) if start_lng is not None else None,
        applied_cost_per_km=tariff.cost_per_km if tariff else None,
        applied_region_factor=region.region_factor if region else Decimal("1.000"),
    )

    # Selfie de inicio se enviada no mesmo payload
    selfie_data = request.data.get("selfie_data_url")
    if selfie_data:
        TripPhoto.objects.create(
            trip=trip,
            kind=TripPhoto.Kind.SELFIE_INICIO,
            image_data_url=selfie_data,
            captured_at=started_at,
        )

    # Ponto GPS inicial ou alerta de sem GPS (sem bloquear o funcionario!)
    if trip.start_lat is not None and trip.start_lng is not None:
        pt = TripGpsPoint.objects.create(
            trip=trip,
            recorded_at=started_at,
            lat=trip.start_lat,
            lng=trip.start_lng,
            accuracy_m=request.data.get("accuracy_m"),
            is_mock_suspected=bool(request.data.get("is_mock_suspected", False)),
            source=request.data.get("source", "PWA_GPS"),
        )
        evaluate_gps_point_alerts(trip, pt)
    elif request.user.role == Employee.Role.MOTORISTA:
        Alert.objects.create(
            alert_type=Alert.AlertType.GPS_SEM_SINAL,
            severity=Alert.Severity.AVISO,
            trip=trip,
            employee=request.user,
            message="Jornada iniciada sem coordenadas GPS (funcionário não foi bloqueado).",
            details={"phase": "start"},
        )

    record_audit(
        request.user,
        "TRIP_STARTED",
        "Trip",
        trip.id,
        {"vehicle": vehicle.plate if vehicle else None, "role": request.user.role},
    )
    return Response(TripSerializer(trip).data, status=status.HTTP_201_CREATED)


def _get_accessible_trip(request, pk: int) -> Trip:
    trip = get_object_or_404(Trip, pk=pk)
    if request.user.role != Employee.Role.GESTOR and trip.employee_id != request.user.id:
        from rest_framework.exceptions import PermissionDenied

        raise PermissionDenied("Você só pode acessar suas próprias jornadas.")
    return trip


@api_view(["POST"])
@permission_classes([IsApprovedEmployee])
def trip_add_gps(request, pk: int):
    trip = _get_accessible_trip(request, pk)
    client_sync_id = (request.data.get("client_sync_id") or "").strip() or None
    if client_sync_id:
        existing = TripGpsPoint.objects.filter(client_sync_id=client_sync_id).first()
        if existing:
            return Response(TripGpsPointSerializer(existing).data, status=status.HTTP_200_OK)

    ser = TripGpsPointSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    point = ser.save(trip=trip)
    alerts = evaluate_gps_point_alerts(trip, point)
    recalculate_trip_metrics(trip)
    return Response(
        {
            "point": TripGpsPointSerializer(point).data,
            "alerts_created": AlertSerializer(alerts, many=True).data,
            "distance_km": str(trip.distance_km),
            "calculated_cost": str(trip.calculated_cost) if trip.calculated_cost is not None else None,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([IsApprovedEmployee])
def trip_add_photo(request, pk: int):
    trip = _get_accessible_trip(request, pk)
    client_sync_id = (request.data.get("client_sync_id") or "").strip() or None
    if client_sync_id:
        existing = TripPhoto.objects.filter(client_sync_id=client_sync_id).first()
        if existing:
            return Response(TripPhotoSerializer(existing).data, status=status.HTTP_200_OK)

    ser = TripPhotoSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    photo = ser.save(trip=trip)
    return Response(TripPhotoSerializer(photo).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsApprovedEmployee])
def trip_stop(request, pk: int):
    trip = _get_accessible_trip(request, pk)
    ended_at_raw = request.data.get("ended_at")
    ended_at = parse_datetime(ended_at_raw) if ended_at_raw else None
    if ended_at is None:
        ended_at = timezone.now()
    elif timezone.is_naive(ended_at):
        ended_at = timezone.make_aware(ended_at)

    end_lat = request.data.get("end_lat")
    end_lng = request.data.get("end_lng")
    if end_lat is not None and end_lng is not None:
        trip.end_lat = float(end_lat)
        trip.end_lng = float(end_lng)
        pt = TripGpsPoint.objects.create(
            trip=trip,
            recorded_at=ended_at,
            lat=trip.end_lat,
            lng=trip.end_lng,
            accuracy_m=request.data.get("accuracy_m"),
            is_mock_suspected=bool(request.data.get("is_mock_suspected", False)),
            source=request.data.get("source", "PWA_GPS"),
        )
        evaluate_gps_point_alerts(trip, pt)

    selfie_data = request.data.get("selfie_data_url")
    if selfie_data:
        TripPhoto.objects.create(
            trip=trip,
            kind=TripPhoto.Kind.SELFIE_FIM,
            image_data_url=selfie_data,
            captured_at=ended_at,
        )

    occ = (request.data.get("occurrences") or "").strip()
    if occ:
        trip.occurrences = f"{trip.occurrences}\n{occ}".strip()

    trip.ended_at = ended_at
    trip.status = Trip.Status.CONCLUIDA
    trip.save()

    manual_dist_raw = request.data.get("manual_distance_km")
    manual_dist = Decimal(str(manual_dist_raw)) if manual_dist_raw not in (None, "") else None
    trip = recalculate_trip_metrics(trip, manual_distance_km=manual_dist)

    record_audit(
        request.user,
        "TRIP_STOPPED",
        "Trip",
        trip.id,
        {
            "distance_km": str(trip.distance_km),
            "calculated_cost": str(trip.calculated_cost) if trip.calculated_cost is not None else None,
        },
    )
    return Response(TripSerializer(trip).data)


# -------------------- ALERTAS, AUDITORIA E RELATORIOS (GESTOR) --------------------


@api_view(["GET"])
@permission_classes([IsGestor])
def alerts_list(request):
    qs = Alert.objects.select_related("employee", "acknowledged_by", "trip")
    if request.query_params.get("unacknowledged") == "1":
        qs = qs.filter(acknowledged_at__isnull=True)
    return Response(AlertSerializer(qs[:100], many=True).data)


@api_view(["POST"])
@permission_classes([IsGestor])
def alert_acknowledge(request, pk: int):
    alert = get_object_or_404(Alert, pk=pk)
    alert.acknowledged_by = request.user
    alert.acknowledged_at = timezone.now()
    alert.save(update_fields=["acknowledged_by", "acknowledged_at"])
    record_audit(request.user, "ALERT_ACKNOWLEDGED", "Alert", alert.id, {"type": alert.alert_type})
    return Response(AlertSerializer(alert).data)


@api_view(["GET"])
@permission_classes([IsGestor])
def audit_list(request):
    return Response(AuditLogSerializer(AuditLog.objects.select_related("actor")[:150], many=True).data)


def _filter_trips_for_report(request):
    qs = Trip.objects.select_related("employee", "vehicle", "region").order_by("-started_at")
    vehicle_plate = request.query_params.get("plate")
    customer = request.query_params.get("customer")
    destination = request.query_params.get("destination")
    if vehicle_plate:
        qs = qs.filter(vehicle__plate__iexact=vehicle_plate.strip())
    if customer:
        qs = qs.filter(customer_name__icontains=customer.strip())
    if destination:
        qs = qs.filter(destination_label__icontains=destination.strip())
    return qs


@api_view(["GET"])
@permission_classes([IsGestor])
def reports_costs(request):
    qs = _filter_trips_for_report(request)
    fmt = (request.query_params.get("export") or "json").lower()

    if fmt == "csv":
        csv_body = generate_cost_report_csv(qs)
        resp = HttpResponse(csv_body, content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = 'attachment; filename="abbalog-relatorio-custos.csv"'
        return resp

    if fmt == "pdf":
        pdf_bytes = generate_cost_report_pdf(list(qs))
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = 'attachment; filename="abbalog-relatorio-custos.pdf"'
        return resp

    agg = qs.aggregate(
        total_distance_km=Sum("distance_km"),
        total_cost=Sum("calculated_cost"),
    )
    total_dist = (agg["total_distance_km"] or Decimal("0.00")).quantize(Decimal("0.01"))
    total_cost = (agg["total_cost"] or Decimal("0.00")).quantize(Decimal("0.01"))
    return Response(
        {
            "formula": "distância × custo/km do eixo × fator da região",
            "trips_count": qs.count(),
            "total_distance_km": f"{total_dist:.2f}",
            "total_cost": f"{total_cost:.2f}",
            "trips": TripSerializer(qs[:100], many=True).data,
        }
    )
