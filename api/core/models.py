from decimal import Decimal
import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.db import models
from django.utils import timezone


class Employee(models.Model):
    class Role(models.TextChoices):
        MOTORISTA = "MOTORISTA", "Motorista"
        AJUDANTE = "AJUDANTE", "Ajudante"
        ESCRITORIO = "ESCRITORIO", "Escritório"
        GESTOR = "GESTOR", "Gestor"

    class ApprovalStatus(models.TextChoices):
        PENDENTE = "PENDENTE", "Pendente de aprovação"
        APROVADO = "APROVADO", "Aprovado"
        BLOQUEADO = "BLOQUEADO", "Bloqueado"

    name = models.CharField(max_length=120)
    normalized_name = models.CharField(max_length=120, unique=True, db_index=True)
    matricula = models.PositiveIntegerField(unique=True, null=True, blank=True, db_index=True)
    role = models.CharField(max_length=20, choices=Role.choices)
    pin_hash = models.CharField(max_length=255)
    approval_status = models.CharField(
        max_length=20,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.PENDENTE,
    )
    helper_photo_required = models.BooleanField(default=False)
    lgpd_gps_consent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def is_authenticated(self) -> bool:
        return True

    @staticmethod
    def normalize_name(raw_name: str) -> str:
        return " ".join(raw_name.strip().lower().split())

    def set_pin(self, raw_pin: str) -> None:
        self.pin_hash = make_password(raw_pin)

    def verify_pin(self, raw_pin: str) -> bool:
        return check_password(raw_pin, self.pin_hash)

    def save(self, *args, **kwargs):
        if not self.matricula:
            from django.db import transaction
            with transaction.atomic():
                counter,_=MatriculaCounter.objects.select_for_update().get_or_create(singleton_id=1,defaults={"next_value":max(1001,(Employee.objects.aggregate(m=models.Max("matricula"))["m"] or 1000)+1)})
                self.matricula=counter.next_value; counter.next_value+=1; counter.save(update_fields=["next_value"])
            if kwargs.get("update_fields") is not None:
                kwargs["update_fields"]=list(kwargs["update_fields"])+["matricula"]
        self.name = " ".join(self.name.strip().split())
        self.normalized_name = self.normalize_name(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.role})"


class MatriculaCounter(models.Model):
    singleton_id=models.PositiveIntegerField(primary_key=True,default=1)
    next_value=models.PositiveIntegerField(default=1001)

class EmployeeSession(models.Model):
    employee = models.ForeignKey(
        Employee, on_delete=models.CASCADE, related_name="sessions"
    )
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    device_info = models.CharField(max_length=200, blank=True, default="")
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @staticmethod
    def hash_token(raw_token: str) -> str:
        return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

    @classmethod
    def issue_for(cls, employee: Employee, device_info: str = "") -> tuple["EmployeeSession", str]:
        raw_token = secrets.token_urlsafe(36)
        ttl_hours = getattr(settings, "SESSION_TTL_HOURS", 12)
        session = cls.objects.create(
            employee=employee,
            token_hash=cls.hash_token(raw_token),
            device_info=device_info[:200],
            expires_at=timezone.now() + timedelta(hours=ttl_hours),
        )
        return session, raw_token

    @property
    def is_active(self) -> bool:
        return self.revoked_at is None and self.expires_at > timezone.now()


class LoginAttemptTracker(models.Model):
    """Controle persistente em banco contra tentativas excessivas de login/bootstrap/leads."""

    key = models.CharField(max_length=180, unique=True, db_index=True)
    scope = models.CharField(max_length=24, db_index=True)
    failed_count = models.PositiveIntegerField(default=0)
    first_failed_at = models.DateTimeField(null=True, blank=True)
    last_failed_at = models.DateTimeField(null=True, blank=True)
    locked_until = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]


