from decimal import Decimal
from django.test import TestCase
from core.models import Employee, Lead, Trip, TripExpense, Vehicle
from .helpers import VALID_PNG_DATA_URL, auth_headers, bootstrap_test_gestor, register_approve_and_login_employee
SIGNATURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMgAAABQCAYAAABcbTqwAAAAeElEQVR4nO3TsQ1AEQAEUBRGsc2f1jZG0bCAxG9IJO/VV1xxFwIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAL8W8wl2+cLAK39Va3+083isCrHAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGBpAtgbBAbceXIgAAAAAElFTkSuQmCC"

class PortalCanhotoCrmTests(TestCase):
    def setUp(self):
        self.gestor, self.gtoken = bootstrap_test_gestor(self.client)
        self.driver, self.dtoken = register_approve_and_login_employee(self.client, self.gtoken)
        vehicle = Vehicle.objects.create(plate="ABC1D23", model="VW", axles=2)
        emp = Employee.objects.get(pk=self.driver["id"])
        self.trip = Trip.objects.create(employee=emp, role_snapshot="MOTORISTA", vehicle=vehicle, customer_name="Cliente Exemplo Silva", destination_label="São Paulo", calculated_cost=Decimal("100.00"))
        TripExpense.objects.create(trip=self.trip, category="PEDAGIO", amount=Decimal("50.00"))

    def test_portal_sem_pii(self):
        res = self.client.get(f"/api/v1/portal/{self.trip.tracking_code}/")
        self.assertEqual(res.status_code, 200)
        body = res.content.decode()
        self.assertNotIn("Exemplo Silva", body); self.assertNotIn("ABC1D23", body)
        self.assertEqual(self.client.get("/api/v1/portal/codigo-curto/").status_code, 404)

    def test_canhoto_idempotente_e_notifica(self):
        payload = {"receiver_name": "Maria Recebedora", "signature_data_url": SIGNATURE, "client_sync_id": "sync-1"}
        r1 = self.client.post(f"/api/v1/trips/{self.trip.id}/delivery-proof/", payload, content_type="application/json", **auth_headers(self.dtoken))
        self.assertEqual(r1.status_code, 201, r1.content)
        r2 = self.client.post(f"/api/v1/trips/{self.trip.id}/delivery-proof/", payload, content_type="application/json", **auth_headers(self.dtoken))
        self.assertEqual(r2.status_code, 200); self.assertTrue(r2.json()["idempotent"])
        notes = self.client.get("/api/v1/notifications/", **auth_headers(self.gtoken))
        self.assertGreaterEqual(notes.json()["unread"], 1)
        portal = self.client.get(f"/api/v1/portal/{self.trip.tracking_code}/").json()
        self.assertEqual(portal["status_label"], "Entregue")
        self.assertNotIn("signature", str(portal))

    def test_crm_valores_e_margem(self):
        lead = Lead.objects.create(service="Transporte", origin="Campinas", destination="SP", cargo_type="Caixas", contact_name="Cliente Teste", whatsapp="5519999999999")
        res = self.client.patch(f"/api/v1/leads/{lead.id}/", {"estimated_value": "1000.00", "closed_value": "900.00", "stage": "fechado", "assigned_to": self.gestor["id"]}, content_type="application/json", **auth_headers(self.gtoken))
        self.assertEqual(res.status_code, 200, res.content)
        fin = self.client.patch(f"/api/v1/trips/{self.trip.id}/financial/", {"lead": lead.id}, content_type="application/json", **auth_headers(self.gtoken))
        self.assertEqual(fin.status_code, 200, fin.content)
        self.assertEqual(fin.json()["revenue_amount"], "900.00")
        self.assertEqual(fin.json()["margin_amount"], "750.00")  # 900-50-100
        kpis = self.client.get("/api/v1/reports/kpis/", **auth_headers(self.gtoken)).json()
        self.assertEqual(kpis["closed_value_total"], "900.00")

    def test_assinatura_branco_e_motorista_sem_receita(self):
        blank = self.client.post(f"/api/v1/trips/{self.trip.id}/delivery-proof/", {"receiver_name": "Maria", "signature_data_url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAADklEQVR4nGNgGAWDEwAAAZoAAR2CVqgAAAAASUVORK5CYII="}, content_type="application/json", **auth_headers(self.dtoken))
        self.assertEqual(blank.status_code, 400)
        self.trip.revenue_amount = Decimal("900.00"); self.trip.save(update_fields=["revenue_amount"])
        trips = self.client.get("/api/v1/trips/", **auth_headers(self.dtoken)).json()
        self.assertNotIn("revenue_amount", trips[0]); self.assertNotIn("margin_amount", trips[0])
        neg = self.client.patch(f"/api/v1/trips/{self.trip.id}/financial/", {"revenue_amount": "NaN"}, content_type="application/json", **auth_headers(self.gtoken))
        self.assertEqual(neg.status_code, 400)
