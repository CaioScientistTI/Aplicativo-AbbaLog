from django.core.management.base import BaseCommand, CommandError

from core.models import Employee
from core.services import record_audit


class Command(BaseCommand):
    help = "Cria ou atualiza o Gestor inicial aprovado com PIN com hash (nunca hardcoded)."

    def add_arguments(self, parser):
        parser.add_argument("--name", required=True, help="Nome completo do gestor")
        parser.add_argument("--pin", required=True, help="PIN numerico (4 a 8 digitos)")

    def handle(self, *args, **options):
        name = options["name"].strip()
        pin = options["pin"].strip()
        if not pin.isdigit() or not (4 <= len(pin) <= 8):
            raise CommandError("O PIN deve conter entre 4 e 8 dígitos numéricos.")

        norm = Employee.normalize_name(name)
        emp = Employee.objects.filter(normalized_name=norm).first()
        if emp:
            emp.name = name
            emp.role = Employee.Role.GESTOR
            emp.approval_status = Employee.ApprovalStatus.APROVADO
            emp.set_pin(pin)
            emp.save()
            action = "GESTOR_UPDATED"
        else:
            emp = Employee(
                name=name,
                role=Employee.Role.GESTOR,
                approval_status=Employee.ApprovalStatus.APROVADO,
            )
            emp.set_pin(pin)
            emp.save()
            action = "GESTOR_BOOTSTRAPPED"

        record_audit(emp, action, "Employee", emp.id, {"role": emp.role})
        self.stdout.write(
            self.style.SUCCESS(f"Gestor '{emp.name}' (id={emp.id}) pronto e aprovado.")
        )