class GestorBootstrapRecord(models.Model):
    """Registro singleton de uso unico que garante provisionamento atomico do primeiro Gestor."""

    singleton_id = models.PositiveSmallIntegerField(default=1, unique=True)
    bootstrapped_employee = models.ForeignKey(
        Employee, on_delete=models.PROTECT, related_name="bootstrap_records"
    )
    method = models.CharField(max_length=32, default="bootstrap_code")
    created_at = models.DateTimeField(auto_now_add=True)


class Lead(models.Model):
    class Stage(models.TextChoices):
        NOVO = "novo", "Novo"
        CONTATADO = "contatado", "Contatado"
        QUALIFICADO = "qualificado", "Qualificado"
        ORCAMENTO_ENVIADO = "orcamento_enviado", "Orçamento enviado"
        FECHADO = "fechado", "Fechado"
        PERDIDO = "perdido", "Perdido"

    service = models.CharField(max_length=60)
    origin = models.CharField(max_length=180)
    destination = models.CharField(max_length=180)
    cargo_type = models.CharField(max_length=220)
    weight = models.CharField(max_length=80, blank=True, default="")
    volume = models.CharField(max_length=80, blank=True, default="")
    desired_date = models.DateField(null=True, blank=True)
    urgency = models.CharField(max_length=80, blank=True, default="")
    contact_name = models.CharField(max_length=160)
    whatsapp = models.CharField(max_length=40)
    summary_text = models.TextField(blank=True, default="")
    source_page = models.CharField(max_length=200, blank=True, default="/")

    # Atribuição Google Ads / UTM
    gclid = models.CharField(max_length=200, blank=True, default="", db_index=True)
    utm_source = models.CharField(max_length=120, blank=True, default="")
    utm_medium = models.CharField(max_length=120, blank=True, default="")
    utm_campaign = models.CharField(max_length=160, blank=True, default="")
    utm_term = models.CharField(max_length=160, blank=True, default="")
    utm_content = models.CharField(max_length=160, blank=True, default="")

    stage = models.CharField(
        max_length=30, choices=Stage.choices, default=Stage.NOVO, db_index=True
    )
    loss_reason = models.CharField(max_length=240, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    estimated_value = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    closed_value = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    assigned_to = models.ForeignKey(
        "Employee", on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_leads"
    )

    # Conversão offline lead_qualified (Google Ads Data Manager / GA4 Measurement)
    qualified_at = models.DateTimeField(null=True, blank=True)
    offline_conversion_payload = models.JSONField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class Vehicle(models.Model):
    class BodyType(models.TextChoices):
        UTILITARIO = "UTILITARIO", "Utilitário"
        CARROCERIA = "CARROCERIA", "Carroceria"
        SIDER = "SIDER", "Sider"
        BAU = "BAU", "Baú"
        PLATAFORMA = "PLATAFORMA", "Plataforma"

    plate = models.CharField(max_length=16, unique=True, db_index=True)
    model = models.CharField(max_length=120)
    body_type = models.CharField(
        max_length=20, choices=BodyType.choices, default=BodyType.BAU
    )
    axles = models.PositiveSmallIntegerField(default=2)
    capacity_kg = models.PositiveIntegerField(null=True, blank=True)
    dimensions_label = models.CharField(max_length=120, blank=True, default="")
    tracker_external_id = models.CharField(max_length=120, blank=True, default="")
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        self.plate = self.plate.strip().upper().replace(" ", "")
        super().save(*args, **kwargs)

    class Meta:
        ordering = ["plate"]


class TariffRate(models.Model):
    axles = models.PositiveSmallIntegerField(unique=True)
    cost_per_km = models.DecimalField(max_digits=10, decimal_places=2)
    notes = models.CharField(max_length=200, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["axles"]


class OperationRegion(models.Model):
    name = models.CharField(max_length=120, unique=True)
    region_factor = models.DecimalField(
        max_digits=6, decimal_places=3, default=Decimal("1.000")
    )
    center_lat = models.FloatField(null=True, blank=True)
    center_lng = models.FloatField(null=True, blank=True)
    radius_km = models.FloatField(null=True, blank=True)
    active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]


class OperationalSettings(models.Model):
    """Configuracoes de limites de alerta e retencao LGPD [PREENCHER pelo gestor]."""

    max_stopped_minutes = models.PositiveIntegerField(default=45)
    max_jump_kmh = models.PositiveIntegerField(default=140)
    gps_signal_timeout_minutes = models.PositiveIntegerField(default=20)
    gps_retention_days = models.PositiveIntegerField(default=90)
    tracker_api_provider = models.CharField(max_length=120, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def get_current(cls) -> "OperationalSettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class Trip(models.Model):
    class Status(models.TextChoices):
        EM_ANDAMENTO = "EM_ANDAMENTO", "Em andamento"
        CONCLUIDA = "CONCLUIDA", "Concluída"

    class DistanceSource(models.TextChoices):
        GPS_FILTRADO = "GPS_FILTRADO", "GPS filtrado"
        MANUAL_ENCERRAMENTO = "MANUAL_ENCERRAMENTO", "Hodômetro / manual no encerramento"
        AJUSTE_GESTOR = "AJUSTE_GESTOR", "Ajuste auditado pelo gestor"

    client_sync_id = models.CharField(
        max_length=80, unique=True, null=True, blank=True, db_index=True
    )
    stop_sync_id = models.CharField(
        max_length=80, unique=True, null=True, blank=True, db_index=True
    )
    employee = models.ForeignKey(
        Employee, on_delete=models.PROTECT, related_name="trips"
    )
    role_snapshot = models.CharField(max_length=20)
    vehicle = models.ForeignKey(
        Vehicle, on_delete=models.PROTECT, null=True, blank=True, related_name="trips"
    )
    helper = models.ForeignKey(
        Employee,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="helper_trips",
    )
    region = models.ForeignKey(
        OperationRegion,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="trips",
    )
    customer_name = models.CharField(max_length=160, blank=True, default="")
    destination_label = models.CharField(max_length=180, blank=True, default="")
    service_description = models.CharField(max_length=200, blank=True, default="")
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.EM_ANDAMENTO, db_index=True
    )
    gps_consent_confirmed = models.BooleanField(default=False)

    started_at = models.DateTimeField(default=timezone.now)
    ended_at = models.DateTimeField(null=True, blank=True)
    start_lat = models.FloatField(null=True, blank=True)
    start_lng = models.FloatField(null=True, blank=True)
    end_lat = models.FloatField(null=True, blank=True)
    end_lng = models.FloatField(null=True, blank=True)

    # Metricas de distancia e ajuste auditado
    gps_distance_km = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00")
    )
    manual_distance_km = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    distance_km = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00")
    )
    distance_source = models.CharField(
        max_length=24,
        choices=DistanceSource.choices,
        default=DistanceSource.GPS_FILTRADO,
    )
    distance_adjustment_reason = models.CharField(max_length=280, blank=True, default="")
    distance_adjusted_by = models.ForeignKey(
        Employee,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="adjusted_trips",
    )
    distance_adjusted_at = models.DateTimeField(null=True, blank=True)

    # Snapshot financeiro imutavel aplicado na viagem (preservacao historica)
    applied_vehicle_axles = models.PositiveSmallIntegerField(null=True, blank=True)
    applied_region_name = models.CharField(max_length=120, blank=True, default="")
    applied_cost_per_km = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    applied_region_factor = models.DecimalField(
        max_digits=6, decimal_places=3, default=Decimal("1.000")
    )
    rates_locked_at = models.DateTimeField(null=True, blank=True)
    calculated_cost = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    occurrences = models.TextField(blank=True, default="")
    revenue_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    lead = models.ForeignKey("Lead", on_delete=models.SET_NULL, null=True, blank=True, related_name="trips")
    tracking_code = models.CharField(max_length=40, unique=True, db_index=True, blank=True, null=True, default=None)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.tracking_code:
            self.tracking_code = secrets.token_urlsafe(18)
            if kwargs.get("update_fields") is not None:
                kwargs["update_fields"] = list(kwargs["update_fields"]) + ["tracking_code"]
        super().save(*args, **kwargs)

    @property
    def margin_amount(self):
        if self.revenue_amount is None:
            return None
        expenses = sum((e.amount for e in self.expenses.all()), Decimal("0.00"))
        return self.revenue_amount - expenses - (self.calculated_cost or Decimal("0.00"))

    class Meta:
        ordering = ["-started_at"]


