from __future__ import annotations

import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from core.models import Employee, EmployeeSession, GestorBootstrapRecord, LoginAttemptTracker
from .audit import record_audit


def extract_origin_fingerprint(request) -> str:
    """Combina IP (proxy/direto) e User-Agent em hash para nao depender apenas do IP."""
    xff = (request.META.get("HTTP_X_FORWARDED_FOR") or "").split(",")[0].strip()
    ip = xff or (request.META.get("REMOTE_ADDR") or "unknown")
    ua = (request.META.get("HTTP_USER_AGENT") or "unknown")[:160]
    raw = f"{ip}|{ua}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:28]


def _lockout_seconds_for(failed_count: int, max_attempts: int) -> int:
    """Atraso / bloqueio progressivo apos falhas consecutivas."""
    if failed_count < max_attempts:
        return 0
    over = failed_count - max_attempts
    if over == 0:
        return 300  # 5 minutos
    if over <= 2:
        return 900  # 15 minutos
    return 1800  # 30 minutos


def check_rate_limit(key: str) -> tuple[bool, int]:
    """Retorna (permitido, retry_after_seconds)."""
    now = timezone.now()
    tracker = LoginAttemptTracker.objects.filter(key=key).first()
    if not tracker:
        return True, 0
    if tracker.locked_until and tracker.locked_until > now:
        remaining = int((tracker.locked_until - now).total_seconds())
        return False, max(1, remaining)
    return True, 0


def register_failed_attempt(
    scope: str,
    key: str,
    max_attempts: int,
    window_minutes: int | None = None,
) -> tuple[int, int]:
    """
    Incrementa falhas dentro da janela configurada e aplica bloqueio progressivo.
    Retorna (failed_count, locked_seconds).
    """
    now = timezone.now()
    win_min = window_minutes if window_minutes is not None else getattr(settings, "LOGIN_WINDOW_MINUTES", 15)
    window_start = now - timedelta(minutes=win_min)

    with transaction.atomic():
        tracker, _ = LoginAttemptTracker.objects.select_for_update().get_or_create(
            key=key,
            defaults={"scope": scope, "failed_count": 0, "first_failed_at": now},
        )
        # Se a janela expirou e nao esta mais bloqueado, reinicia contagem
        if (
            tracker.first_failed_at is None
            or (tracker.first_failed_at < window_start and (tracker.locked_until is None or tracker.locked_until <= now))
        ):
            tracker.failed_count = 0
            tracker.first_failed_at = now
            tracker.locked_until = None

        tracker.failed_count += 1
        tracker.last_failed_at = now
        lock_sec = _lockout_seconds_for(tracker.failed_count, max_attempts)
        if lock_sec > 0:
            tracker.locked_until = now + timedelta(seconds=lock_sec)
        tracker.save(
            update_fields=[
                "failed_count",
                "first_failed_at",
                "last_failed_at",
                "locked_until",
                "updated_at",
            ]
        )
        return tracker.failed_count, lock_sec


def reset_attempts(key: str) -> None:
    LoginAttemptTracker.objects.filter(key=key).update(
        failed_count=0,
        first_failed_at=None,
        locked_until=None,
        updated_at=timezone.now(),
    )


def consume_public_lead_rate_limit(request) -> tuple[bool, int]:
    """Limita rajadas de envio publico de leads (anti-spam)."""
    origin_key = f"lead_orig:{extract_origin_fingerprint(request)}"
    max_leads = getattr(settings, "LEAD_RATE_LIMIT_MAX", 8)
    allowed, retry_after = check_rate_limit(origin_key)
    if not allowed:
        return False, retry_after

    now = timezone.now()
    window_start = now - timedelta(minutes=10)
    with transaction.atomic():
        tracker, _ = LoginAttemptTracker.objects.select_for_update().get_or_create(
            key=origin_key,
            defaults={"scope": "lead", "failed_count": 0, "first_failed_at": now},
        )
        if tracker.first_failed_at is None or tracker.first_failed_at < window_start:
            tracker.failed_count = 0
            tracker.first_failed_at = now
            tracker.locked_until = None

        tracker.failed_count += 1
        tracker.last_failed_at = now
        if tracker.failed_count > max_leads:
            tracker.locked_until = now + timedelta(minutes=10)
            tracker.save(
                update_fields=["failed_count", "first_failed_at", "last_failed_at", "locked_until", "updated_at"]
            )
            return False, 600
        tracker.save(
            update_fields=["failed_count", "first_failed_at", "last_failed_at", "locked_until", "updated_at"]
        )
    return True, 0


