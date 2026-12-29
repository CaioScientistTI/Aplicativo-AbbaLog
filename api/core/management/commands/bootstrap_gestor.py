from django.core.management.base import BaseCommand, CommandError
from rest_framework.exceptions import ValidationError

from core.services import bootstrap_initial_gestor


class Command(BaseCommand):
    help = "Cria ou atualiza o Gestor inicial aprovado com PIN com hash (nunca hardcoded)."

    def add_arguments(self, parser):
        parser.add_argument("--name", required=True, help="Nome completo do gestor")
        parser.add_argument("--pin", required=True, help="PIN numerico (4 a 8 digitos)")

    def handle(self, *args, **options):
        try:
            emp, _, _ = bootstrap_initial_gestor(
                name=options["name"],
                pin=options["pin"],
                method="cli",
            )
        except ValidationError as exc:
            raise CommandError(str(exc.detail)) from exc

        self.stdout.write(
            self.style.SUCCESS(f"Gestor '{emp.name}' (id={emp.id}) pronto e aprovado.")
        )