class TripGpsPoint(models.Model):
    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="gps_points")
    client_sync_id = models.CharField(
        max_length=80, unique=True, null=True, blank=True, db_index=True
    )
    recorded_at = models.DateTimeField(default=timezone.now)
    lat = models.FloatField()
    lng = models.FloatField()
    accuracy_m = models.FloatField(null=True, blank=True)
    speed_kmh = models.FloatField(null=True, blank=True)
    is_mock_suspected = models.BooleanField(default=False)
    source = models.CharField(max_length=30, default="PWA_GPS")

    class Meta:
        ordering = ["recorded_at"]


class TripEvent(models.Model):
    class Kind(models.TextChoices):
        SAIDA="SAIDA","Saída"; CHECKPOINT="CHECKPOINT","Checkpoint"; CIDADE="CIDADE","Cidade"; CHEGADA="CHEGADA","Chegada"; OCORRENCIA="OCORRENCIA","Ocorrência"
    trip=models.ForeignKey(Trip,on_delete=models.CASCADE,related_name="events")
    kind=models.CharField(max_length=20,choices=Kind.choices)
    city=models.CharField(max_length=120,blank=True,default="")
    note=models.CharField(max_length=280,blank=True,default="")
    occurred_at=models.DateTimeField(default=timezone.now)
    lat=models.FloatField(null=True,blank=True); lng=models.FloatField(null=True,blank=True)
    class Meta: ordering=["occurred_at"]

