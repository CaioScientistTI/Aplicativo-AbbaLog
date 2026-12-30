from __future__ import annotations
import base64, binascii, io, re
from django.db import IntegrityError
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from core.models import DeliveryProof, Employee, InternalNotification, Trip
from core.permissions import IsApprovedEmployee
from core.services import mask_person_name, record_audit, redact_pii

SIG_RE = re.compile(r"^data:image/png;base64,[A-Za-z0-9+/=]+$")

def notify_gestores(kind, title, message="", entity_type="", entity_id=""):
    return InternalNotification.objects.create(kind=kind, title=title, message=message[:280], entity_type=entity_type, entity_id=str(entity_id), for_gestores=True)

@api_view(["GET"])
@permission_classes([AllowAny])
def portal_tracking(request, code: str):
    """Portal do cliente por código: sem telefone, GPS bruto, PIN ou assinatura."""
    trip = Trip.objects.select_related("vehicle").filter(tracking_code=code).first()
    if not trip or len(code) < 16:
        return Response({"detail": "Código de rastreio não encontrado."}, status=404)
    proof = getattr(trip, "delivery_proof", None)
    events = [{"kind": e.kind, "city": redact_pii(e.city), "occurred_at": e.occurred_at.isoformat()} for e in list(trip.events.all().order_by("-occurred_at")[:50])[::-1]]
    resp = Response({
        "status": trip.status,
        "status_label": "Entregue" if proof else ("Concluída" if trip.status == Trip.Status.CONCLUIDA else "Em andamento"),
        "customer": mask_person_name(trip.customer_name) if trip.customer_name else "",
        "destination": redact_pii(trip.destination_label, None, trip.customer_name or None),
        "service": redact_pii(trip.service_description, None, trip.customer_name or None),
        "vehicle_plate_masked": (trip.vehicle.plate[:3] + "•••") if trip.vehicle else "",
        "started_at": trip.started_at.isoformat(),
        "ended_at": trip.ended_at.isoformat() if trip.ended_at else None,
        "distance_km": str(trip.distance_km),
        "events": events,
        "delivery": {"receiver": mask_person_name(proof.receiver_name), "delivered_at": proof.delivered_at.isoformat()} if proof else None,
        "eta": None,
        "eta_note": "Previsão só quando a gestão informar; não inventamos prazo.",
    })
    resp["Cache-Control"] = "no-store"
    return resp

@api_view(["GET", "POST"])
@permission_classes([IsApprovedEmployee])
def trip_delivery_proof(request, pk: int):
    trip = get_object_or_404(Trip.objects.select_related("employee"), pk=pk)
    is_gestor = request.user.role == Employee.Role.GESTOR
    if not is_gestor and trip.employee_id != request.user.id and trip.helper_id != request.user.id:
        return Response({"detail": "Sem acesso a esta viagem."}, status=403)
    if request.method == "GET":
        proof = getattr(trip, "delivery_proof", None)
        if not proof:
            return Response({"detail": "Canhoto ainda não registrado."}, status=404)
        return Response({"id": proof.id, "receiver_name": proof.receiver_name, "signature_data_url": proof.signature_data_url, "notes": proof.notes, "delivered_at": proof.delivered_at.isoformat()})
    receiver = str(request.data.get("receiver_name") or "").strip()
    signature = str(request.data.get("signature_data_url") or "")
    if len(receiver) < 2:
        return Response({"detail": "Informe quem recebeu."}, status=400)
    if not SIG_RE.match(signature) or len(signature) > 400_000:
        return Response({"detail": "Assinatura inválida ou grande demais."}, status=400)
    try:
        from PIL import Image
        img = Image.open(io.BytesIO(base64.b64decode(signature.split(",", 1)[1], validate=True))).convert("RGBA")
        if img.getchannel("A").getextrema()[1] == 0:
            return Response({"detail": "Assinatura em branco: peça ao recebedor para assinar."}, status=400)
    except (binascii.Error, ValueError, OSError):
        return Response({"detail": "Assinatura inválida."}, status=400)
    sync_id = (str(request.data.get("client_sync_id") or "").strip() or None)
    try:
        with transaction.atomic():
            trip = Trip.objects.select_for_update().get(pk=trip.pk)
            existing = getattr(trip, "delivery_proof", None)
            if existing:
                if sync_id and existing.client_sync_id == sync_id:
                    return Response({"id": existing.id, "receiver_name": existing.receiver_name, "delivered_at": existing.delivered_at.isoformat(), "idempotent": True})
                return Response({"detail": "Canhoto já registrado para esta viagem."}, status=409)
            proof = DeliveryProof.objects.create(trip=trip, client_sync_id=sync_id, receiver_name=receiver[:160], signature_data_url=signature, notes=redact_pii(str(request.data.get("notes") or ""))[:280], created_by=request.user)
            record_audit(request.user, "DELIVERY_PROOF_CREATED", "Trip", trip.id, {"receiver_masked": mask_person_name(receiver)})
            notify_gestores(InternalNotification.Kind.ENTREGA, "Entrega registrada", f"Viagem #{trip.id} com canhoto digital.", "Trip", trip.id)
    except IntegrityError:
        return Response({"detail": "Canhoto já registrado para esta viagem."}, status=409)
    return Response({"id": proof.id, "receiver_name": proof.receiver_name, "delivered_at": proof.delivered_at.isoformat()}, status=201)

