from __future__ import annotations
import csv, io
from decimal import Decimal
from django.db.models import Count, Max, Min, Sum
from django.db.models.functions import TruncDay, TruncMonth, TruncYear
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from core.models import Trip, TripEvent, TripExpense
from core.permissions import IsApprovedEmployee, IsGestor
from core.services import mask_person_name, record_audit, redact_pii, sanitize_spreadsheet_row

class ExpenseSerializer(serializers.ModelSerializer):
    class Meta:
        model=TripExpense; fields=["id","trip","category","direction","city","description","amount","lat","lng","client_sync_id","occurred_at","created_by"]; read_only_fields=["id","trip","created_by"]
    def validate_amount(self,v):
        if v<=0: raise serializers.ValidationError("Valor deve ser positivo.")
        return v
    def validate(self,attrs):
        lat,lng=attrs.get("lat"),attrs.get("lng")
        if (lat is None) != (lng is None): raise serializers.ValidationError("Informe latitude e longitude juntas.")
        if lat is not None and not (-90<=lat<=90 and -180<=lng<=180): raise serializers.ValidationError("Coordenadas inválidas.")
        return attrs
class EventSerializer(serializers.ModelSerializer):
    class Meta:
        model=TripEvent; fields=["id","trip","kind","city","note","occurred_at","lat","lng"]; read_only_fields=["id","trip"]
    def validate(self,attrs):
        lat,lng=attrs.get("lat"),attrs.get("lng")
        if (lat is None) != (lng is None): raise serializers.ValidationError("Informe latitude e longitude juntas.")
        if lat is not None and not (-90<=lat<=90 and -180<=lng<=180): raise serializers.ValidationError("Coordenadas inválidas.")
        return attrs

def _trip_for_user(request,pk):
    trip=get_object_or_404(Trip.objects.select_related("employee","vehicle"),pk=pk)
    if request.user.role!="GESTOR" and trip.employee_id!=request.user.id:
        return None
    return trip

@api_view(["GET","POST"])
@permission_classes([IsApprovedEmployee])
def trip_expenses(request,pk):
    trip=_trip_for_user(request,pk)
    if not trip: return Response({"detail":"Sem permissão."},status=403)
    if request.method=="GET": return Response(ExpenseSerializer(trip.expenses.all(),many=True).data)
    sync_id=request.data.get("client_sync_id")
    if sync_id:
        existing=trip.expenses.filter(client_sync_id=sync_id).first()
        if existing: return Response(ExpenseSerializer(existing).data)
    ser=ExpenseSerializer(data=request.data); ser.is_valid(raise_exception=True)
    exp=ser.save(trip=trip,created_by=request.user)
    record_audit(request.user,"TRIP_EXPENSE_CREATED","TripExpense",exp.id,{"trip_id":trip.id,"category":exp.category,"amount":str(exp.amount)})
    return Response(ExpenseSerializer(exp).data,status=201)

@api_view(["GET","POST"])
@permission_classes([IsApprovedEmployee])
def trip_events(request,pk):
    trip=_trip_for_user(request,pk)
    if not trip: return Response({"detail":"Sem permissão."},status=403)
    if request.method=="GET": return Response(EventSerializer(trip.events.all(),many=True).data)
    ser=EventSerializer(data=request.data); ser.is_valid(raise_exception=True)
    ev=ser.save(trip=trip); record_audit(request.user,"TRIP_EVENT_CREATED","TripEvent",ev.id,{"trip_id":trip.id,"kind":ev.kind})
    return Response(EventSerializer(ev).data,status=201)

