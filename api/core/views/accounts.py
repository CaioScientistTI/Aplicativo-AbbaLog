from __future__ import annotations

import secrets

from django.conf import settings
from django.db import transaction
from django.db.models import Max
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.models import Employee, EmployeeSession
from core.permissions import IsApprovedEmployee, IsGestor
from core.serializers import (
    EmployeeLoginSerializer,
    EmployeeRegisterSerializer,
    EmployeeSerializer,
    EmployeeSessionSerializer,
    GestorBootstrapSerializer,
)
from core.services import (
    BootstrapAlreadyCompletedError,
    bootstrap_initial_gestor,
    check_rate_limit,
    consume_register_rate_limit,
    extract_origin_fingerprint,
    record_audit,
    register_failed_attempt,
    reset_attempts,
)


def _too_many_requests_response(retry_after: int, detail: str) -> Response:
    resp = Response(
        {"detail": detail, "retry_after_seconds": retry_after},
        status=status.HTTP_429_TOO_MANY_REQUESTS,
    )
    resp["Retry-After"] = str(retry_after)
    return resp


@api_view(["POST"])
@permission_classes([AllowAny])
def auth_register(request):
    """
    Cadastro publico operacional com aprovacao automatica e login imediato.
    NUNCA permite perfil GESTOR; gestor pode bloquear, revogar ou excluir depois.
    """
    if str(request.data.get("role", "")).upper() == Employee.Role.GESTOR:
        return Response(
            {
                "detail": (
                    "Perfil Gestor não é permitido no cadastro público. "
                    "Use o endpoint protegido /auth/bootstrap-gestor/ ou o comando administrativo."
                )
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    allowed, retry_after = consume_register_rate_limit(request)
    if not allowed:
        record_audit(None, "REGISTER_RATE_LIMITED", "Security", extract_origin_fingerprint(request), {"retry_after_seconds": retry_after})
        return _too_many_requests_response(retry_after, "Muitos cadastros desta origem. Tente novamente mais tarde.")
    ser = EmployeeRegisterSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    name = ser.validated_data["name"]
    role = ser.validated_data["role"]
    pin = ser.validated_data["pin"]
    norm = Employee.normalize_name(name)
    if len(set(pin))==1 or pin in {"1234","123456","12345678"}:
        return Response({"detail":"Escolha um PIN menos previsível."},status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        if Employee.objects.select_for_update().filter(normalized_name=norm).exists():
            return Response(
                {"detail": "Já existe um cadastro com este nome. Faça login com seu PIN."},
                status=status.HTTP_409_CONFLICT,
            )

        emp = Employee(
            name=name,
            role=role,
            approval_status=Employee.ApprovalStatus.APROVADO,
        )
        emp.set_pin(pin)
        emp.save()

        session, raw_token = EmployeeSession.issue_for(emp, request.META.get("HTTP_USER_AGENT", ""))
        record_audit(
            emp,
            "EMPLOYEE_REGISTERED_AUTO_APPROVED",
            "Employee",
            emp.id,
            {"role": emp.role, "approval_status": emp.approval_status, "matricula": emp.matricula},
        )

    return Response(
        {
            "employee": EmployeeSerializer(emp).data,
            "token": raw_token,
            "expires_at": session.expires_at.isoformat(),
            "message": "Cadastro criado. Você já está dentro do aplicativo.",
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def auth_bootstrap_gestor(request):
    """
    Provisionamento protegido e de uso unico do primeiro Gestor.
    Exige GESTOR_BOOTSTRAP_CODE configurado fora do codigo-fonte + protecao contra forca bruta.
    """
    origin_key = f"bootstrap:{extract_origin_fingerprint(request)}"
    allowed, retry_after = check_rate_limit(origin_key)
    if not allowed:
        return _too_many_requests_response(
            retry_after,
            "Muitas tentativas de ativação. Aguarde antes de tentar novamente.",
        )

    ser = GestorBootstrapSerializer(data=request.data)
    ser.is_valid(raise_exception=True)

    device = ser.validated_data.get("device_info", "") or request.META.get(
        "HTTP_USER_AGENT", ""
    )

    try:
        emp, session, raw_token = bootstrap_initial_gestor(
            name=ser.validated_data["name"],
            pin=ser.validated_data["pin"],
            method="bootstrap_code",
            bootstrap_code=ser.validated_data["bootstrap_code"],
            device_info=device,
        )
    except BootstrapAlreadyCompletedError as exc:
        return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
    except Exception as exc:
        # Registra tentativa suspeita em caso de codigo incorreto/nao habilitado
        from rest_framework.exceptions import PermissionDenied

        if isinstance(exc, PermissionDenied):
            failed_count, lock_sec = register_failed_attempt(
                scope="bootstrap",
                key=origin_key,
                max_attempts=getattr(settings, "LOGIN_MAX_ATTEMPTS_ACCOUNT", 5),
            )
            record_audit(
                None,
                "GESTOR_BOOTSTRAP_FAILED",
                "Security",
                origin_key,
                {"failed_count": failed_count, "locked_seconds": lock_sec},
            )
            if lock_sec > 0:
                return _too_many_requests_response(
                    lock_sec,
                    "Muitas tentativas inválidas de ativação de gestor. Acesso bloqueado temporariamente.",
                )
        raise

    reset_attempts(origin_key)
    return Response(
        {
            "employee": EmployeeSerializer(emp).data,
            "token": raw_token,
            "expires_at": session.expires_at.isoformat() if session else None,
            "message": "Gestor inicial provisionado e aprovado com segurança.",
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def auth_login(request):
    ser = EmployeeLoginSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    identifier = str(ser.validated_data.get("identifier") or ser.validated_data.get("matricula") or ser.validated_data.get("name") or "").strip()
    if not identifier:
        return Response({"detail": "Informe sua matrícula ou nome."}, status=status.HTTP_400_BAD_REQUEST)
    norm = Employee.normalize_name(identifier)
    pin = ser.validated_data["pin"]
    device = ser.validated_data.get("device_info", "") or request.META.get(
        "HTTP_USER_AGENT", ""
    )

    if identifier.isascii() and identifier.isdigit():
        if len(identifier)>9 or (len(identifier)>1 and identifier.startswith("0")):
            return Response({"detail":"Matrícula inválida."},status=status.HTTP_400_BAD_REQUEST)
        resolved=Employee.objects.filter(matricula=int(identifier)).first()
    else:
        resolved=Employee.objects.filter(normalized_name=norm).first()
    acct_key = f"acct:{resolved.id if resolved else norm}"
    origin_key = f"orig:{extract_origin_fingerprint(request)}"

    acct_ok, acct_retry = check_rate_limit(acct_key)
    orig_ok, orig_retry = check_rate_limit(origin_key)
    if not acct_ok or not orig_ok:
        retry_after = max(acct_retry, orig_retry)
        record_audit(
            None,
            "LOGIN_BLOCKED_RATE_LIMIT",
            "Security",
            norm,
            {"retry_after_seconds": retry_after},
        )
        return _too_many_requests_response(
            retry_after,
            f"Muitas tentativas de login falhas. Tente novamente em {retry_after} segundos.",
        )

    emp = resolved
    if not emp or not emp.verify_pin(pin):
        acct_max = getattr(settings, "LOGIN_MAX_ATTEMPTS_ACCOUNT", 5)
        orig_max = getattr(settings, "LOGIN_MAX_ATTEMPTS_ORIGIN", 12)
        acct_fails, acct_lock = register_failed_attempt("account", acct_key, acct_max)
        orig_fails, orig_lock = register_failed_attempt("origin", origin_key, orig_max)
        lock_sec = max(acct_lock, orig_lock)
        record_audit(
            emp,
            "LOGIN_LOCKED_SUSPICIOUS" if lock_sec > 0 else "LOGIN_FAILED",
            "Employee",
            emp.id if emp else norm,
            {
                "account_failures": acct_fails,
                "origin_failures": orig_fails,
                "locked_seconds": lock_sec,
            },
        )
        if lock_sec > 0:
            return _too_many_requests_response(
                lock_sec,
                f"Conta ou origem bloqueada temporariamente após tentativas excessivas ({lock_sec}s).",
            )
        return Response(
            {"detail": "Matrícula/nome ou PIN incorretos."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if emp.approval_status == Employee.ApprovalStatus.PENDENTE:
        return Response(
            {
                "detail": "Seu cadastro está pendente de aprovação pelo gestor.",
                "approval_status": emp.approval_status,
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    if emp.approval_status == Employee.ApprovalStatus.BLOQUEADO:
        return Response(
            {
                "detail": "Acesso bloqueado. Procure o gestor da operação.",
                "approval_status": emp.approval_status,
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    reset_attempts(acct_key)
    session, raw_token = EmployeeSession.issue_for(emp, device)
    record_audit(emp, "EMPLOYEE_LOGIN", "Employee", emp.id, {"role": emp.role})
    return Response(
        {
            "token": raw_token,
            "expires_at": session.expires_at.isoformat(),
            "employee": EmployeeSerializer(emp).data,
        }
    )


@api_view(["GET"])
@permission_classes([IsApprovedEmployee])
def auth_me(request):
    return Response(
        {
            "employee": EmployeeSerializer(request.user).data,
            "expires_at": request.auth.expires_at.isoformat() if request.auth else None,
        }
    )


@api_view(["POST"])
@permission_classes([IsApprovedEmployee])
def auth_logout(request):
    if request.auth:
        request.auth.revoked_at = timezone.now()
        request.auth.save(update_fields=["revoked_at"])
    record_audit(request.user, "EMPLOYEE_LOGOUT", "Employee", request.user.id)
    return Response({"status": "logged_out"})


@api_view(["GET"])
@permission_classes([IsApprovedEmployee])
def auth_sessions_list(request):
    target_emp = request.user
    emp_id_param = request.query_params.get("employee")
    if emp_id_param:
        if request.user.role != Employee.Role.GESTOR and str(request.user.id) != str(emp_id_param):
            return Response(
                {"detail": "Você só pode visualizar suas próprias sessões."},
                status=status.HTTP_403_FORBIDDEN,
            )
        target_emp = get_object_or_404(Employee, pk=emp_id_param)

    sessions = EmployeeSession.objects.filter(employee=target_emp).order_by("-created_at")[:50]
    return Response(EmployeeSessionSerializer(sessions, many=True).data)


@api_view(["POST"])
@permission_classes([IsApprovedEmployee])
def auth_sessions_revoke_all(request):
    """Revoga todas as sessoes ativas do proprio usuario ou de um funcionario (Gestor)."""
    target_id = request.data.get("employee_id")
    if target_id and str(target_id) != str(request.user.id):
        if request.user.role != Employee.Role.GESTOR:
            return Response(
                {"detail": "Apenas o Gestor pode revogar sessões de terceiros."},
                status=status.HTTP_403_FORBIDDEN,
            )
        target_emp = get_object_or_404(Employee, pk=target_id)
    else:
        target_emp = request.user

    now = timezone.now()
    revoked_count = EmployeeSession.objects.filter(
        employee=target_emp, revoked_at__isnull=True
    ).update(revoked_at=now)
    record_audit(
        request.user,
        "SESSIONS_REVOKED",
        "Employee",
        target_emp.id,
        {"revoked_count": revoked_count},
    )
    return Response({"status": "revoked", "employee_id": target_emp.id, "revoked_count": revoked_count})


@api_view(["GET"])
@permission_classes([IsGestor])
def employees_list(request):
    return Response(EmployeeSerializer(Employee.objects.order_by("name"), many=True).data)


@api_view(["PATCH"])
@permission_classes([IsGestor])
def employee_update(request, pk: int):
    with transaction.atomic():
        emp = get_object_or_404(Employee.objects.select_for_update(), pk=pk)
        before = {
            "approval_status": emp.approval_status,
            "role": emp.role,
            "helper_photo_required": emp.helper_photo_required,
        }
        ser = EmployeeSerializer(emp, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        emp = ser.save()

        if emp.approval_status == Employee.ApprovalStatus.BLOQUEADO:
            emp.sessions.filter(revoked_at__isnull=True).update(revoked_at=timezone.now())

        record_audit(
            request.user,
            "EMPLOYEE_UPDATED",
            "Employee",
            emp.id,
            {
                "before": before,
                "after": {
                    "approval_status": emp.approval_status,
                    "role": emp.role,
                    "helper_photo_required": emp.helper_photo_required,
                },
            },
        )
    return Response(EmployeeSerializer(emp).data)


@api_view(["DELETE"])
@permission_classes([IsGestor])
def employee_delete(request, pk: int):
    """Gestor exclui acesso suspeito; com histórico, anonimiza e bloqueia preservando auditoria."""
    with transaction.atomic():
        emp = get_object_or_404(Employee.objects.select_for_update(), pk=pk)
        if emp.id == request.user.id or emp.role == Employee.Role.GESTOR:
            return Response({"detail": "Gestor não pode ser excluído por esta ação."}, status=status.HTTP_403_FORBIDDEN)
        revoked = emp.sessions.filter(revoked_at__isnull=True).update(revoked_at=timezone.now())
        has_history = emp.trips.exists()
        record_audit(request.user, "EMPLOYEE_ACCESS_DELETED", "Employee", emp.id, {"revoked_sessions": revoked, "anonymized": has_history, "role": emp.role})
        if has_history:
            emp.name = f"Usuário removido #{emp.id}"
            emp.approval_status = Employee.ApprovalStatus.BLOQUEADO
            emp.set_pin(secrets.token_hex(16))
            emp.save(update_fields=["name", "normalized_name", "approval_status", "pin_hash", "updated_at"])
            return Response({"status": "deleted", "employee_id": pk, "anonymized": True})
        emp.delete()
    return Response({"status": "deleted", "employee_id": pk, "anonymized": False})


@api_view(["PATCH", "DELETE"])
@permission_classes([IsGestor])
def employee_detail(request, pk: int):
    if request.method == "DELETE":
        return employee_delete(request._request, pk)
    return employee_update(request._request, pk)


@api_view(["POST"])
@permission_classes([IsGestor])
def employee_reset_pin(request, pk: int):
    pin = str(request.data.get("pin", ""))
    if not pin.isascii() or not pin.isdigit() or not 4 <= len(pin) <= 8 or len(set(pin))==1 or pin in {"1234","123456","12345678"}:
        return Response({"detail": "PIN deve ter 4 a 8 números."}, status=status.HTTP_400_BAD_REQUEST)
    with transaction.atomic():
        emp = get_object_or_404(Employee.objects.select_for_update(), pk=pk)
        if emp.role == Employee.Role.GESTOR or emp.id == request.user.id:
            return Response({"detail":"PIN de gestor não pode ser redefinido por esta ação."},status=status.HTTP_403_FORBIDDEN)
        if pin == str(emp.matricula):
            return Response({"detail":"PIN não pode ser a matrícula."},status=status.HTTP_400_BAD_REQUEST)
        emp.set_pin(pin)
        emp.save(update_fields=["pin_hash", "updated_at"])
        revoked = emp.sessions.filter(revoked_at__isnull=True).update(revoked_at=timezone.now())
        reset_attempts(f"acct:{emp.id}")
        record_audit(request.user, "EMPLOYEE_PIN_RESET", "Employee", emp.id, {"matricula": emp.matricula, "revoked_sessions": revoked})
    return Response({"status": "pin_reset", "employee": EmployeeSerializer(emp).data, "revoked_sessions": revoked})
