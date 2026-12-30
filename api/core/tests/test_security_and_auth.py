from __future__ import annotations

from django.core.management import call_command
from django.test import TestCase, override_settings

from core.models import AuditLog, Employee, GestorBootstrapRecord
from .helpers import (
    BOOTSTRAP_TEST_SECRET,
    auth_headers,
    bootstrap_test_gestor,
    register_approve_and_login_employee,
)


class SecurityAndAuthTests(TestCase):
    def test_public_register_blocks_gestor_role(self):
        res = self.client.post(
            "/api/v1/auth/register/",
            {"name": "Invasor Gestor", "role": "GESTOR", "pin": "9999"},
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 403)
        self.assertFalse(Employee.objects.filter(role=Employee.Role.GESTOR).exists())

    def test_public_register_auto_approves_common_role_and_logs_in(self):
        res = self.client.post("/api/v1/auth/register/", {"name":"Novo Motorista","role":"MOTORISTA","pin":"1357"}, content_type="application/json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["employee"]["approval_status"], "APROVADO")
        self.assertIn("token", res.json())
        self.assertEqual(self.client.get("/api/v1/auth/me/", **auth_headers(res.json()["token"])).status_code, 200)
        self.assertTrue(AuditLog.objects.filter(action="EMPLOYEE_REGISTERED_AUTO_APPROVED").exists())

    @override_settings(REGISTER_RATE_LIMIT_MAX=2)
    def test_public_register_rate_limit(self):
        for i in range(2):
            self.assertEqual(self.client.post("/api/v1/auth/register/", {"name":f"Pessoa {i}","role":"AJUDANTE","pin":"1357"}, content_type="application/json").status_code, 201)
        blocked = self.client.post("/api/v1/auth/register/", {"name":"Pessoa Extra","role":"AJUDANTE","pin":"1357"}, content_type="application/json")
        self.assertEqual(blocked.status_code, 429)

    def test_gestor_can_delete_suspect_access_and_revoke_sessions(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        reg = self.client.post("/api/v1/auth/register/", {"name":"Suspeito Teste","role":"ESCRITORIO","pin":"1357"}, content_type="application/json").json()
        denied = self.client.delete(f"/api/v1/employees/{reg['employee']['id']}/", **auth_headers(reg["token"]))
        self.assertEqual(denied.status_code, 403)
        deleted = self.client.delete(f"/api/v1/employees/{reg['employee']['id']}/", **auth_headers(gestor_token))
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(Employee.objects.filter(pk=reg["employee"]["id"]).exists())
        self.assertEqual(self.client.get("/api/v1/auth/me/", **auth_headers(reg["token"])).status_code, 401)
        self.assertTrue(AuditLog.objects.filter(action="EMPLOYEE_ACCESS_DELETED").exists())

    def test_bootstrap_gestor_requires_secret_is_one_time_and_audited(self):
        # 1. Sem GESTOR_BOOTSTRAP_CODE configurado -> 403
        with override_settings(GESTOR_BOOTSTRAP_CODE=""):
            r_disabled = self.client.post(
                "/api/v1/auth/bootstrap-gestor/",
                {"name": "Gestor A", "pin": "1234", "bootstrap_code": "qualquer-codigo"},
                content_type="application/json",
            )
            self.assertEqual(r_disabled.status_code, 403)

        # 2. Codigo errado -> 403 + registra auditoria
        with override_settings(GESTOR_BOOTSTRAP_CODE=BOOTSTRAP_TEST_SECRET):
            r_bad = self.client.post(
                "/api/v1/auth/bootstrap-gestor/",
                {"name": "Gestor A", "pin": "1234", "bootstrap_code": "CODIGO-ERRADO-999"},
                content_type="application/json",
            )
            self.assertEqual(r_bad.status_code, 403)
            self.assertTrue(AuditLog.objects.filter(action="GESTOR_BOOTSTRAP_FAILED").exists())

            # 3. Codigo correto -> 201 + registro singleton + auditoria
            r_ok = self.client.post(
                "/api/v1/auth/bootstrap-gestor/",
                {"name": "Gestor Oficial", "pin": "1234", "bootstrap_code": BOOTSTRAP_TEST_SECRET},
                content_type="application/json",
            )
            self.assertEqual(r_ok.status_code, 201)
            self.assertEqual(GestorBootstrapRecord.objects.count(), 1)
            self.assertTrue(AuditLog.objects.filter(action="GESTOR_BOOTSTRAPPED").exists())

            # 4. Segunda tentativa (uso unico / corrida) -> 409 Conflict
            r_second = self.client.post(
                "/api/v1/auth/bootstrap-gestor/",
                {"name": "Segundo Gestor", "pin": "5678", "bootstrap_code": BOOTSTRAP_TEST_SECRET},
                content_type="application/json",
            )
            self.assertEqual(r_second.status_code, 409)

    def test_cli_bootstrap_gestor_creates_approved_gestor_with_hashed_pin(self):
        call_command("bootstrap_gestor", name="Marcelo Admin", pin="8520")
        emp = Employee.objects.get(normalized_name="marcelo admin")
        self.assertEqual(emp.role, Employee.Role.GESTOR)
        self.assertEqual(emp.approval_status, Employee.ApprovalStatus.APROVADO)
        self.assertNotEqual(emp.pin_hash, "8520")
        self.assertTrue(emp.verify_pin("8520"))
        self.assertEqual(GestorBootstrapRecord.objects.count(), 1)

    @override_settings(LOGIN_MAX_ATTEMPTS_ACCOUNT=5, LOGIN_MAX_ATTEMPTS_ORIGIN=12)
    def test_pin_login_rate_limiting_and_progressive_lockout(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        register_approve_and_login_employee(
            self.client, gestor_token, name="Carlos Motorista", role="MOTORISTA", pin="2468"
        )

        # 4 tentativas invalidas -> 401
        for _ in range(4):
            r = self.client.post(
                "/api/v1/auth/login/",
                {"name": "Carlos Motorista", "pin": "0000"},
                content_type="application/json",
            )
            self.assertEqual(r.status_code, 401)

        # 5a tentativa invalida -> 429 Too Many Requests + Retry-After + auditoria
        r5 = self.client.post(
            "/api/v1/auth/login/",
            {"name": "Carlos Motorista", "pin": "0000"},
            content_type="application/json",
        )
        self.assertEqual(r5.status_code, 429)
        self.assertIn("Retry-After", r5)
        self.assertTrue(AuditLog.objects.filter(action="LOGIN_LOCKED_SUSPICIOUS").exists())

        # Mesmo com PIN correto durante o bloqueio, continua bloqueado (429)
        r_blocked = self.client.post(
            "/api/v1/auth/login/",
            {"name": "Carlos Motorista", "pin": "2468"},
            content_type="application/json",
        )
        self.assertEqual(r_blocked.status_code, 429)

    def test_session_listing_and_global_revocation(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        emp, tok1 = register_approve_and_login_employee(
            self.client, gestor_token, name="Ana Escritorio", role="ESCRITORIO", pin="7788"
        )
        # Segunda sessao para o mesmo usuario
        login2 = self.client.post(
            "/api/v1/auth/login/",
            {"name": "Ana Escritorio", "pin": "7788", "device_info": "iPhone Safari"},
            content_type="application/json",
        )
        tok2 = login2.json()["token"]

        list_res = self.client.get("/api/v1/auth/sessions/", **auth_headers(tok1))
        self.assertEqual(list_res.status_code, 200)
        self.assertEqual(len(list_res.json()), 3)

        # Motorista/escritorio nao pode revogar sessao de terceiros
        forbid = self.client.post(
            "/api/v1/auth/sessions/revoke-all/",
            {"employee_id": emp["id"] - 1},
            content_type="application/json",
            **auth_headers(tok1),
        )
        self.assertEqual(forbid.status_code, 403)

        # Revoga todas as proprias sessoes
        rev = self.client.post(
            "/api/v1/auth/sessions/revoke-all/",
            {},
            content_type="application/json",
            **auth_headers(tok1),
        )
        self.assertEqual(rev.status_code, 200)
        self.assertEqual(rev.json()["revoked_count"], 3)

        # Ambos os tokens deixam de funcionar imediatamente
        self.assertEqual(self.client.get("/api/v1/auth/me/", **auth_headers(tok1)).status_code, 401)
        self.assertEqual(self.client.get("/api/v1/auth/me/", **auth_headers(tok2)).status_code, 401)

    def test_role_isolation_and_cross_employee_trip_protection(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        _, drv_a_token = register_approve_and_login_employee(
            self.client, gestor_token, name="Motorista A", role="MOTORISTA", pin="2468"
        )
        _, drv_b_token = register_approve_and_login_employee(
            self.client, gestor_token, name="Motorista B", role="MOTORISTA", pin="9753"
        )

        # Usuario comum nao pode criar veiculo, tarifa, regiao ou ler leads/funcionarios
        self.assertEqual(
            self.client.post(
                "/api/v1/vehicles/",
                {"plate": "BAD1A23", "model": "Fake", "body_type": "BAU", "axles": 2},
                content_type="application/json",
                **auth_headers(drv_a_token),
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/api/v1/leads/", **auth_headers(drv_a_token)).status_code, 403
        )
        self.assertEqual(
            self.client.get("/api/v1/employees/", **auth_headers(drv_a_token)).status_code, 403
        )

        # Gestor cria veiculo e Motorista A inicia viagem
        veh = self.client.post(
            "/api/v1/vehicles/",
            {"plate": "ISO1A23", "model": "Scania", "body_type": "SIDER", "axles": 3},
            content_type="application/json",
            **auth_headers(gestor_token),
        ).json()
        trip = self.client.post(
            "/api/v1/trips/",
            {"vehicle": veh["id"], "gps_consent_confirmed": True},
            content_type="application/json",
            **auth_headers(drv_a_token),
        ).json()

        # Motorista B NAO enxerga viagem de A e recebe 403 ao tentar adicionar GPS ou encerrar
        list_b = self.client.get("/api/v1/trips/", **auth_headers(drv_b_token)).json()
        self.assertEqual(list_b, [])

        self.assertEqual(
            self.client.post(
                f"/api/v1/trips/{trip['id']}/gps/",
                {"lat": -22.9, "lng": -47.0},
                content_type="application/json",
                **auth_headers(drv_b_token),
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                f"/api/v1/trips/{trip['id']}/stop/",
                {"client_sync_id": "hijack-stop"},
                content_type="application/json",
                **auth_headers(drv_b_token),
            ).status_code,
            403,
        )

class MatriculaTests(TestCase):
    def test_register_generates_matricula_and_login_by_matricula_or_name(self):
        res=self.client.post("/api/v1/auth/register/",{"name":"Matricula Teste","role":"MOTORISTA","pin":"2468"},content_type="application/json")
        self.assertEqual(res.status_code,201); mat=res.json()["employee"]["matricula"]; self.assertGreaterEqual(mat,1001)
        self.assertEqual(self.client.post("/api/v1/auth/login/",{"identifier":str(mat),"pin":"2468"},content_type="application/json").status_code,200)
        self.assertEqual(self.client.post("/api/v1/auth/login/",{"name":"Matricula Teste","pin":"2468"},content_type="application/json").status_code,200)
    def test_gestor_resets_pin_and_revokes(self):
        _,gt=bootstrap_test_gestor(self.client)
        reg=self.client.post("/api/v1/auth/register/",{"name":"Reset Teste","role":"AJUDANTE","pin":"2468"},content_type="application/json").json()
        out=self.client.post(f"/api/v1/employees/{reg['employee']['id']}/reset-pin/",{"pin":"9753"},content_type="application/json",**auth_headers(gt))
        self.assertEqual(out.status_code,200)
        self.assertEqual(self.client.get("/api/v1/auth/me/",**auth_headers(reg["token"])).status_code,401)
        self.assertEqual(self.client.post("/api/v1/auth/login/",{"identifier":str(reg["employee"]["matricula"]),"pin":"9753"},content_type="application/json").status_code,200)

    def test_public_lead_post_returns_no_store_header(self):
        resp = self.client.post(
            "/api/v1/leads/",
            {
                "service": "transporte-de-cargas",
                "origin": "Campinas / SP",
                "destination": "Curitiba / PR",
                "cargo_type": "4 paletes",
                "contact_name": "Cliente Teste",
                "whatsapp": "(19) 99168-9800",
                "summary_text": "Resumo teste",
            },
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(resp.headers.get("Cache-Control"), "no-store")

    def test_anonymized_deleted_employee_does_not_receive_fixed_zero_pin(self):
        _, gt = bootstrap_test_gestor(self.client)
        reg = self.client.post(
            "/api/v1/auth/register/",
            {"name": "Exclusao Anonimizada", "role": "AJUDANTE", "pin": "4826"},
            content_type="application/json",
        ).json()
        emp_id = reg["employee"]["id"]
        # Cria uma viagem para acionar o caminho de anonimizacao com historico
        self.client.post(
            "/api/v1/trips/",
            {"client_sync_id": "sync-del-anon-1", "service_description": "Apoio"},
            content_type="application/json",
            **auth_headers(reg["token"]),
        )
        del_resp = self.client.delete(
            f"/api/v1/employees/{emp_id}/",
            **auth_headers(gt),
        )
        self.assertEqual(del_resp.status_code, 200)
        self.assertTrue(del_resp.json()["anonymized"])
        emp = Employee.objects.get(pk=emp_id)
        self.assertFalse(emp.verify_pin("00000000"))
        self.assertFalse(emp.verify_pin("4826"))

