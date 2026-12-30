from django.contrib import admin
from django.test import TestCase

from core.admin import AuditLogAdmin, LeadAdmin
from core.models import AuditLog, Lead
from core.services.privacy import (
    mask_click_id,
    mask_person_name,
    redact_pii,
    sanitize_audit_changes,
)
from .helpers import auth_headers, bootstrap_test_gestor

PHONE = "(19) 98765-4321"
GCLID = "GCLID_COMPLETO_123456789"


class B4B12FechamentoTests(TestCase):
    def _lead(self):
        res = self.client.post(
            "/api/v1/leads/",
            {
                "service": "transporte-de-cargas",
                "origin": "Campinas / SP",
                "destination": "Santos / SP",
                "cargo_type": "Paletizada",
                "contact_name": "Maria Silva Santos",
                "whatsapp": PHONE,
                "summary_text": f"Maria Silva Santos {PHONE} maria@exemplo.com CPF 123.456.789-00 gclid={GCLID}",
                "gclid": GCLID,
            },
            content_type="application/json",
        )
        assert res.status_code == 201, res.content
        return res.json()["id"]

    def test_redact_pii_central(self):
        out = redact_pii(
            f"{PHONE} maria@exemplo.com 123.456.789-00 12.345.678/0001-90 gclid={GCLID}",
            PHONE,
            "Maria Silva Santos",
        )
        for leaked in ("98765", "maria@exemplo", "123.456", "12.345.678", GCLID):
            self.assertNotIn(leaked, out)
        self.assertEqual(mask_person_name("Maria Silva Santos"), "Maria S.")
        self.assertEqual(mask_click_id(GCLID), "GCLID_…")

    def test_gestor_list_masks_name_gclid_email_cpf(self):
        _, token = bootstrap_test_gestor(self.client)
        lead_id = self._lead()
        Lead.objects.filter(pk=lead_id).update(
            notes="retornar maria@exemplo.com CPF 123.456.789-00",
            offline_conversion_payload={"gclid": GCLID, "hashed_phone_sha256": "abc123"},
        )
        for url in ("/api/v1/leads/", f"/api/v1/leads/{lead_id}/"):
            res = self.client.get(url, **auth_headers(token))
            body = res.content.decode()
            self.assertEqual(res.status_code, 200, url)
            for leaked in ("Maria Silva Santos", GCLID, "maria@exemplo", "123.456", "abc123", "98765"):
                self.assertNotIn(leaked, body, url)
            self.assertIn("Maria S.", body, url)
            self.assertIn("GCLID_…", body, url)
        # PATCH com valores mascarados não sobrescreve nome/gclid reais.
        patch = self.client.patch(
            f"/api/v1/leads/{lead_id}/",
            {"contact_name": "Maria S.", "gclid": "GCLID_…", "stage": "contatado"},
            content_type="application/json",
            **auth_headers(token),
        )
        self.assertEqual(patch.status_code, 200)
        lead = Lead.objects.get(pk=lead_id)
        self.assertEqual(lead.contact_name, "Maria Silva Santos")
        self.assertEqual(lead.gclid, GCLID)

    def test_audit_sanitizer_drops_gclid_name_email(self):
        clean = sanitize_audit_changes(
            {
                "gclid": GCLID,
                "contact_name": "Maria Silva Santos",
                "email": "maria@exemplo.com",
                "note": f"liga {PHONE} maria@exemplo.com",
                "has_gclid": True,
            }
        )
        self.assertNotIn("gclid", clean)
        self.assertNotIn("contact_name", clean)
        self.assertNotIn("email", clean)
        self.assertTrue(clean["has_gclid"])
        self.assertNotIn("98765", str(clean))
        self.assertNotIn("maria@exemplo", str(clean))

    def test_admin_masked_readonly_no_bypass(self):
        lead_admin = admin.site._registry[Lead]
        audit_admin = admin.site._registry[AuditLog]
        self.assertIsInstance(lead_admin, LeadAdmin)
        self.assertIsInstance(audit_admin, AuditLogAdmin)
        fields = lead_admin.get_fields(request=None)
        for raw in ("whatsapp", "contact_name", "gclid", "offline_conversion_payload", "summary_text", "notes"):
            self.assertNotIn(raw, fields)
        self.assertNotIn("changes", audit_admin.get_fields(request=None))
        self.assertFalse(lead_admin.has_add_permission(request=None))
        self.assertFalse(lead_admin.has_change_permission(request=None))
        self.assertFalse(lead_admin.has_delete_permission(request=None))

    def test_freshness_age_and_route_period_normalized(self):
        _, token = bootstrap_test_gestor(self.client)
        self._lead()
        kpis = self.client.get("/api/v1/reports/kpis/", **auth_headers(token)).json()
        fresh = kpis["data_lineage"]["freshness"]
        self.assertIn("latest_data_at", fresh)
        self.assertIsNotNone(fresh["age_seconds"])
        self.assertGreaterEqual(fresh["age_seconds"], 0)

        route = self.client.get(
            "/api/v1/reports/route-intelligence/?period=banana",
            **auth_headers(token),
        ).json()
        self.assertEqual(route["period"], "month")
        self.assertNotIn("TripEvent", route["data_lineage"]["source"].split(";")[0])
        self.assertIn("age_seconds", route["data_lineage"]["freshness"])
        self.assertIn("all-time", route["data_lineage"]["period"]["basis"])

        costs = self.client.get("/api/v1/reports/costs/", **auth_headers(token)).json()
        self.assertIn("latest_data_at", costs["data_lineage"]["freshness"])
        self.assertIn("age_seconds", costs["data_lineage"]["freshness"])

    def test_name_redaction_case_and_partial_and_audit_label(self):
        for text in ("MARIA SILVA SANTOS ligou", "Maria Santos ligou", "Santos Maria ligou"):
            out = redact_pii(text, PHONE, "Maria Silva Santos")
            self.assertNotIn("SANTOS", out.upper().replace("MARIA S.", ""), text)
            self.assertIn("Maria S.", out, text)
        clean = sanitize_audit_changes({"note": "nome: Maria Silva Santos", "lat": -22.9, "lng": -47.1, "details": {"latitude": -22.9}})
        self.assertNotIn("Maria Silva", str(clean))
        self.assertNotIn("lat", clean)
        self.assertNotIn("-22.9", str(clean))

    def test_free_fields_redacted_serializer_and_admin(self):
        _, token = bootstrap_test_gestor(self.client)
        lead_id = self._lead()
        Lead.objects.filter(pk=lead_id).update(
            service=f"x maria@exemplo.com",
            source_page=f"/?gclid={GCLID}&email=maria@exemplo.com",
            weight="CPF 123.456.789-00",
        )
        body = self.client.get("/api/v1/leads/", **auth_headers(token)).content.decode()
        for leaked in (GCLID, "maria@exemplo", "123.456"):
            self.assertNotIn(leaked, body)
        lead = Lead.objects.get(pk=lead_id)
        lead_admin = admin.site._registry[Lead]
        for method in ("service_redacted", "source_redacted", "cargo_redacted", "summary_redacted"):
            out = getattr(lead_admin, method)(lead)
            for leaked in (GCLID, "maria@exemplo", "123.456", "Maria Silva Santos"):
                self.assertNotIn(leaked, out, method)

    def test_name_subsequence_accent_and_admin_filter(self):
        for text, known in [
            ("Maria Silva ligou", "Maria Silva Santos"),
            ("Silva Santos ligou", "Maria Silva Santos"),
            ("JOSE AVILA ligou", "José Ávila Souza"),
        ]:
            out = redact_pii(text, None, known)
            self.assertNotIn("Silva", out, text)
            self.assertNotIn("AVILA", out, text)
        lead_admin = admin.site._registry[Lead]
        self.assertEqual(lead_admin.list_filter, ("stage",))
        self.assertEqual(lead_admin.search_fields, ("id",))

    def test_name_injection_and_reversed_partial(self):
        # Replacement do re.sub não pode reinserir o trecho casado nem quebrar.
        out = redact_pii("Maria Silva Santos ligou", None, r"Maria\g<0> Silva Santos")
        self.assertNotIn("Silva Santos ligou", out)
        out2 = redact_pii("Maria Silva ligou", None, r"Maria\1 Silva")
        self.assertIn("ligou", out2)
        for text in ("Santos Silva ligou", "Silva Maria ligou"):
            out3 = redact_pii(text, None, "Maria Silva Santos")
            self.assertNotIn("Santos Silva", out3, text)
            self.assertNotIn("Silva Maria", out3, text)

    def test_name_token_scan_any_order_subset_hyphen(self):
        known = "Maria Silva Santos Souza"
        for text in ("Santos Maria ligou", "Maria Santos ligou", "Silva Souza ligou"):
            out = redact_pii(text, None, known)
            self.assertEqual(out, "Maria S. ligou", text)
        out = redact_pii("MARIA SILVA-SANTOS ligou", None, "Maria Silva Santos")
        self.assertEqual(out, "Maria S. ligou")

    def test_route_bi_by_city_redacts_customer_name(self):
        from decimal import Decimal

        from core.models import Employee, Trip, TripExpense

        _, token = bootstrap_test_gestor(self.client)
        gestor = Employee.objects.get(role="GESTOR")
        trip = Trip.objects.create(
            employee=gestor,
            role_snapshot="GESTOR",
            customer_name="Maria Silva Santos Souza",
            destination_label="Santos Maria",
        )
        TripExpense.objects.create(
            trip=trip, category="PEDAGIO", direction="IDA",
            city="Santos Maria (19) 98765-4321", amount=Decimal("10.00"),
        )
        res = self.client.get("/api/v1/reports/route-intelligence/", **auth_headers(token))
        self.assertEqual(res.status_code, 200)
        body = res.content.decode()
        self.assertNotIn("Santos Maria", body)
        self.assertNotIn("98765", body)
        self.assertIn("Maria S.", body)

    def test_name_hyphen_in_known_name_and_separators(self):
        known = "Maria Silva-Santos Souza"
        for text in ("Maria Silva-Santos ligou", "Silva Santos ligou", "Silva-Santos ligou"):
            out = redact_pii(text, None, known)
            self.assertNotIn("Silva", out, text)
            self.assertNotIn("Santos", out, text)
        for text, known2 in [("Santos, Maria ligou", "Maria Silva Santos"), ("Maria_Silva ligou", "Maria Silva Santos"), ("Maria S Santos ligou", "Maria S Santos")]:
            out = redact_pii(text, None, known2)
            self.assertNotIn("Santos", out, text)
            self.assertNotIn("Silva", out, text)