@api_view(["GET"])
@permission_classes([IsGestor])
def route_intelligence(request):
    period=(request.query_params.get("period") or "month").lower()
    if period not in {"day","month","year"}:
        period="month"
    trunc={"day":TruncDay,"month":TruncMonth,"year":TruncYear}[period]
    trips=Trip.objects.select_related("employee","vehicle").prefetch_related("expenses","events")
    series=list(trips.annotate(bucket=trunc("started_at")).values("bucket").annotate(trips=Count("id"),distance_km=Sum("distance_km"),calculated_cost=Sum("calculated_cost")).order_by("bucket"))
    expenses=TripExpense.objects.select_related("trip","trip__vehicle","trip__employee")
    by_category=list(expenses.values("category","direction").annotate(total=Sum("amount"),items=Count("id")).order_by("category","direction"))
    _city_totals={}
    for _e in expenses.exclude(city=""):
        _city=redact_pii(_e.city,None,_e.trip.customer_name or None)
        _row=_city_totals.setdefault(_city,{"city":_city,"total":Decimal(0),"items":0})
        _row["total"]+=_e.amount; _row["items"]+=1
    by_city=sorted(_city_totals.values(),key=lambda r:r["total"],reverse=True)[:30]
    by_vehicle=list(trips.values("vehicle__plate").annotate(trips=Count("id"),distance_km=Sum("distance_km"),calculated_cost=Sum("calculated_cost")).order_by("-distance_km"))
    fmt=(request.query_params.get("export") or "json").lower()
    rows=[]
    for t in trips:
        rows.append([t.id,t.started_at.isoformat(),t.employee.name,t.vehicle.plate if t.vehicle else "",mask_person_name(t.customer_name) if t.customer_name else "",redact_pii(t.destination_label,None,t.customer_name or None),str(t.distance_km),str(t.calculated_cost or ""),"VIAGEM","","",""])
        for e in t.expenses.all(): rows.append([t.id,e.occurred_at.isoformat(),t.employee.name,t.vehicle.plate if t.vehicle else "",mask_person_name(t.customer_name) if t.customer_name else "",redact_pii(e.city,None,t.customer_name or None),"","","DESPESA",e.category,e.direction,str(e.amount)])
    generated_at=timezone.now().isoformat()
    latest_trip_at=trips.aggregate(v=Max("started_at"))["v"]
    latest_expense_at=expenses.aggregate(v=Max("occurred_at"))["v"]
    latest_data_at=max([d for d in (latest_trip_at,latest_expense_at) if d],default=None)
    lineage_cols=["Trip + TripExpense (app /app, GPS consentido; eventos não entram nos agregados)","lead → cotação → jornada/viagem → despesa/pedágio → BI CSV/XLSX",generated_at,latest_data_at.isoformat() if latest_data_at else ""]
    rows=[r+lineage_cols for r in rows]
    header=["viagem_id","data_hora","motorista","caminhao","cliente","cidade_destino","distancia_km","custo_calculado","tipo_registro","categoria","sentido","valor_despesa","fonte","linhagem","gerado_em","dado_mais_recente"]
    if fmt=="csv":
        out=io.StringIO(); w=csv.writer(out); w.writerow(header); w.writerows(sanitize_spreadsheet_row(r) for r in rows)
        r=HttpResponse(out.getvalue(),content_type="text/csv; charset=utf-8"); r["Content-Disposition"]='attachment; filename="abbalog-trilha-rota-bi.csv"'; return r
    if fmt=="xlsx":
        from openpyxl import Workbook
        wb=Workbook(); ws=wb.active; ws.title="Trilha BI"; ws.append(header); [ws.append(sanitize_spreadsheet_row(r)) for r in rows]
        meta=wb.create_sheet("Linhagem"); meta.append(["campo","valor"]); [meta.append(sanitize_spreadsheet_row([k,v])) for k,v in [("fonte",lineage_cols[0]),("linhagem",lineage_cols[1]),("gerado_em",generated_at),("dado_mais_recente",lineage_cols[3]),("periodo","todos os registros; série agrupada por "+period),("pii","sem telefone/PIN/GPS bruto")]]
        bio=io.BytesIO(); wb.save(bio)
        r=HttpResponse(bio.getvalue(),content_type="application/vnd.openxmlformats-officedocumentocument.spreadsheetml.sheet"); r["Content-Disposition"]='attachment; filename="abbalog-trilha-rota-bi.xlsx"'; return r
    def clean(x):
        return [{k:(v.isoformat() if hasattr(v,"isoformat") else str(v) if isinstance(v,Decimal) else v) for k,v in row.items()} for row in x]
    bounds=trips.aggregate(first=Min("started_at"),last=Max("started_at"))
    now=timezone.now()
    lineage={"source":"Trip + TripExpense (app /app, GPS consentido na jornada; TripEvent não entra nos agregados)","period":{"basis":f"todos os registros; série started_at agrupada por {period}; despesas all-time","from":bounds["first"].isoformat() if bounds["first"] else None,"to":bounds["last"].isoformat() if bounds["last"] else None},"freshness":{"generated_at":now.isoformat(),"latest_data_at":latest_data_at.isoformat() if latest_data_at else None,"age_seconds":max(0,int((now-latest_data_at).total_seconds())) if latest_data_at else None,"latest_trip_started_at":bounds["last"].isoformat() if bounds["last"] else None},"lineage":"lead → cotação → jornada/viagem → despesa/pedágio → BI CSV/XLSX","pii":"sem telefone/PIN/GPS bruto nas exportações"}
    return Response({"period":period,"data_lineage":lineage,"series":clean(series),"expenses_by_category":clean(by_category),"expenses_by_city":clean(by_city),"by_vehicle":clean(by_vehicle),"totals":{"trips":trips.count(),"distance_km":f'{(trips.aggregate(v=Sum("distance_km"))["v"] or Decimal(0)):.2f}',"calculated_cost":f'{(trips.aggregate(v=Sum("calculated_cost"))["v"] or Decimal(0)):.2f}',"expenses":f'{(expenses.aggregate(v=Sum("amount"))["v"] or Decimal(0)):.2f}'}})
