from __future__ import annotations

from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from core.models import (
    Alert,
    Employee,
    OperationRegion,
    Trip,
    TripGpsPoint,
    TripPhoto,
    Vehicle,
)
from core.permissions import IsApprovedEmployee, IsGestor
from core.serializers import (
    AlertSerializer,
    TripDistanceAdjustSerializer,
    TripGpsPointSerializer,
    TripPhotoSerializer,
    TripPhotoUploadSerializer,
    TripSerializer,
    TripStartSerializer,
    TripStopSerializer,
)
from core.services import (
    evaluate_gps_point_alerts,
    read_trip_photo_bytes,
    recalculate_trip_metrics,
    record_audit,
    save_trip_photo,
    snapshot_trip_financials,
)


def _get_accessible_trip(request, pk: int, *, lock: bool = False) -> Trip:
    qs = Trip.objects.select_for_update() if lock else Trip.objects.all()
    trip = get_object_or_404(qs, pk=pk)
    if request.user.role != Employee.Role.GESTOR and trip.employee_id != request.user.id:
        raise PermissionDenied("Você só pode acessar suas próprias jornadas.")
    return trip


def _normalize_dt(dt):
    if dt is None:
        return timezone.now()
    if timezone.is_naive(dt):
        return timezone.make_aware(dt)
    return dt


