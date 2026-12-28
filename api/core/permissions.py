from rest_framework.permissions import BasePermission

from .models import Employee


class IsApprovedEmployee(BasePermission):
    message = "Autenticação obrigatória com funcionário aprovado."

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        return (
            isinstance(user, Employee)
            and user.approval_status == Employee.ApprovalStatus.APROVADO
        )


class IsGestor(BasePermission):
    message = "Acesso restrito ao perfil Gestor."

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        return (
            isinstance(user, Employee)
            and user.approval_status == Employee.ApprovalStatus.APROVADO
            and user.role == Employee.Role.GESTOR
        )
