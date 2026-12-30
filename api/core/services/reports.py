from __future__ import annotations

import csv
import hashlib
import io
from decimal import Decimal
from typing import Iterable

from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from core.models import Lead, Trip
from core.services.privacy import mask_person_name, redact_pii, sanitize_spreadsheet_row


def build_offline_conversion_payload(lead: Lead) -> dict:
    """Monta evento lead_qualified auditavel para Google Ads Data Manager API / importacao CSV."""
    phone_digits = "".join(ch for ch in lead.whatsapp if ch.isdigit())
    e164 = (
        f"+55{phone_digits}"
        if phone_digits and not phone_digits.startswith("55")
        else f"+{phone_digits}"
    )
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
            "Eixos (Snapshot)",
            "Cliente",
            "Destino",
            "Região (Snapshot)",
            "Distância GPS (km)",
            "Distância Efetiva (km)",
            "Fonte Distância",
            "Justificativa Ajuste",
            "Custo/km (R$)",
            "Fator Região",
            "Custo Calculado (R$)",
            "Fonte",
            "Linhagem",
            "Gerado Em",
        ]
    )
    generated_at = timezone.now().isoformat()
    for t in trips:
        axles_display = (
            t.applied_vehicle_axles
            if t.applied_vehicle_axles is not None
            else (t.vehicle.axles if t.vehicle else "-")
        )
        region_display = t.applied_region_name or (t.region.name if t.region else "-")
        writer.writerow(
            sanitize_spreadsheet_row([
                t.id,
                timezone.localtime(t.started_at).strftime("%Y-%m-%d %H:%M"),
                t.status,
                t.employee.name,
                t.role_snapshot,
                t.vehicle.plate if t.vehicle else "-",
                axles_display,
                mask_person_name(t.customer_name) if t.customer_name else "-",
                redact_pii(t.destination_label, None, t.customer_name or None) or "-",
                region_display,
                f"{t.gps_distance_km:.2f}",
                f"{t.distance_km:.2f}",
                t.distance_source,
                redact_pii(t.distance_adjustment_reason, None, t.customer_name or None) or "-",
                f"{t.applied_cost_per_km:.2f}" if t.applied_cost_per_km is not None else "N/A",
                f"{t.applied_region_factor:.3f}",
                f"{t.calculated_cost:.2f}" if t.calculated_cost is not None else "N/A",
                "Trip (jornada do app, tarifa/fator congelados)",
                "lead → jornada/viagem → despesa → custo → BI",
                generated_at,
            ])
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
            f"Gerado em {timezone.localtime(timezone.now()).strftime('%d/%m/%Y %H:%M')} · Fórmula: distância × custo/km histórico × fator regional histórico",
            styles["Normal"],
        ),
        Paragraph(
            "Fonte: Trip (jornadas do app /app, GPS consentido) · "
            "Linhagem: lead > jornada/viagem > despesa > custo calculado > BI · "
            "Sem telefone/PIN/GPS bruto.",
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
                f"{mask_person_name(t.customer_name) if t.customer_name else '-'} / {redact_pii(t.destination_label, None, t.customer_name or None) or '-'}"[:28],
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
