from __future__ import annotations

from datetime import timedelta

from django.test import TestCase, override_settings
from django.utils import timezone

from core.models import Lead
from .helpers import (
    auth_headers,
    bootstrap_test_gestor,
    register_approve_and_login_employee,
)


class CrmHealthAndReportsTests(TestCase):
    def test_health_reflects_gestor_and_persistence_state(self):
        r1 = self.client.get("/api/v1/health/")
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json()["status"], "ok")
        self.assertFalse(r1.json()["has_gestor"])
        self.assertFalse(r1.json()["production_ready"])

        bootstrap_test_gestor(self.client)
        r2 = self.client.get("/api/v1/health/")
        self.assertEqual(r2.status_code, 200)
        self.assertTrue(r2.json()["has_gestor"])
        self.assertTrue(r2.json()["production_ready"])

    @override_settings(LEAD_RATE_LIMIT_MAX=3)
    def test_lead_deduplication_anti_spam_and_offline_conversion(self):
        _, gestor_token = bootstrap_test_gestor(self.client)

        payload = {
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
        }
        r1 = self.client.post("/api/v1/leads/", payload, content_type="application/json")
        self.assertEqual(r1.status_code, 201)
        lead_id = r1.json()["id"]

        # Envio duplicado na janela de 2 min retorna 200 sem duplicar lead
        r_dup = self.client.post("/api/v1/leads/", payload, content_type="application/json")
        self.assertEqual(r_dup.status_code, 200)
        self.assertEqual(r_dup.json()["id"], lead_id)
        self.assertEqual(Lead.objects.count(), 1)

        # Mais envios ate estourar anti-spam -> 429
        r3 = self.client.post(
            "/api/v1/leads/",
            {**payload, "destination": "Santos / SP"},
            content_type="application/json",
        )
        self.assertEqual(r3.status_code, 201)
        r4 = self.client.post(
            "/api/v1/leads/",
            {**payload, "destination": "Belo Horizonte / MG"},
            content_type="application/json",
        )
        self.assertEqual(r4.status_code, 429)

        # GET leads sem auth e bloqueado
        self.assertIn(self.client.get("/api/v1/leads/").status_code, (401, 403))

        # Qualificacao dispara payload offline lead_qualified
        patch_res = self.client.patch(
            f"/api/v1/leads/{lead_id}/",
            {"stage": "qualificado"},
            content_type="application/json",
            **auth_headers(gestor_token),
        )
        self.assertEqual(patch_res.status_code, 200)
        lead = Lead.objects.get(pk=lead_id)
        self.assertEqual(lead.offline_conversion_payload["event_name"], "lead_qualified")
        self.assertEqual(lead.offline_conversion_payload["gclid"], "GCLID_TEST_98765")

        # CSV de conversoes offline
        csv_res = self.client.get(
            "/api/v1/leads/offline-conversions.csv", **auth_headers(gestor_token)
        )
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("GCLID_TEST_98765", csv_res.content.decode("utf-8"))

        # Marcar perdido sem motivo retorna 400
        bad_lost = self.client.patch(
            f"/api/v1/leads/{lead_id}/",
            {"stage": "perdido", "loss_reason": ""},
            content_type="application/json",
            **auth_headers(gestor_token),
        )
        self.assertEqual(bad_lost.status_code, 400)

    def test_cost_reports_json_csv_and_pdf(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        _, driver_token = register_approve_and_login_employee(
            self.client, gestor_token, name="Driver Report", role="MOTORISTA", pin="1357"
        )
        veh = self.client.post(
            "/api/v1/vehicles/",
            {"plate": "REP1A23", "model": "Scania", "body_type": "SIDER", "axles": 3},
            content_type="application/json",
            **auth_headers(gestor_token),
        ).json()
        self.client.post(
            "/api/v1/tariffs/",
            {"axles": 3, "cost_per_km": "5.00"},
            content_type="application/json",
            **auth_headers(gestor_token),
        )
        reg = self.client.post(
            "/api/v1/regions/",
            {"name": "Sul", "region_factor": "1.200"},
            content_type="application/json",
            **auth_headers(gestor_token),
        ).json()

        t0 = timezone.now() - timedelta(minutes=20)
        trip_id = self.client.post(
            "/api/v1/trips/",
            {
                "vehicle": veh["id"],
                "region": reg["id"],
                "gps_consent_confirmed": True,
                "started_at": t0.isoformat(),
            },
            content_type="application/json",
            **auth_headers(driver_token),
        ).json()["id"]
        self.client.post(
            f"/api/v1/trips/{trip_id}/stop/",
            {"client_sync_id": "rep-stop-1", "manual_distance_km": "100.00"},
            content_type="application/json",
            **auth_headers(driver_token),
        )

        rep_json = self.client.get("/api/v1/reports/costs/", **auth_headers(gestor_token))
        self.assertEqual(rep_json.status_code, 200)
        self.assertEqual(rep_json.json()["total_cost"], "600.00")

        rep_csv = self.client.get(
            "/api/v1/reports/costs/?export=csv", **auth_headers(gestor_token)
        )
        self.assertEqual(rep_csv.status_code, 200)
        self.assertIn("600.00", rep_csv.content.decode("utf-8"))

        rep_pdf = self.client.get(
            "/api/v1/reports/costs/?export=pdf", **auth_headers(gestor_token)
        )
        self.assertEqual(rep_pdf.status_code, 200)
        self.assertTrue(rep_pdf.content.startswith(b"%PDF"))