@api_view(["GET", "POST"])
@permission_classes([IsApprovedEmployee])
def trips_collection(request):
    if request.method == "GET":
        qs = (
            Trip.objects.select_related("employee", "vehicle", "region", "distance_adjusted_by")
            .prefetch_related("gps_points", "photos", "alerts")
        )
        if request.user.role != Employee.Role.GESTOR:
            qs = qs.filter(employee=request.user)

        try:
            limit = max(1, min(200, int(request.query_params.get("limit", 100))))
        except ValueError:
            limit = 100
        try:
            offset = max(0, int(request.query_params.get("offset", 0)))
        except ValueError:
            offset = 0

        total = qs.count()
        resp = Response(TripSerializer(qs[offset : offset + limit], many=True, context={"request": request}).data)
        resp["X-Total-Count"] = str(total)
        return resp

    ser = TripStartSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    data = ser.validated_data

    client_sync_id = (data.get("client_sync_id") or "").strip() or None

    with transaction.atomic():
        # Bloqueia linha do funcionario para impedir inicio simultaneo duplicado
        locked_employee = Employee.objects.select_for_update().get(pk=request.user.pk)

        if client_sync_id:
            existing = Trip.objects.filter(client_sync_id=client_sync_id).first()
            if existing:
                if existing.employee_id != locked_employee.id and locked_employee.role != Employee.Role.GESTOR:
                    raise PermissionDenied("Identificador de sincronização pertence a outro funcionário.")
                return Response(TripSerializer(existing, context={"request": request}).data, status=status.HTTP_200_OK)

        # Impede duas viagens ativas concorrentes para o mesmo funcionario
        if Trip.objects.filter(employee=locked_employee, status=Trip.Status.EM_ANDAMENTO).exists():
            return Response(
                {"detail": "Você já possui uma jornada em andamento. Encerre-a antes de iniciar outra."},
                status=status.HTTP_409_CONFLICT,
            )

        vehicle_id = data.get("vehicle")
        vehicle = None
        if vehicle_id is not None:
            vehicle = get_object_or_404(Vehicle, pk=vehicle_id)
            if not vehicle.active:
                return Response(
                    {"detail": "O veículo selecionado está inativo e não pode iniciar viagem."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        if locked_employee.role == Employee.Role.MOTORISTA and not vehicle:
            return Response(
                {"detail": "Motorista deve selecionar o caminhão por placa antes de iniciar."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        region_id = data.get("region")
        region = None
        if region_id is not None:
            region = get_object_or_404(OperationRegion, pk=region_id)
            if not region.active:
                return Response(
                    {"detail": "A região operacional selecionada está inativa."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        gps_consent = bool(data.get("gps_consent_confirmed", False))
        if gps_consent and locked_employee.lgpd_gps_consent_at is None:
            locked_employee.lgpd_gps_consent_at = timezone.now()
            locked_employee.save(update_fields=["lgpd_gps_consent_at"])

        started_at = _normalize_dt(data.get("started_at"))

        trip = Trip(
            client_sync_id=client_sync_id,
            employee=locked_employee,
            role_snapshot=locked_employee.role,
            vehicle=vehicle,
            region=region,
            customer_name=(data.get("customer_name") or "").strip(),
            destination_label=(data.get("destination_label") or "").strip(),
            service_description=(data.get("service_description") or "").strip(),
            gps_consent_confirmed=gps_consent,
            started_at=started_at,
            start_lat=data.get("start_lat"),
            start_lng=data.get("start_lng"),
        )
        # Congela tarifa e fator regional historicos na viagem
        snapshot_trip_financials(trip)
        trip.save()

        selfie_data = data.get("selfie_data_url")
        if selfie_data:
            save_trip_photo(
                trip=trip,
                kind=TripPhoto.Kind.SELFIE_INICIO,
                image_data_url=selfie_data,
                client_sync_id=f"{client_sync_id}:start-photo" if client_sync_id else None,
                captured_at=started_at,
            )

        if trip.start_lat is not None and trip.start_lng is not None:
            pt = TripGpsPoint.objects.create(
                trip=trip,
                client_sync_id=f"{client_sync_id}:start-gps" if client_sync_id else None,
                recorded_at=started_at,
                lat=trip.start_lat,
                lng=trip.start_lng,
                accuracy_m=data.get("accuracy_m"),
                is_mock_suspected=bool(data.get("is_mock_suspected", False)),
                source=data.get("source") or "PWA_GPS",
            )
            evaluate_gps_point_alerts(trip, pt)
        elif locked_employee.role == Employee.Role.MOTORISTA:
            Alert.objects.create(
                alert_type=Alert.AlertType.GPS_SEM_SINAL,
                severity=Alert.Severity.AVISO,
                trip=trip,
                employee=locked_employee,
                message="Jornada iniciada sem coordenadas GPS (funcionário não foi bloqueado).",
                details={"phase": "start"},
            )

        record_audit(
            locked_employee,
            "TRIP_STARTED",
            "Trip",
            trip.id,
            {
                "vehicle": vehicle.plate if vehicle else None,
                "role": locked_employee.role,
                "applied_cost_per_km": str(trip.applied_cost_per_km)
                if trip.applied_cost_per_km is not None
                else None,
                "applied_region_factor": str(trip.applied_region_factor),
            },
        )

    return Response(TripSerializer(trip, context={"request": request}).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsApprovedEmployee])
def trip_add_gps(request, pk: int):
    client_sync_id = (request.data.get("client_sync_id") or "").strip() or None

    with transaction.atomic():
        trip = _get_accessible_trip(request, pk, lock=True)

        if client_sync_id:
            existing = TripGpsPoint.objects.filter(client_sync_id=client_sync_id).first()
            if existing:
                if existing.trip_id != trip.id:
                    return Response(
                        {"detail": "Chave client_sync_id já utilizada em outra viagem."},
                        status=status.HTTP_409_CONFLICT,
                    )
                return Response(
                    {
                        "point": TripGpsPointSerializer(existing).data,
                        "alerts_created": [],
                        "distance_km": str(trip.distance_km),
                        "calculated_cost": str(trip.calculated_cost)
                        if trip.calculated_cost is not None
                        else None,
                        "idempotent_replay": True,
                    },
                    status=status.HTTP_200_OK,
                )

        if trip.status == Trip.Status.CONCLUIDA:
            return Response(
                {"detail": "Não é possível registrar novos pontos GPS em viagem já encerrada."},
                status=status.HTTP_409_CONFLICT,
            )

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
    client_sync_id = (request.data.get("client_sync_id") or "").strip() or None

    with transaction.atomic():
        trip = _get_accessible_trip(request, pk, lock=True)

        if client_sync_id:
            existing = TripPhoto.objects.filter(client_sync_id=client_sync_id).first()
            if existing:
                if existing.trip_id != trip.id:
                    return Response(
                        {"detail": "Chave client_sync_id já utilizada em outra viagem."},
                        status=status.HTTP_409_CONFLICT,
                    )
                return Response(TripPhotoSerializer(existing).data, status=status.HTTP_200_OK)

        if trip.status == Trip.Status.CONCLUIDA:
            return Response(
                {"detail": "Não é possível anexar novas fotografias em viagem já encerrada."},
                status=status.HTTP_409_CONFLICT,
            )

        ser = TripPhotoUploadSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        photo = save_trip_photo(
            trip=trip,
            kind=ser.validated_data["kind"],
            image_data_url=ser.validated_data["image_data_url"],
            client_sync_id=client_sync_id,
            caption=ser.validated_data.get("caption", ""),
            captured_at=_normalize_dt(ser.validated_data.get("captured_at")),
        )
    return Response(TripPhotoSerializer(photo).data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([IsApprovedEmployee])
def trip_photo_content(request, pk: int, photo_id: int):
    """Entrega autenticada e isolada por dono/gestor de fotografias do storage privado."""
    trip = _get_accessible_trip(request, pk, lock=False)
    photo = get_object_or_404(TripPhoto, pk=photo_id, trip=trip)
    loaded = read_trip_photo_bytes(photo)
    if loaded is None:
        return Response(
            {"detail": "Arquivo de fotografia indisponível no storage privado."},
            status=status.HTTP_404_NOT_FOUND,
        )
    raw_bytes, content_type = loaded
    resp = HttpResponse(raw_bytes, content_type=content_type)
    resp["Cache-Control"] = "private, max-age=300"
    resp["X-Content-Type-Options"] = "nosniff"
    return resp


@api_view(["POST"])
@permission_classes([IsApprovedEmployee])
def trip_stop(request, pk: int):
    """
    Encerramento idempotente e transacional de viagem:
    - Bloqueia a viagem via select_for_update() dentro de transaction.atomic().
    - Se ja estiver CONCLUIDA com o mesmo client_sync_id -> retorna 200 sem duplicar nada.
    - Se ja estiver CONCLUIDA sem matching client_sync_id -> retorna 409 Conflict.
    - Valida coordenadas, coerencia temporal (ended_at >= started_at) e fotos antes de confirmar.
    """
    ser = TripStopSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    data = ser.validated_data

    stop_sync_id = (data.get("client_sync_id") or "").strip() or None

    with transaction.atomic():
        trip = _get_accessible_trip(request, pk, lock=True)

        if trip.status == Trip.Status.CONCLUIDA:
            if stop_sync_id and trip.stop_sync_id == stop_sync_id:
                return Response(TripSerializer(trip, context={"request": request}).data, status=status.HTTP_200_OK)
            return Response(
                {"detail": "Esta viagem já foi encerrada anteriormente."},
                status=status.HTTP_409_CONFLICT,
            )

        if stop_sync_id and Trip.objects.filter(stop_sync_id=stop_sync_id).exclude(pk=trip.pk).exists():
            return Response(
                {"detail": "Chave de idempotência de encerramento já usada em outra viagem."},
                status=status.HTTP_409_CONFLICT,
            )

        ended_at = _normalize_dt(data.get("ended_at"))
        if ended_at < trip.started_at:
            return Response(
                {"detail": "A data/hora de encerramento não pode ser anterior ao início da viagem."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        end_lat = data.get("end_lat")
        end_lng = data.get("end_lng")
        if end_lat is not None and end_lng is not None:
            trip.end_lat = end_lat
            trip.end_lng = end_lng
            pt = TripGpsPoint.objects.create(
                trip=trip,
                client_sync_id=f"{stop_sync_id}:stop-gps" if stop_sync_id else None,
                recorded_at=ended_at,
                lat=end_lat,
                lng=end_lng,
                accuracy_m=data.get("accuracy_m"),
                is_mock_suspected=bool(data.get("is_mock_suspected", False)),
                source=data.get("source") or "PWA_GPS",
            )
            evaluate_gps_point_alerts(trip, pt)

        selfie_data = data.get("selfie_data_url")
        if selfie_data:
            save_trip_photo(
                trip=trip,
                kind=TripPhoto.Kind.SELFIE_FIM,
                image_data_url=selfie_data,
                client_sync_id=f"{stop_sync_id}:stop-photo" if stop_sync_id else None,
                captured_at=ended_at,
            )

        occ = (data.get("occurrences") or "").strip()
        if occ:
            trip.occurrences = f"{trip.occurrences}\n{occ}".strip()

        trip.stop_sync_id = stop_sync_id
        trip.ended_at = ended_at
        trip.status = Trip.Status.CONCLUIDA
        trip.save()

        manual_dist = data.get("manual_distance_km")
        trip = recalculate_trip_metrics(
            trip,
            manual_distance_km=manual_dist,
            distance_source=(
                Trip.DistanceSource.MANUAL_ENCERRAMENTO
                if manual_dist is not None
                else None
            ),
        )

        record_audit(
            request.user,
            "TRIP_STOPPED",
            "Trip",
            trip.id,
            {
                "stop_sync_id": stop_sync_id,
                "gps_distance_km": str(trip.gps_distance_km),
                "distance_km": str(trip.distance_km),
                "distance_source": trip.distance_source,
                "applied_cost_per_km": str(trip.applied_cost_per_km)
                if trip.applied_cost_per_km is not None
                else None,
                "applied_region_factor": str(trip.applied_region_factor),
                "calculated_cost": str(trip.calculated_cost)
                if trip.calculated_cost is not None
                else None,
            },
        )

    return Response(TripSerializer(trip, context={"request": request}).data, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsGestor])
def trip_adjust_distance(request, pk: int):
    """
    Ajuste manual explicito de distancia (para cima ou para baixo) exclusivo do Gestor,
    com justificativa obrigatoria, usuario responsavel e trilha de auditoria.
    Preserva os parametros financeiros historicos congelados na viagem.
    """
    ser = TripDistanceAdjustSerializer(data=request.data)
    ser.is_valid(raise_exception=True)

    with transaction.atomic():
        trip = get_object_or_404(Trip.objects.select_for_update(), pk=pk)
        before_dist = str(trip.distance_km)
        before_cost = str(trip.calculated_cost) if trip.calculated_cost is not None else None

        trip.distance_adjustment_reason = ser.validated_data["reason"]
        trip.distance_adjusted_by = request.user
        trip.distance_adjusted_at = timezone.now()
        trip.save(
            update_fields=[
                "distance_adjustment_reason",
                "distance_adjusted_by",
                "distance_adjusted_at",
                "updated_at",
            ]
        )

        trip = recalculate_trip_metrics(
            trip,
            manual_distance_km=ser.validated_data["distance_km"],
            distance_source=Trip.DistanceSource.AJUSTE_GESTOR,
        )

        record_audit(
            request.user,
            "TRIP_DISTANCE_ADJUSTED",
            "Trip",
            trip.id,
            {
                "before_distance_km": before_dist,
                "after_distance_km": str(trip.distance_km),
                "before_cost": before_cost,
                "after_cost": str(trip.calculated_cost) if trip.calculated_cost is not None else None,
                "reason": trip.distance_adjustment_reason,
                "applied_cost_per_km": str(trip.applied_cost_per_km)
                if trip.applied_cost_per_km is not None
                else None,
                "applied_region_factor": str(trip.applied_region_factor),
            },
        )

    return Response(TripSerializer(trip, context={"request": request}).data, status=status.HTTP_200_OK)
