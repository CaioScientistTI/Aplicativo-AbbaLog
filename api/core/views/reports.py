from __future__ import annotations

from decimal import Decimal

from django.db import transaction
from django.db.models import Max, Min, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from core.models import Alert, AuditLog, Employee, Lead, Trip, TripExpense
from core.permissions import IsGestor
from core.serializers import AlertSerializer, AuditLogSerializer, TripSerializer
from core.services import generate_cost_report_csv, generate_cost_report_pdf, record_audit


def _freshness(generated_at, latest_data_at):
    """Frescor honesto: idade do dado mais recente, não só hora de gerar."""
    age = None
    if latest_data_at is not None:
        age = max(0, int((generated_at - latest_data_at).total_seconds()))
    return {
        "generated_at": generated_at.isoformat(),
        "latest_data_at": latest_data_at.isoformat() if latest_data_at else None,
        "age_seconds": age,
    }


def _parse_pagination(request, default_limit: int = 100, max_limit: int = 200) -> tuple[int, int]:
    try:
        limit = max(1, min(max_limit, int(request.query_params.get("limit", default_limit))))
    except ValueError:
        limit = default_limit
    try:
        offset = max(0, int(request.query_params.get("offset", 0)))
    except ValueError:
        offset = 0
    return limit, offset


@api_view(["GET"])
@permission_classes([IsGestor])
def alerts_list(request):
    qs = Alert.objects.select_related("employee", "acknowledged_by", "trip")
    if request.query_params.get("unacknowledged") == "1":
        qs = qs.filter(acknowledged_at__isnull=True)
    limit, offset = _parse_pagination(request, default_limit=100)
    total = qs.count()
    resp = Response(AlertSerializer(qs[offset : offset + limit], many=True).data)
    resp["X-Total-Count"] = str(total)
    return resp


@api_view(["POST"])
@permission_classes([IsGestor])
def alert_acknowledge(request, pk: int):
    with transaction.atomic():
        alert = get_object_or_404(Alert.objects.select_for_update(), pk=pk)
        alert.acknowledged_by = request.user
        alert.acknowledged_at = timezone.now()
        alert.save(update_fields=["acknowledged_by", "acknowledged_at"])
        record_audit(request.user, "ALERT_ACKNOWLEDGED", "Alert", alert.id, {"type": alert.alert_type})
    return Response(AlertSerializer(alert).data)


@api_view(["GET"])
@permission_classes([IsGestor])
def audit_list(request):
    qs = AuditLog.objects.select_related("actor")
    limit, offset = _parse_pagination(request, default_limit=150)
    total = qs.count()
    resp = Response(AuditLogSerializer(qs[offset : offset + limit], many=True).data)
    resp["X-Total-Count"] = str(total)
    return resp


def _filter_trips_for_report(request):
    qs = Trip.objects.select_related("employee", "vehicle", "region", "distance_adjusted_by").order_by("-started_at")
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
    limit, offset = _parse_pagination(request, default_limit=100)
    bounds = qs.aggregate(first=Min("started_at"), last=Max("started_at"), last_end=Max("ended_at"))
    trips_count = qs.count()
    with_cost = qs.filter(calculated_cost__isnull=False).count()
    return Response(
        {
            "formula": "distância × custo/km histórico × fator regional histórico",
            "trips_count": trips_count,
            "total_distance_km": f"{total_dist:.2f}",
            "total_cost": f"{total_cost:.2f}",
            "trips": TripSerializer(qs[offset : offset + limit], many=True, context={"request": request}).data,
            # Linhagem visível: todo número do BI declara fonte/período/frescor.
            "data_lineage": {
                "source": "Trip (jornadas do app /app) com snapshot de tarifa/fator congelado no início",
                "period": {
                    "basis": "started_at das viagens no filtro",
                    "from": bounds["first"].isoformat() if bounds["first"] else None,
                    "to": bounds["last"].isoformat() if bounds["last"] else None,
                },
                "filters": {
                    "plate": request.query_params.get("plate") or None,
                    "customer": request.query_params.get("customer") or None,
                    "destination": request.query_params.get("destination") or None,
                },
                "freshness": {
                    **_freshness(
                        timezone.now(),
                        max([d for d in (bounds["last"], bounds["last_end"]) if d], default=None),
                    ),
                    "latest_trip_started_at": bounds["last"].isoformat() if bounds["last"] else None,
                    "latest_trip_ended_at": bounds["last_end"].isoformat() if bounds["last_end"] else None,
                },
                "completeness": {
                    "trips_with_calculated_cost": with_cost,
                    "trips_total": trips_count,
                },
                "lineage": "lead (cotação) → jornada/viagem (GPS consentido) → despesa → custo calculado → BI/exportação",
            },
        }
    )


@api_view(["GET"])
@permission_classes([IsGestor])
def reports_kpis(request):
    """Totais reais do banco para os KPIs da Torre (não o tamanho da página)."""
    latest_candidates = [
        Lead.objects.aggregate(v=Max("created_at"))["v"],
        Lead.objects.aggregate(v=Max("qualified_at"))["v"],
        Lead.objects.aggregate(v=Max("updated_at"))["v"],
        Trip.objects.aggregate(v=Max("started_at"))["v"],
        Trip.objects.aggregate(v=Max("ended_at"))["v"],
        Alert.objects.aggregate(v=Max("created_at"))["v"],
        Alert.objects.aggregate(v=Max("acknowledged_at"))["v"],
        Employee.objects.aggregate(v=Max("updated_at"))["v"],
    ]
    latest_data_at = max([d for d in latest_candidates if d], default=None)
    return Response(
        {
            "leads_total": Lead.objects.count(),
            "leads_qualified": Lead.objects.filter(qualified_at__isnull=False).count(),
            "trips_total": Trip.objects.count(),
            "alerts_open": Alert.objects.filter(acknowledged_at__isnull=True).count(),
            "pipeline_estimated": f"{(Lead.objects.exclude(stage__in=[Lead.Stage.FECHADO, Lead.Stage.PERDIDO]).aggregate(v=Sum("estimated_value"))["v"] or Decimal("0.00")):.2f}",
            "closed_value_total": f"{(Lead.objects.filter(stage=Lead.Stage.FECHADO).aggregate(v=Sum("closed_value"))["v"] or Decimal("0.00")):.2f}",
            "revenue_total": f"{(Trip.objects.aggregate(v=Sum("revenue_amount"))["v"] or Decimal("0.00")):.2f}",
            "expenses_total": f"{(TripExpense.objects.filter(trip__revenue_amount__isnull=False).aggregate(v=Sum("amount"))["v"] or Decimal("0.00")):.2f}",
            "calculated_cost_total": f"{(Trip.objects.filter(revenue_amount__isnull=False).aggregate(v=Sum("calculated_cost"))["v"] or Decimal("0.00")):.2f}",
            "margin_formula": "só viagens com receita lançada: receita − despesas − custo calculado",
            "employees_pending": Employee.objects.filter(
                approval_status=Employee.ApprovalStatus.PENDENTE
            ).count(),
            "data_lineage": {
                "source": "contagens diretas no banco (Lead/Trip/Alert/Employee)",
                "period": {"basis": "todos os registros", "from": None, "to": None},
                "freshness": _freshness(timezone.now(), latest_data_at),
                "lineage": "lead → jornada/viagem → alerta/equipe → KPI Torre de Controle",
            },
        }
    )
