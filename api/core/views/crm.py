from __future__ import annotations

import csv
import io
from datetime import timedelta

from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.models import InternalNotification, Lead
from core.permissions import IsGestor
from core.serializers import LeadGestorSerializer, LeadPublicCreateSerializer
from core.services import (
    build_offline_conversion_payload,
    consume_public_lead_rate_limit,
    mask_phone,
    record_audit,
    redact_pii,
    sanitize_spreadsheet_row,
)

# Purpose do reveal é código fechado, nunca texto livre: texto livre
# gravado na auditoria viraria depósito de PII (telefone, nome, CPF).
REVEAL_PURPOSES = {
    "contato comercial": "contato_comercial",
    "contato_comercial": "contato_comercial",
    "orcamento": "orcamento",
    "orçamento": "orcamento",
    "suporte": "suporte",
    "operacional": "operacional",
}


def _paginate_slice(request, qs, default_limit: int = 100, max_limit: int = 200):
    try:
        limit = max(1, min(max_limit, int(request.query_params.get("limit", default_limit))))
    except ValueError:
        limit = default_limit
    try:
        offset = max(0, int(request.query_params.get("offset", 0)))
    except ValueError:
        offset = 0
    total = qs.count()
    return qs[offset : offset + limit], total


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def leads_collection(request):
    if request.method == "POST":
        allowed, retry_after = consume_public_lead_rate_limit(request)
        if not allowed:
            resp = Response(
                {
                    "detail": "Muitas solicitações enviadas em sequência. Aguarde alguns minutos ou chame no WhatsApp.",
                    "retry_after_seconds": retry_after,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
            resp["Retry-After"] = str(retry_after)
            return resp

        ser = LeadPublicCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)

        # Deduplicacao contra duplo clique / envio repetido em janela de 2 minutos
        recent_cutoff = timezone.now() - timedelta(minutes=2)
        duplicate = Lead.objects.filter(
            whatsapp=ser.validated_data["whatsapp"],
            service=ser.validated_data["service"],
            origin=ser.validated_data["origin"],
            destination=ser.validated_data["destination"],
            created_at__gte=recent_cutoff,
        ).first()
        if duplicate:
            resp = Response(LeadPublicCreateSerializer(duplicate).data, status=status.HTTP_200_OK)
            resp["Cache-Control"] = "no-store"
            return resp

        with transaction.atomic():
            lead = ser.save()
            record_audit(
                None,
                "LEAD_CREATED",
                "Lead",
                lead.id,
                {
                    "service": redact_pii(lead.service, lead.whatsapp, lead.contact_name),
                    "source_page": redact_pii(lead.source_page, lead.whatsapp, lead.contact_name),
                    "utm_source": redact_pii(lead.utm_source, lead.whatsapp, lead.contact_name),
                    "has_gclid": bool(lead.gclid),
                },
            )
            InternalNotification.objects.create(kind=InternalNotification.Kind.LEAD_NOVO, title="Lead novo de cotação", message=redact_pii(f"{lead.service}: {lead.origin} → {lead.destination}", lead.whatsapp, lead.contact_name)[:280], entity_type="Lead", entity_id=str(lead.id), for_gestores=True)
        resp = Response(LeadPublicCreateSerializer(lead).data, status=status.HTTP_201_CREATED)
        resp["Cache-Control"] = "no-store"
        return resp

    if not IsGestor().has_permission(request, None):
        return Response(
            {"detail": "Acesso restrito ao perfil Gestor."},
            status=status.HTTP_403_FORBIDDEN if request.user else status.HTTP_401_UNAUTHORIZED,
        )

    qs = Lead.objects.all()
    stage = request.query_params.get("stage")
    if stage:
        qs = qs.filter(stage=stage)
    page_qs, total = _paginate_slice(request, qs)
    resp = Response(LeadGestorSerializer(page_qs, many=True).data)
    resp["X-Total-Count"] = str(total)
    return resp


@api_view(["GET", "PATCH"])
@permission_classes([IsGestor])
def lead_detail(request, pk: int):
    if request.method == "GET":
        lead = get_object_or_404(Lead, pk=pk)
        return Response(LeadGestorSerializer(lead).data)

    with transaction.atomic():
        lead = get_object_or_404(Lead.objects.select_for_update(), pk=pk)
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
            "Fonte",
            "Linhagem",
            "Gerado Em",
        ]
    )
    generated_at = timezone.now().isoformat()
    for item in qualified:
        payload = item.offline_conversion_payload or {}
        writer.writerow(
            sanitize_spreadsheet_row([
                item.gclid,
                "lead_qualified",
                item.qualified_at.isoformat() if item.qualified_at else "",
                item.id,
                item.utm_source,
                item.utm_campaign,
                payload.get("hashed_phone_sha256", ""),
                "Lead qualificado no Gestor (cotação do site)",
                "lead → qualificação → conversão offline Google Ads",
                generated_at,
            ])
        )
    resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = 'attachment; filename="abbalog-lead-qualified-offline.csv"'
    return resp


@api_view(["POST"])
@permission_classes([IsGestor])
def lead_reveal_contact(request, pk: int):
    """Revela o WhatsApp completo de UM lead, só Gestor, com auditoria.

    A lista/detalhe nunca traz o número (mascarado no servidor). Revelar
    exige POST explícito (confirmação humana na tela) e grava
    LEAD_CONTACT_REVEALED sem o telefone no log — só o final mascarado.
    """
    lead = get_object_or_404(Lead, pk=pk)
    raw_purpose = str(request.data.get("purpose") or "").strip().lower()
    purpose = REVEAL_PURPOSES.get(raw_purpose, "contato_comercial")
    with transaction.atomic():
        record_audit(
            request.user,
            "LEAD_CONTACT_REVEALED",
            "Lead",
            lead.id,
            {"purpose": purpose, "whatsapp_masked": mask_phone(lead.whatsapp)},
        )
    resp = Response(
        {
            "id": lead.id,
            "whatsapp": lead.whatsapp,
            "whatsapp_masked": mask_phone(lead.whatsapp),
            "revealed_at": timezone.now().isoformat(),
            "audit_action": "LEAD_CONTACT_REVEALED",
        }
    )
    resp["Cache-Control"] = "no-store"
    return resp
