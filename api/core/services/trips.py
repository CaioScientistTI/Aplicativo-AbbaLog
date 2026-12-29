from __future__ import annotations

import math
from decimal import Decimal, ROUND_HALF_UP
from typing import Iterable

from django.utils import timezone

from core.models import (
    Alert,
    OperationalSettings,
    TariffRate,
    Trip,
    TripGpsPoint,
)

# Precisao maxima (metros) aceita para compor distancia GPS sem inflar por ruido
MAX_ACCURACY_FOR_DISTANCE_M = 150.0
# Micro-ruido parado (< 20 m entre pontos consecutivos) ignorado na soma
MIN_SEGMENT_KM = 0.02


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Distancia em quilometros entre duas coordenadas WGS84."""
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    )
    a = min(1.0, max(0.0, a))
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def calculate_trip_cost(
    distance_km: Decimal,
    cost_per_km: Decimal | None,
    region_factor: Decimal,
) -> Decimal | None:
    """
    Formula oficial: custo = distancia x custo/km do eixo x fator da regiao.
    """
    if cost_per_km is None:
        return None
    raw = Decimal(distance_km) * Decimal(cost_per_km) * Decimal(region_factor)
    return raw.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def compute_filtered_gps_distance_km(
    points: Iterable[TripGpsPoint],
    max_jump_kmh: int | None = None,
) -> Decimal:
    """
    Calcula distancia Haversine filtrando ruido de GPS:
    - ignora pontos com suspeita de mock (is_mock_suspected=True)
    - ignora pontos com precisao invalida (<= 0 m) ou muito ruidosa (> 150 m)
    - ignora micro-oscilacao (< 20 m) e pontos com mesmo timestamp/coordenada duplicada
    - ignora saltos fisicamente impossiveis (velocidade implicita > max_jump_kmh)
    """
    limit_kmh = max_jump_kmh if max_jump_kmh is not None else OperationalSettings.get_current().max_jump_kmh
    valid_points: list[TripGpsPoint] = []
    for pt in points:
        if pt.is_mock_suspected:
            continue
        if pt.accuracy_m is not None and (pt.accuracy_m <= 0 or pt.accuracy_m > MAX_ACCURACY_FOR_DISTANCE_M):
            continue
        valid_points.append(pt)

    if len(valid_points) < 2:
        return Decimal("0.00")

    dist_float = 0.0
    prev = valid_points[0]
    for curr in valid_points[1:]:
        delta_seconds = (curr.recorded_at - prev.recorded_at).total_seconds()
        seg_km = haversine_km(prev.lat, prev.lng, curr.lat, curr.lng)

        # Ignora duplicata exata ou micro-deriva parado (< 20m)
        if seg_km < MIN_SEGMENT_KM:
            continue

        # Ignora salto impossivel (ex.: teleporte por erro de torre celular ou spoofing)
        if delta_seconds >= 5:
            implied_kmh = seg_km / (delta_seconds / 3600.0)
            if implied_kmh > limit_kmh and seg_km > 1.0:
                continue
        elif seg_km > 1.0:
            # Mais de 1 km em menos de 5 segundos (~720 km/h) -> ruido/salto
            continue

        dist_float += seg_km
        prev = curr

    return Decimal(str(dist_float)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def snapshot_trip_financials(trip: Trip) -> None:
    """
    Congela os parametros financeiros efetivos (tarifa/km, fator regional, eixos e regiao)
    no inicio da viagem para preservar o historico imutavel.
    """
    cost_per_km = None
    axles = None
    if trip.vehicle:
        axles = trip.vehicle.axles
        tariff = TariffRate.objects.filter(axles=trip.vehicle.axles).first()
        if tariff:
            cost_per_km = tariff.cost_per_km

    region_factor = trip.region.region_factor if trip.region else Decimal("1.000")
    region_name = trip.region.name if trip.region else ""

    trip.applied_vehicle_axles = axles
    trip.applied_region_name = region_name
    trip.applied_cost_per_km = cost_per_km
    trip.applied_region_factor = region_factor
    trip.rates_locked_at = timezone.now()


def recalculate_trip_metrics(
    trip: Trip,
    *,
    manual_distance_km: Decimal | None = None,
    distance_source: str | None = None,
    allow_rate_refresh: bool = False,
) -> Trip:
    """
    Recalcula distancia e custo preservando parametros financeiros historicos congelados.
    - Aceita distancia manual tanto maior quanto menor (correcoes legitimas de hodometro).
    - Nao sobrescreve tarifa/fator historico salvo na viagem, salvo allow_rate_refresh=True.
    """
    cfg = OperationalSettings.get_current()
    points = list(trip.gps_points.order_by("recorded_at", "id"))
    gps_km = compute_filtered_gps_distance_km(points, max_jump_kmh=cfg.max_jump_kmh)

    trip.gps_distance_km = gps_km

    if manual_distance_km is not None:
        quantized_manual = Decimal(manual_distance_km).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        trip.manual_distance_km = quantized_manual
        trip.distance_km = quantized_manual
        trip.distance_source = distance_source or Trip.DistanceSource.MANUAL_ENCERRAMENTO
    elif trip.manual_distance_km is not None and trip.distance_source in (
        Trip.DistanceSource.MANUAL_ENCERRAMENTO,
        Trip.DistanceSource.AJUSTE_GESTOR,
    ):
        trip.distance_km = trip.manual_distance_km
    else:
        trip.distance_km = gps_km
        trip.distance_source = Trip.DistanceSource.GPS_FILTRADO

    # Preserva snapshot historico: so consulta tabelas vivas se nunca foi congelado ou se autorizado
    if allow_rate_refresh or trip.rates_locked_at is None:
        cost_per_km = trip.applied_cost_per_km
        if (allow_rate_refresh or cost_per_km is None) and trip.vehicle:
            tariff = TariffRate.objects.filter(axles=trip.vehicle.axles).first()
            if tariff:
                cost_per_km = tariff.cost_per_km
        region_factor = (
            trip.region.region_factor
            if (trip.region and (allow_rate_refresh or trip.rates_locked_at is None))
            else trip.applied_region_factor
        ) or Decimal("1.000")
        trip.applied_cost_per_km = cost_per_km
        trip.applied_region_factor = region_factor
        if trip.rates_locked_at is None:
            trip.rates_locked_at = timezone.now()

    trip.calculated_cost = calculate_trip_cost(
        trip.distance_km,
        trip.applied_cost_per_km,
        trip.applied_region_factor,
    )
    trip.save(
        update_fields=[
            "gps_distance_km",
            "manual_distance_km",
            "distance_km",
            "distance_source",
            "applied_cost_per_km",
            "applied_region_factor",
            "rates_locked_at",
            "calculated_cost",
            "updated_at",
        ]
    )
    return trip


def evaluate_gps_point_alerts(trip: Trip, point: TripGpsPoint) -> list[Alert]:
    """
    Avalia regras de alerta sem nunca bloquear o funcionario:
    - SUSPEITA_LOCALIZACAO_FALSA (sinalizacao, nunca prova automatica)
    - FORA_DA_REGIAO (cerca virtual configuravel)
    - SALTO_IMPOSSIVEL (velocidade acima do limite configuravel)
    - PARADO_DEMAIS (tempo parado acima do limite configuravel)
    - GPS_SEM_SINAL (gap entre pontos acima do limite configuravel)
    """
    cfg = OperationalSettings.get_current()
    created: list[Alert] = []

    if point.is_mock_suspected or (
        point.accuracy_m is not None and point.accuracy_m <= 0
    ):
        created.append(
            Alert.objects.create(
                alert_type=Alert.AlertType.SUSPEITA_LOCALIZACAO_FALSA,
                severity=Alert.Severity.CRITICO,
                trip=trip,
                employee=trip.employee,
                message="Suspeita de localização simulada/inconsistente (requer verificação humana).",
                details={
                    "lat": point.lat,
                    "lng": point.lng,
                    "accuracy_m": point.accuracy_m,
                    "note": "Sinalizado apenas como suspeita, nunca como prova automática.",
                },
            )
        )

    if (
        trip.region
        and trip.region.center_lat is not None
        and trip.region.center_lng is not None
        and trip.region.radius_km is not None
    ):
        dist_center = haversine_km(
            trip.region.center_lat, trip.region.center_lng, point.lat, point.lng
        )
        if dist_center > trip.region.radius_km:
            created.append(
                Alert.objects.create(
                    alert_type=Alert.AlertType.FORA_DA_REGIAO,
                    severity=Alert.Severity.AVISO,
                    trip=trip,
                    employee=trip.employee,
                    message=f"Fora da cerca da região {trip.region.name} ({dist_center:.1f} km do centro; limite {trip.region.radius_km:.1f} km).",
                    details={
                        "region": trip.region.name,
                        "distance_from_center_km": round(dist_center, 2),
                        "radius_km": trip.region.radius_km,
                    },
                )
            )

    prev = (
        trip.gps_points.filter(recorded_at__lt=point.recorded_at)
        .exclude(pk=point.pk)
        .order_by("-recorded_at")
        .first()
    )
    if prev:
        delta_seconds = (point.recorded_at - prev.recorded_at).total_seconds()
        delta_minutes = delta_seconds / 60.0
        dist_km = haversine_km(prev.lat, prev.lng, point.lat, point.lng)

        if delta_minutes > cfg.gps_signal_timeout_minutes:
            created.append(
                Alert.objects.create(
                    alert_type=Alert.AlertType.GPS_SEM_SINAL,
                    severity=Alert.Severity.AVISO,
                    trip=trip,
                    employee=trip.employee,
                    message=f"Intervalo de {int(delta_minutes)} min sem atualização de GPS (limite {cfg.gps_signal_timeout_minutes} min).",
                    details={
                        "gap_minutes": round(delta_minutes, 1),
                        "limit_minutes": cfg.gps_signal_timeout_minutes,
                    },
                )
            )

        if delta_seconds >= 5:
            implied_kmh = dist_km / (delta_seconds / 3600.0)
            if implied_kmh > cfg.max_jump_kmh and dist_km > 1.0:
                created.append(
                    Alert.objects.create(
                        alert_type=Alert.AlertType.SALTO_IMPOSSIVEL,
                        severity=Alert.Severity.CRITICO,
                        trip=trip,
                        employee=trip.employee,
                        message=f"Salto incompatível detectado: {dist_km:.1f} km em {int(delta_seconds)}s ({implied_kmh:.0f} km/h > limite {cfg.max_jump_kmh} km/h).",
                        details={
                            "distance_km": round(dist_km, 2),
                            "delta_seconds": round(delta_seconds, 1),
                            "implied_kmh": round(implied_kmh, 1),
                            "limit_kmh": cfg.max_jump_kmh,
                        },
                    )
                )

        if dist_km < 0.08 and delta_minutes >= cfg.max_stopped_minutes:
            created.append(
                Alert.objects.create(
                    alert_type=Alert.AlertType.PARADO_DEMAIS,
                    severity=Alert.Severity.AVISO,
                    trip=trip,
                    employee=trip.employee,
                    message=f"Veículo parado no mesmo ponto por {int(delta_minutes)} min (limite {cfg.max_stopped_minutes} min).",
                    details={
                        "stopped_minutes": round(delta_minutes, 1),
                        "limit_minutes": cfg.max_stopped_minutes,
                    },
                )
            )

    return created
