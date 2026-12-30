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

    def test_redact_standalone_nine_digit_mobile(self):
        for text in ("liga 98765-4321", "liga 987654321", "liga 9 8765 4321"):
            self.assertNotIn("98765", redact_phone_numbers(text), text)
        # ID longo não é fatiado como telefone.
        self.assertIn("123456789012", redact_phone_numbers("pedido 123456789012"))

    def test_reveal_purpose_free_text_never_reaches_audit(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        lead_id = self._create_lead()
        ok = self.client.post(
            f"/api/v1/leads/{lead_id}/reveal-contact/",
            {"purpose": f"liga {LEAD_PHONE} CPF 123.456.789-00"},
            content_type="application/json",
            **auth_headers(gestor_token),
        )
        self.assertEqual(ok.status_code, 200)
        log = AuditLog.objects.get(action="LEAD_CONTACT_REVEALED", entity_id=str(lead_id))
        self.assertEqual(log.changes["purpose"], "contato_comercial")
        self.assertNotIn("98765", str(log.changes))
        self.assertNotIn("123.456", str(log.changes))

    def test_whatsapp_read_only_and_notes_redacted_on_write(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        lead_id = self._create_lead()
        patch = self.client.patch(
            f"/api/v1/leads/{lead_id}/",
            {"whatsapp": "•• •••••-4321", "notes": "retornar 98765-4321"},
            content_type="application/json",
            **auth_headers(gestor_token),
        )
        self.assertEqual(patch.status_code, 200)
        lead = Lead.objects.get(pk=lead_id)
        self.assertEqual(lead.whatsapp, LEAD_PHONE)
        self.assertNotIn("98765", lead.notes)

    def test_qualified_audit_has_no_phone_hash_and_kpis_total(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        lead_id = self._create_lead()
        patch = self.client.patch(
            f"/api/v1/leads/{lead_id}/",
            {"stage": "qualificado"},
            content_type="application/json",
            **auth_headers(gestor_token),
        )
        self.assertEqual(patch.status_code, 200)
        log = AuditLog.objects.get(
            action="LEAD_QUALIFIED_OFFLINE_CONVERSION", entity_id=str(lead_id)
        )
        self.assertNotIn("hashed_phone", str(log.changes))
        kpis = self.client.get("/api/v1/reports/kpis/", **auth_headers(gestor_token))
        self.assertEqual(kpis.status_code, 200)
        self.assertEqual(kpis.json()["leads_total"], 1)
        self.assertEqual(kpis.json()["leads_qualified"], 1)

    def test_exports_sanitize_formula_and_carry_lineage(self):
        _, gestor_token = bootstrap_test_gestor(self.client)
        lead_id = self._create_lead()
        Lead.objects.filter(pk=lead_id).update(
            qualified_at="2026-12-29T12:00:00Z", utm_source="=2+5"
        )
        csv_res = self.client.get(
            "/api/v1/leads/offline-conversions.csv", **auth_headers(gestor_token)
        )
        body = csv_res.content.decode("utf-8")
        self.assertIn("'=2+5", body)
        self.assertIn("Linhagem", body)
        route_csv = self.client.get(
            "/api/v1/reports/route-intelligence/?export=csv",
            **auth_headers(gestor_token),
        )
        self.assertIn("linhagem", route_csv.content.decode("utf-8"))
