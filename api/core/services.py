from __future__ import annotations

import csv
import hashlib
import io
import math
from decimal import Decimal, ROUND_HALF_UP
from typing import Iterable

from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .models import (
    Alert,
    AuditLog,
    Employee,
    Lead,
    OperationalSettings,
    TariffRate,
    Trip,
    TripGpsPoint,
)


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
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def calculate_trip_cost(
    distance_km: Decimal,
    cost_per_km: Decimal | None,
    region_factor: Decimal,
) -> Decimal | None:
    """
    Formula oficial do briefing (p. 10):
    custo = distancia x custo/km do eixo x fator da regiao
    """
    if cost_per_km is None:
        return None
    raw = Decimal(distance_km) * Decimal(cost_per_km) * Decimal(region_factor)
    return raw.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def recalculate_trip_metrics(trip: Trip, manual_distance_km: Decimal | None = None) -> Trip:
    points = list(trip.gps_points.order_by("recorded_at"))
    total_km = Decimal("0.00")
    if len(points) >= 2:
        dist_float = 0.0
        for prev, curr in zip(points, points[1:]):
            dist_float += haversine_km(prev.lat, prev.lng, curr.lat, curr.lng)
        total_km = Decimal(str(dist_float)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

    if manual_distance_km is not None and manual_distance_km > total_km:
        total_km = Decimal(manual_distance_km).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

    cost_per_km = trip.applied_cost_per_km
    if cost_per_km is None and trip.vehicle:
        tariff = TariffRate.objects.filter(axles=trip.vehicle.axles).first()
        if tariff:
            cost_per_km = tariff.cost_per_km

    region_factor = (
        trip.region.region_factor if trip.region else trip.applied_region_factor
    ) or Decimal("1.000")

    trip.distance_km = total_km
    trip.applied_cost_per_km = cost_per_km
    trip.applied_region_factor = region_factor
    trip.calculated_cost = calculate_trip_cost(total_km, cost_per_km, region_factor)
    trip.save(
        update_fields=[
            "distance_km",
            "applied_cost_per_km",
            "applied_region_factor",
            "calculated_cost",
            "updated_at",
        ]
    )
    return trip


def build_offline_conversion_payload(lead: Lead) -> dict:
    """
    Monta evento lead_qualified auditavel para Google Ads Data Manager API / importacao CSV.
    """
    phone_digits = "".join(ch for ch in lead.whatsapp if ch.isdigit())
    e164 = f"+55{phone_digits}" if phone_digits and not phone_digits.startswith("55") else f"+{phone_digits}"
    hashed_phone = (
        hashlib.sha256(e164.encode("utf-8")).hexdigest() if phone_digits else ""
    )
    return {
        "event_name": "lead_qualified",
        "lead_id": lead.id,
        "conversion_time": timezone.now().isoformat(),
        "gclid": lead.gclid,
        "utm_source": lead.utm_source,
        "utm_medium": lead.utm_medium,
        "utm_campaign": lead.utm_campaign,
        "service": lead.service,
        "hashed_phone_sha256": hashed_phone,
        "ready_for_google_ads_import": bool(lead.gclid or hashed_phone),
    }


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


def evaluate_gps_point_alerts(trip: Trip, point: TripGpsPoint) -> list[Alert]:
    """
    Avalia regras de alerta sem nunca bloquear o funcionario (Briefing p. 10-11):
    - SUSPEITA_LOCALIZACAO_FALSA (sinalizada como suspeita, nunca prova automatica)
    - FORA_DA_REGIAO (cerca virtual configuravel)
    - SALTO_IMPOSSIVEL (velocidade acima do limite configuravel)
    - PARADO_DEMAIS (tempo parado acima do limite configuravel)
    - GPS_SEM_SINAL (gap entre pontos acima do limite configuravel)
    """
    cfg = OperationalSettings.get_current()
    created: list[Alert] = []

    # 1. Suspeita de localizacao falsa (sinalizacao, nunca prova automatica)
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

    # 2. Fora da cerca virtual (se regiao tiver centro e raio configurados)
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

    # 3. Regras comparando com ponto anterior da mesma viagem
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

        # Gap de sinal GPS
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

        # Salto impossivel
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

        # Parado demais (< 80 metros por mais que limite configuravel)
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


def generate_cost_report_csv(trips: Iterable[Trip]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "ID Viagem",
            "Data Início",
            "Status",
            "Funcionário",
            "Papel",
            "Placa",
            "Eixos",
            "Cliente",
            "Destino",
            "Região",
            "Distância (km)",
            "Custo/km (R$)",
            "Fator Região",
            "Custo Calculado (R$)",
        ]
    )
    for t in trips:
        writer.writerow(
            [
                t.id,
                timezone.localtime(t.started_at).strftime("%Y-%m-%d %H:%M"),
                t.status,
                t.employee.name,
                t.role_snapshot,
                t.vehicle.plate if t.vehicle else "-",
                t.vehicle.axles if t.vehicle else "-",
                t.customer_name or "-",
                t.destination_label or "-",
                t.region.name if t.region else "-",
                f"{t.distance_km:.2f}",
                f"{t.applied_cost_per_km:.2f}" if t.applied_cost_per_km is not None else "N/A",
                f"{t.applied_region_factor:.3f}",
                f"{t.calculated_cost:.2f}" if t.calculated_cost is not None else "N/A",
            ]
        )
    return buffer.getvalue()


def generate_cost_report_pdf(trips: list[Trip]) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=28,
        rightMargin=28,
        topMargin=32,
        bottomMargin=32,
    )
    styles = getSampleStyleSheet()
    elements = [
        Paragraph("<b>ABBA LOG TRANSPORTES — Relatório Auditável de Custos</b>", styles["Title"]),
        Paragraph(
            f"Gerado em {timezone.localtime(timezone.now()).strftime('%d/%m/%Y %H:%M')} · Fórmula: distância × custo/km do eixo × fator da região",
            styles["Normal"],
        ),
        Spacer(1, 12),
    ]

    rows = [
        [
            "ID",
            "Funcionário",
            "Placa",
            "Cliente / Destino",
            "Dist. (km)",
            "R$/km",
            "Fator",
            "Total (R$)",
        ]
    ]
    total_distance = Decimal("0.00")
    total_cost = Decimal("0.00")

    for t in trips:
        total_distance += t.distance_km or Decimal("0.00")
        if t.calculated_cost is not None:
            total_cost += t.calculated_cost
        rows.append(
            [
                str(t.id),
                t.employee.name[:18],
                t.vehicle.plate if t.vehicle else "-",
                f"{t.customer_name or '-'} / {t.destination_label or '-'}"[:28],
                f"{t.distance_km:.2f}",
                f"{t.applied_cost_per_km:.2f}" if t.applied_cost_per_km is not None else "-",
                f"{t.applied_region_factor:.2f}",
                f"{t.calculated_cost:.2f}" if t.calculated_cost is not None else "-",
            ]
        )

    rows.append(
        [
            "TOTAL",
            f"{len(trips)} viagens",
            "",
            "",
            f"{total_distance:.2f}",
            "",
            "",
            f"R$ {total_cost:.2f}",
        ]
    )

    table = Table(rows, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#06264D")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D7E0EC")),
                ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#FFD400")),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -2), [colors.white, colors.HexColor("#F7FAFF")]),
            ]
        )
    )
    elements.append(table)
    doc.build(elements)
    return buffer.getvalue()
