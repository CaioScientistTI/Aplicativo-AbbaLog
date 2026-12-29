from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import Employee, EmployeeSession


class EmployeeTokenAuthentication(BaseAuthentication):
    keyword = "Bearer"

    def authenticate(self, request):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith(f"{self.keyword} "):
            return None

        raw_token = auth_header[len(self.keyword) + 1 :].strip()
        if not raw_token:
            return None

        token_hash = EmployeeSession.hash_token(raw_token)
        session = (
            EmployeeSession.objects.select_related("employee")
            .filter(token_hash=token_hash)
            .first()
        )
        if not session or not session.is_active:
            raise AuthenticationFailed("Sessão inválida ou expirada. Faça login novamente.")

        employee = session.employee
        if employee.approval_status != Employee.ApprovalStatus.APROVADO:
            raise AuthenticationFailed(
                "Seu cadastro ainda não está aprovado pelo gestor."
            )

        return (employee, session)

    def authenticate_header(self, request):
        return self.keyword