class TripExpense(models.Model):
    class Category(models.TextChoices):
        PEDAGIO="PEDAGIO","Pedágio"; COMBUSTIVEL="COMBUSTIVEL","Combustível"; ALIMENTACAO="ALIMENTACAO","Alimentação"; MANUTENCAO="MANUTENCAO","Manutenção"; OUTRO="OUTRO","Outro"
    class Direction(models.TextChoices):
        IDA="IDA","Ida"; VOLTA="VOLTA","Volta"; NAO_INFORMADO="NAO_INFORMADO","Não informado"
    trip=models.ForeignKey(Trip,on_delete=models.CASCADE,related_name="expenses")
    category=models.CharField(max_length=20,choices=Category.choices)
    direction=models.CharField(max_length=20,choices=Direction.choices,default=Direction.NAO_INFORMADO)
    city=models.CharField(max_length=120,blank=True,default="")
    description=models.CharField(max_length=200,blank=True,default="")
    amount=models.DecimalField(max_digits=12,decimal_places=2)
    lat=models.FloatField(null=True,blank=True); lng=models.FloatField(null=True,blank=True)
    client_sync_id=models.CharField(max_length=80,unique=True,null=True,blank=True,db_index=True)
    occurred_at=models.DateTimeField(default=timezone.now)
    created_by=models.ForeignKey(Employee,on_delete=models.SET_NULL,null=True,blank=True,related_name="trip_expenses")
    class Meta: ordering=["occurred_at"]

class TripPhoto(models.Model):
    class Kind(models.TextChoices):
        SELFIE_INICIO = "SELFIE_INICIO", "Selfie início"
        SELFIE_FIM = "SELFIE_FIM", "Selfie fim"
        OCORRENCIA = "OCORRENCIA", "Ocorrência"
        SERVICO = "SERVICO", "Serviço"
        ENTREGA = "ENTREGA", "Entrega"

    class StorageBackend(models.TextChoices):
        PRIVATE_FS = "private_fs", "Armazenamento privado em disco"
        VERCEL_BLOB = "vercel_blob", "Vercel Blob privado"
        INLINE_DB = "inline_db", "Fallback inline"

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="photos")
    client_sync_id = models.CharField(
        max_length=80, unique=True, null=True, blank=True, db_index=True
    )
    kind = models.CharField(max_length=20, choices=Kind.choices)
    storage_key = models.CharField(max_length=260, blank=True, default="", db_index=True)
    storage_backend = models.CharField(
        max_length=32,
        choices=StorageBackend.choices,
        default=StorageBackend.PRIVATE_FS,
    )
    content_type = models.CharField(max_length=64, blank=True, default="")
    size_bytes = models.PositiveIntegerField(default=0)
    sha256_hash = models.CharField(max_length=64, blank=True, default="", db_index=True)
    image_data_url = models.TextField(blank=True, default="")
    caption = models.CharField(max_length=200, blank=True, default="")
    captured_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["captured_at"]