def consume_register_rate_limit(request) -> tuple[bool, int]:
    """Limita criação automática de contas por origem (anti-abuso)."""
    origin_key = f"register_orig:{extract_origin_fingerprint(request)}"
    max_registers = getattr(settings, "REGISTER_RATE_LIMIT_MAX", 5)
    allowed, retry_after = check_rate_limit(origin_key)
    if not allowed:
        return False, retry_after
    now = timezone.now(); window_start = now - timedelta(minutes=60)
    with transaction.atomic():
        tracker, _ = LoginAttemptTracker.objects.select_for_update().get_or_create(key=origin_key, defaults={"scope":"register","failed_count":0,"first_failed_at":now})
        if tracker.first_failed_at is None or tracker.first_failed_at < window_start:
            tracker.failed_count=0; tracker.first_failed_at=now; tracker.locked_until=None
        tracker.failed_count += 1; tracker.last_failed_at = now
        if tracker.failed_count > max_registers:
            tracker.locked_until = now + timedelta(minutes=60)
            tracker.save(update_fields=["failed_count","first_failed_at","last_failed_at","locked_until","updated_at"])
            return False, 3600
        tracker.save(update_fields=["failed_count","first_failed_at","last_failed_at","locked_until","updated_at"])
    return True, 0


class BootstrapAlreadyCompletedError(Exception):
    pass


def bootstrap_initial_gestor(
    *,
    name: str,
    pin: str,
    method: str,
    bootstrap_code: str | None = None,
    device_info: str = "",
) -> tuple[Employee, EmployeeSession | None, str | None]:
    """
    Provisionamento atomico, de uso unico e protegido do primeiro Gestor.
    - Via HTTP (method='bootstrap_code'): exige GESTOR_BOOTSTRAP_CODE configurado fora do codigo.
    - Via CLI (method='cli'): permite criar/atualizar pelo comando administrativo manage.py bootstrap_gestor.
    Usa registro singleton (GestorBootstrapRecord) dentro de transaction.atomic() contra corrida.
    """
    clean_name = " ".join(name.strip().split())
    clean_pin = pin.strip()
    if not clean_name:
        raise ValidationError({"name": "Informe o nome completo do gestor."})
    if not clean_pin.isdigit() or not (4 <= len(clean_pin) <= 8):
        raise ValidationError({"pin": "O PIN deve conter entre 4 e 8 dígitos numéricos."})

    if method == "bootstrap_code":
        expected_code = getattr(settings, "GESTOR_BOOTSTRAP_CODE", "").strip()
        if not expected_code:
            raise PermissionDenied(
                "Ativação remota de gestor não está habilitada neste ambiente. "
                "Configure GESTOR_BOOTSTRAP_CODE nas variáveis de ambiente ou use o comando administrativo bootstrap_gestor."
            )
        provided = (bootstrap_code or "").strip()
        if not provided or not secrets.compare_digest(provided, expected_code):
            raise PermissionDenied("Código de ativação inválido.")

    norm = Employee.normalize_name(clean_name)

    try:
        with transaction.atomic():
            if method == "bootstrap_code":
                already_bootstrapped = (
                    GestorBootstrapRecord.objects.select_for_update().filter(singleton_id=1).exists()
                    or Employee.objects.select_for_update()
                    .filter(role=Employee.Role.GESTOR, approval_status=Employee.ApprovalStatus.APROVADO)
                    .exists()
                )
                if already_bootstrapped:
                    raise BootstrapAlreadyCompletedError(
                        "O gestor inicial já foi provisionado. Novos gestores devem ser promovidos por um gestor existente."
                    )
                if Employee.objects.filter(normalized_name=norm).exists():
                    raise ValidationError({"name": "Já existe um cadastro com este nome."})

                emp = Employee(
                    name=clean_name,
                    role=Employee.Role.GESTOR,
                    approval_status=Employee.ApprovalStatus.APROVADO,
                )
                emp.set_pin(clean_pin)
                emp.save()

                GestorBootstrapRecord.objects.create(
                    singleton_id=1,
                    bootstrapped_employee=emp,
                    method=method,
                )
                session, raw_token = EmployeeSession.issue_for(emp, device_info)
                record_audit(
                    emp,
                    "GESTOR_BOOTSTRAPPED",
                    "Employee",
                    emp.id,
                    {"role": emp.role, "method": method},
                )
                return emp, session, raw_token

            # Fluxo administrativo CLI (manage.py bootstrap_gestor)
            emp = Employee.objects.select_for_update().filter(normalized_name=norm).first()
            if emp:
                emp.name = clean_name
                emp.role = Employee.Role.GESTOR
                emp.approval_status = Employee.ApprovalStatus.APROVADO
                emp.set_pin(clean_pin)
                emp.save()
                action = "GESTOR_UPDATED"
            else:
                emp = Employee(
                    name=clean_name,
                    role=Employee.Role.GESTOR,
                    approval_status=Employee.ApprovalStatus.APROVADO,
                )
                emp.set_pin(clean_pin)
                emp.save()
                action = "GESTOR_BOOTSTRAPPED"

            GestorBootstrapRecord.objects.get_or_create(
                singleton_id=1,
                defaults={"bootstrapped_employee": emp, "method": "cli"},
            )
            record_audit(emp, action, "Employee", emp.id, {"role": emp.role, "method": "cli"})
            return emp, None, None
    except IntegrityError as exc:
        raise BootstrapAlreadyCompletedError(
            "O gestor inicial já foi provisionado concorrentemente."
        ) from exc
