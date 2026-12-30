from __future__ import annotations

from django.test import TestCase

from core.models import AuditLog, Lead
from core.services.privacy import mask_phone, redact_phone_numbers
from .helpers import (
    auth_headers,
    bootstrap_test_gestor,
    register_approve_and_login_employee,
)

LEAD_PHONE = "(19) 98765-4321"


class PiiMaskingAndLineageTests(TestCase):
    def _create_lead(self):
        res = self.client.post(
            "/api/v1/leads/",
            {
                "service": "transporte-de-cargas",
                "origin": "Campinas / SP",
                "destination": "Santos / SP",
                "cargo_type": "Carga paletizada",
                "contact_name": "Empresa Exemplo",
                "whatsapp": LEAD_PHONE,
                "summary_text": f"Contato: Empresa Exemplo — {LEAD_PHONE}",
            },
            content_type="application/json",
        )
        assert res.status_code == 201, res.content
        return res.json()["id"]

    def test_mask_and_redact_helpers(self):
        self.assertEqual(mask_phone(LEAD_PHONE), "•• •••••-4321")
        self.assertEqual(mask_phone("123"), "Telefone protegido")
        self.assertNotIn("98765", redact_phone_numbers(f"tel {LEAD_PHONE}", LEAD_PHONE))
        self.assertNotIn("98765", redact_phone_numbers("tel 19987654321"))

    def test_gestor_list_and_detail_never_return_full_phone(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        lead_id = self._create_lead()
        Lead.objects.filter(pk=lead_id).update(notes=f"ligar {LEAD_PHONE}")

        for url in ("/api/v1/leads/", f"/api/v1/leads/{lead_id}/"):
            res = self.client.get(url, **auth_headers(gestor_token))
            self.assertEqual(res.status_code, 200)
            body = res.content.decode("utf-8")
            self.assertNotIn("98765", body, url)
            self.assertIn("•••••-4321", body, url)

        # PATCH de estágio continua funcionando sem reexpor o número.
        patch = self.client.patch(
            f"/api/v1/leads/{lead_id}/",
            {"stage": "contatado"},
            content_type="application/json",
            **auth_headers(gestor_token),
        )
        self.assertEqual(patch.status_code, 200)
        self.assertNotIn("98765", patch.content.decode("utf-8"))

    def test_reveal_contact_is_gestor_only_and_audited_without_phone(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        _, driver_token = register_approve_and_login_employee(
            self.client, gestor_token, name="Motorista PII", pin="2468"
        )
        lead_id = self._create_lead()
        url = f"/api/v1/leads/{lead_id}/reveal-contact/"

        self.assertIn(self.client.post(url, {}, content_type="application/json").status_code, (401, 403))
        denied = self.client.post(url, {}, content_type="application/json", **auth_headers(driver_token))
        self.assertIn(denied.status_code, (401, 403))
        self.assertEqual(self.client.get(url, **auth_headers(gestor_token)).status_code, 405)

        ok = self.client.post(
            url, {"purpose": "contato comercial"}, content_type="application/json",
            **auth_headers(gestor_token),
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["whatsapp"], LEAD_PHONE)
        self.assertEqual(ok.headers.get("Cache-Control"), "no-store")

        log = AuditLog.objects.get(action="LEAD_CONTACT_REVEALED", entity_id=str(lead_id))
        self.assertNotIn("98765", str(log.changes))
        self.assertEqual(log.changes["whatsapp_masked"], "•• •••••-4321")

    def test_bi_reports_declare_lineage_period_and_freshness(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        for url in ("/api/v1/reports/costs/", "/api/v1/reports/route-intelligence/"):
            res = self.client.get(url, **auth_headers(gestor_token))
            self.assertEqual(res.status_code, 200, url)
            lineage = res.json()["data_lineage"]
            self.assertIn("source", lineage)
            self.assertIn("period", lineage)
            self.assertIn("generated_at", lineage["freshness"])
            self.assertIn("lineage", lineage)
