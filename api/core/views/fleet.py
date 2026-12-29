from __future__ import annotations

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from core.models import Employee, OperationalSettings, OperationRegion, TariffRate, Vehicle
from core.permissions import IsApprovedEmployee, IsGestor
from core.serializers import (
    OperationalSettingsSerializer,
    OperationRegionSerializer,
    TariffRateSerializer,
    VehicleSerializer,
)
from core.services import record_audit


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
    with transaction.atomic():
        vehicle = ser.save()
        record_audit(
            request.user,
            "VEHICLE_CREATED",
            "Vehicle",
            vehicle.id,
            {"plate": vehicle.plate, "axles": vehicle.axles},
        )
    return Response(VehicleSerializer(vehicle).data, status=status.HTTP_201_CREATED)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsGestor])
def vehicle_detail(request, pk: int):
    with transaction.atomic():
        vehicle = get_object_or_404(Vehicle.objects.select_for_update(), pk=pk)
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
    with transaction.atomic():
        existing = (
            TariffRate.objects.select_for_update().filter(axles=axles).first()
            if axles is not None
            else None
        )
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
    with transaction.atomic():
        region = ser.save()
        record_audit(
            request.user,
            "REGION_CREATED",
            "OperationRegion",
            region.id,
            {
                "name": region.name,
                "region_factor": str(region.region_factor),
                "radius_km": region.radius_km,
            },
        )
    return Response(OperationRegionSerializer(region).data, status=status.HTTP_201_CREATED)


@api_view(["PATCH"])
@permission_classes([IsGestor])
def region_detail(request, pk: int):
    with transaction.atomic():
        region = get_object_or_404(OperationRegion.objects.select_for_update(), pk=pk)
        before_factor = str(region.region_factor)
        ser = OperationRegionSerializer(region, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        region = ser.save()
        record_audit(
            request.user,
            "REGION_UPDATED",
            "OperationRegion",
            region.id,
            {
                "name": region.name,
                "before_factor": before_factor,
                "after_factor": str(region.region_factor),
                "active": region.active,
            },
        )
    return Response(OperationRegionSerializer(region).data)


@api_view(["GET", "PATCH"])
@permission_classes([IsGestor])
def operational_settings_view(request):
    cfg = OperationalSettings.get_current()
    if request.method == "GET":
        return Response(OperationalSettingsSerializer(cfg).data)

    with transaction.atomic():
        cfg = OperationalSettings.objects.select_for_update().get(pk=cfg.pk)
        ser = OperationalSettingsSerializer(cfg, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        cfg = ser.save()
        record_audit(
            request.user,
            "SETTINGS_UPDATED",
            "OperationalSettings",
            cfg.id,
            ser.validated_data,
        )
    return Response(OperationalSettingsSerializer(cfg).data)