@api_view(["GET"])
@permission_classes([IsApprovedEmployee])
def notifications_list(request):
    qs = InternalNotification.objects.all()
    if request.user.role == Employee.Role.GESTOR:
        qs = qs.filter(for_gestores=True) | qs.filter(recipient=request.user)
    else:
        qs = qs.filter(recipient=request.user)
    items = [{"id": n.id, "kind": n.kind, "title": n.title, "message": n.message, "entity_type": n.entity_type, "entity_id": n.entity_id, "read_at": n.read_at.isoformat() if n.read_at else None, "created_at": n.created_at.isoformat()} for n in qs[:100]]
    return Response({"items": items, "unread": qs.filter(read_at__isnull=True).count()})

@api_view(["POST"])
@permission_classes([IsApprovedEmployee])
def notification_read(request, pk: int):
    n = get_object_or_404(InternalNotification, pk=pk)
    if n.recipient_id is not None and n.recipient_id != request.user.id:
        return Response({"detail": "Sem acesso."}, status=403)
    if request.user.role != Employee.Role.GESTOR and n.recipient_id != request.user.id:
        return Response({"detail": "Sem acesso."}, status=403)
    n.read_at = timezone.now(); n.save(update_fields=["read_at"])
    return Response({"id": n.id, "read_at": n.read_at.isoformat()})

@api_view(["PATCH"])
@permission_classes([IsApprovedEmployee])
def trip_financial(request, pk: int):
    if request.user.role != Employee.Role.GESTOR:
        return Response({"detail": "Só Gestor define valor fechado."}, status=403)
    from decimal import Decimal, InvalidOperation
    from core.models import Lead
    trip = get_object_or_404(Trip, pk=pk)
    if "revenue_amount" in request.data:
        raw = request.data.get("revenue_amount")
        try:
            trip.revenue_amount = None if raw in (None, "") else Decimal(str(raw).replace(".", "").replace(",", ".") if isinstance(raw, str) and "," in raw else str(raw))
            if trip.revenue_amount is not None and (not trip.revenue_amount.is_finite() or trip.revenue_amount > Decimal("9999999999.99")):
                return Response({"detail": "Valor fechado inválido."}, status=400)
        except InvalidOperation:
            return Response({"detail": "Valor fechado inválido."}, status=400)
        if trip.revenue_amount is not None and trip.revenue_amount < 0:
            return Response({"detail": "Valor fechado não pode ser negativo."}, status=400)
    if "lead" in request.data:
        lead_id = request.data.get("lead")
        if lead_id and not str(lead_id).isdigit():
            return Response({"detail": "Lead inválido."}, status=400)
        trip.lead = get_object_or_404(Lead, pk=lead_id) if lead_id else None
        if trip.lead and trip.revenue_amount is None and trip.lead.closed_value is not None:
            trip.revenue_amount = trip.lead.closed_value
    trip.save(update_fields=["revenue_amount", "lead", "updated_at"])
    record_audit(request.user, "TRIP_FINANCIAL_UPDATED", "Trip", trip.id, {"has_revenue": trip.revenue_amount is not None, "lead_id": trip.lead_id})
    return Response({"id": trip.id, "revenue_amount": str(trip.revenue_amount) if trip.revenue_amount is not None else None, "margin_amount": str(trip.margin_amount) if trip.margin_amount is not None else None, "tracking_code": trip.tracking_code})