class Alert(models.Model):
    class AlertType(models.TextChoices):
        PARADO_DEMAIS = "PARADO_DEMAIS", "Parado demais"
        FORA_DA_REGIAO = "FORA_DA_REGIAO", "Fora da região"
        SALTO_IMPOSSIVEL = "SALTO_IMPOSSIVEL", "Salto impossível"
        GPS_SEM_SINAL = "GPS_SEM_SINAL", "GPS sem sinal"
        SUSPEITA_LOCALIZACAO_FALSA = (
            "SUSPEITA_LOCALIZACAO_FALSA",
            "Suspeita de localização falsa",
        )

    class Severity(models.TextChoices):
        INFO = "INFO", "Informativo"
        AVISO = "AVISO", "Aviso"
        CRITICO = "CRITICO", "Crítico"

    alert_type = models.CharField(max_length=40, choices=AlertType.choices, db_index=True)
    severity = models.CharField(
        max_length=12, choices=Severity.choices, default=Severity.AVISO
    )
    trip = models.ForeignKey(
        Trip, on_delete=models.CASCADE, null=True, blank=True, related_name="alerts"
    )
    employee = models.ForeignKey(
        Employee, on_delete=models.CASCADE, null=True, blank=True, related_name="alerts"
    )
    message = models.CharField(max_length=280)
    details = models.JSONField(default=dict, blank=True)
    acknowledged_by = models.ForeignKey(
        Employee,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="acknowledged_alerts",
    )
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class AuditLog(models.Model):
    actor = models.ForeignKey(
        Employee,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    action = models.CharField(max_length=80, db_index=True)
    entity_type = models.CharField(max_length=60, db_index=True)
    entity_id = models.CharField(max_length=64, blank=True, default="")
    changes = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class DeliveryProof(models.Model):
    """Canhoto digital: recebedor + assinatura desenhada na tela."""

    trip = models.OneToOneField(Trip, on_delete=models.CASCADE, related_name="delivery_proof")
    client_sync_id = models.CharField(max_length=80, unique=True, null=True, blank=True, db_index=True)
    receiver_name = models.CharField(max_length=160)
    signature_data_url = models.TextField()
    notes = models.CharField(max_length=280, blank=True, default="")
    delivered_at = models.DateTimeField(default=timezone.now)
    created_by = models.ForeignKey(Employee, on_delete=models.SET_NULL, null=True, blank=True, related_name="delivery_proofs")
    created_at = models.DateTimeField(auto_now_add=True)


class InternalNotification(models.Model):
    class Kind(models.TextChoices):
        LEAD_NOVO = "LEAD_NOVO", "Lead novo"
        ENTREGA = "ENTREGA", "Entrega registrada"
        VIAGEM_CONCLUIDA = "VIAGEM_CONCLUIDA", "Viagem concluída"
        ALERTA = "ALERTA", "Alerta"

    recipient = models.ForeignKey(Employee, on_delete=models.CASCADE, null=True, blank=True, related_name="notifications")
    for_gestores = models.BooleanField(default=True, db_index=True)
    kind = models.CharField(max_length=30, choices=Kind.choices, db_index=True)
    title = models.CharField(max_length=160)
    message = models.CharField(max_length=280, blank=True, default="")
    entity_type = models.CharField(max_length=60, blank=True, default="")
    entity_id = models.CharField(max_length=64, blank=True, default="")
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
