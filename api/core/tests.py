from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone

from core.models import Alert, AuditLog, Employee, Lead, Trip
from core.services import calculate_trip_cost


class AbbaLogBackendTests(TestCase):
    def _register_and_login_gestor(self) -> tuple[dict, str]:
        res = self.client.post(
            "/api/v1/auth/register/",
            {"name": "Gestor Teste", "role": "GESTOR", "pin": "1234"},
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 201)
        data = res.json()
        return data["employee"], data["token"]

    def _auth_headers(self, token: str) -> dict:
        return {"HTTP_AUTHORIZATION": f"Bearer {token}"}

    def test_health_ok(self):
        r = self.client.get("/api/v1/health/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "ok")

    def test_cost_formula_matches_manual_calculation(self):
        # Exemplo calculado a mao: 125.50 km * R$ 4.80/km * fator 1.15 = 692.76
        cost = calculate_trip_cost(
            Decimal("125.50"), Decimal("4.80"), Decimal("1.150")
        )
        self.assertEqual(cost, Decimal("692.76"))

    def test_lead_creation_utm_gclid_and_offline_qualification(self):
        _, gestor_token = self._register_and_login_gestor()

        create_res = self.client.post(
            "/api/v1/leads/",
            {
                "service": "transporte-de-cargas",
                "origin": "Campinas / SP",
                "destination": "Curitiba / PR",
                "cargo_type": "Carga paletizada",
                "weight": "2500 kg",
                "volume": "6 paletes",
                "contact_name": "Empresa Exemplo",
                "whatsapp": "(19) 99999-0001",
                "gclid": "GCLID_TEST_98765",
                "utm_source": "google",
                "utm_medium": "cpc",
                "utm_campaign": "frete_campinas",
            },
            content_type="application/json",
        )
        self.assertEqual(create_res.status_code, 201)
        lead_id = create_res.json()["id"]

        # Sem auth, GET leads e bloqueado
        unauth_list = self.client.get("/api/v1/leads/")
        self.assertIn(unauth_list.status_code, (401, 403))

        # Gestor marca como qualificado -> dispara payload de conversao offline
        patch_res = self.client.patch(
            f"/api/v1/leads/{lead_id}/",
            {"stage": "qualificado"},
            content_type="application/json",
            **self._auth_headers(gestor_token),
        )
        self.assertEqual(patch_res.status_code, 200)
        lead = Lead.objects.get(pk=lead_id)
        self.assertIsNotNone(lead.qualified_at)
        self.assertEqual(lead.offline_conversion_payload["event_name"], "lead_qualified")
        self.assertEqual(lead.offline_conversion_payload["gclid"], "GCLID_TEST_98765")

        # Exportacao CSV de conversoes offline
        csv_res = self.client.get(
            "/api/v1/leads/offline-conversions.csv",
            **self._auth_headers(gestor_token),
        )
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("GCLID_TEST_98765", csv_res.content.decode("utf-8"))

        # Marcar perdido sem motivo retorna 400
        bad_lost = self.client.patch(
            f"/api/v1/leads/{lead_id}/",
            {"stage": "perdido", "loss_reason": ""},
            content_type="application/json",
            **self._auth_headers(gestor_token),
        )
        self.assertEqual(bad_lost.status_code, 400)

    def test_pin_hash_approval_role_permissions_trip_alerts_and_reports(self):
        _, gestor_token = self._register_and_login_gestor()

        # 1. Motorista se cadastra -> PIN com hash, nasce PENDENTE
        reg_driver = self.client.post(
            "/api/v1/auth/register/",
            {"name": "Motorista Teste", "role": "MOTORISTA", "pin": "4321"},
            content_type="application/json",
        )
        self.assertEqual(reg_driver.status_code, 201)
        driver_id = reg_driver.json()["employee"]["id"]
        driver_obj = Employee.objects.get(pk=driver_id)
        self.assertNotEqual(driver_obj.pin_hash, "4321")
        self.assertTrue(driver_obj.verify_pin("4321"))
        self.assertEqual(driver_obj.approval_status, Employee.ApprovalStatus.PENDENTE)

        # Login antes da aprovacao e negado (403)
        denied_login = self.client.post(
            "/api/v1/auth/login/",
            {"name": "Motorista Teste", "pin": "4321"},
            content_type="application/json",
        )
        self.assertEqual(denied_login.status_code, 403)

        # Gestor aprova motorista
        approve_res = self.client.patch(
            f"/api/v1/employees/{driver_id}/",
            {"approval_status": "APROVADO"},
            content_type="application/json",
            **self._auth_headers(gestor_token),
        )
        self.assertEqual(approve_res.status_code, 200)

        login_driver = self.client.post(
            "/api/v1/auth/login/",
            {"name": "Motorista Teste", "pin": "4321"},
            content_type="application/json",
        )
        self.assertEqual(login_driver.status_code, 200)
        driver_token = login_driver.json()["token"]

        # Permissao por papel no backend: motorista nao pode acessar painel do gestor
        self.assertEqual(
            self.client.get("/api/v1/leads/", **self._auth_headers(driver_token)).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/api/v1/employees/", **self._auth_headers(driver_token)).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/api/v1/reports/costs/", **self._auth_headers(driver_token)).status_code,
            403,
        )

        # 2. Gestor cadastra veiculo, tarifa por eixo e regiao/cerca virtual
        veh_res = self.client.post(
            "/api/v1/vehicles/",
            {"plate": "TST1A23", "model": "VW Constellation", "body_type": "BAU", "axles": 3},
            content_type="application/json",
            **self._auth_headers(gestor_token),
        )
        self.assertEqual(veh_res.status_code, 201)
        veh_id = veh_res.json()["id"]

        tariff_res = self.client.post(
            "/api/v1/tariffs/",
            {"axles": 3, "cost_per_km": "5.00"},
            content_type="application/json",
            **self._auth_headers(gestor_token),
        )
        self.assertEqual(tariff_res.status_code, 201)

        region_res = self.client.post(
            "/api/v1/regions/",
            {
                "name": "RMC Campinas",
                "region_factor": "1.200",
                "center_lat": -22.9056,
                "center_lng": -47.0608,
                "radius_km": 30.0,
            },
            content_type="application/json",
            **self._auth_headers(gestor_token),
        )
        self.assertEqual(region_res.status_code, 201)
        region_id = region_res.json()["id"]

        # 3. Motorista inicia jornada com ciencia LGPD + idempotencia offline
        t0 = timezone.now() - timedelta(minutes=30)
        start_payload = {
            "client_sync_id": "offline-trip-001",
            "vehicle": veh_id,
            "region": region_id,
            "customer_name": "Cliente Teste B2B",
            "destination_label": "Jundiaí / SP",
            "gps_consent_confirmed": True,
            "started_at": t0.isoformat(),
            "start_lat": -22.9056,
            "start_lng": -47.0608,
            "selfie_data_url": "data:image/png;base64,iVBORw0KGgo=",
        }
        start_res = self.client.post(
            "/api/v1/trips/",
            start_payload,
            content_type="application/json",
            **self._auth_headers(driver_token),
        )
        self.assertEqual(start_res.status_code, 201)
        trip_id = start_res.json()["id"]

        # Reenvio offline com mesmo client_sync_id nao duplica!
        dup_res = self.client.post(
            "/api/v1/trips/",
            start_payload,
            content_type="application/json",
            **self._auth_headers(driver_token),
        )
        self.assertEqual(dup_res.status_code, 200)
        self.assertEqual(dup_res.json()["id"], trip_id)
        self.assertEqual(Trip.objects.count(), 1)

        # 4. Ponto GPS fora da cerca (Jundiai ~40 km de Campinas) + suspeita mock
        gps_res = self.client.post(
            f"/api/v1/trips/{trip_id}/gps/",
            {
                "client_sync_id": "offline-gps-001",
                "recorded_at": (t0 + timedelta(minutes=25)).isoformat(),
                "lat": -23.1857,
                "lng": -46.8978,
                "accuracy_m": 15,
                "is_mock_suspected": True,
            },
            content_type="application/json",
            **self._auth_headers(driver_token),
        )
        self.assertEqual(gps_res.status_code, 201)
        alert_types = {a["alert_type"] for a in gps_res.json()["alerts_created"]}
        self.assertIn(Alert.AlertType.FORA_DA_REGIAO, alert_types)
        self.assertIn(Alert.AlertType.SUSPEITA_LOCALIZACAO_FALSA, alert_types)

        # 5. Encerra jornada com distancia manual controlada (100.00 km -> 100 * 5.00 * 1.20 = 600.00)
        stop_res = self.client.post(
            f"/api/v1/trips/{trip_id}/stop/",
            {"manual_distance_km": "100.00", "occurrences": "Entrega concluída"},
            content_type="application/json",
            **self._auth_headers(driver_token),
        )
        self.assertEqual(stop_res.status_code, 200)
        self.assertEqual(stop_res.json()["calculated_cost"], "600.00")

        # 6. Gestor consulta relatorios JSON, CSV e PDF conferindo R$ 600.00
        rep_json = self.client.get("/api/v1/reports/costs/", **self._auth_headers(gestor_token))
        self.assertEqual(rep_json.status_code, 200)
        self.assertEqual(rep_json.json()["total_cost"], "600.00")

        rep_csv = self.client.get("/api/v1/reports/costs/?export=csv", **self._auth_headers(gestor_token))
        self.assertEqual(rep_csv.status_code, 200)
        self.assertIn("600.00", rep_csv.content.decode("utf-8"))

        rep_pdf = self.client.get("/api/v1/reports/costs/?export=pdf", **self._auth_headers(gestor_token))
        self.assertEqual(rep_pdf.status_code, 200)
        self.assertTrue(rep_pdf.content.startswith(b"%PDF"))

        # Auditoria registrada
        self.assertTrue(AuditLog.objects.filter(action="TRIP_STOPPED").exists())
