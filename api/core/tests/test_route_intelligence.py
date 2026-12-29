from django.test import TestCase
from .helpers import auth_headers, bootstrap_test_gestor, register_approve_and_login_employee
class RouteIntelligenceTests(TestCase):
    def test_expense_event_dashboard_and_exports(self):
        _,gt=bootstrap_test_gestor(self.client)
        _,dt=register_approve_and_login_employee(self.client,gt,name="Motorista Rota",role="MOTORISTA",pin="1357")
        veh=self.client.post("/api/v1/vehicles/",{"plate":"RTA1A23","model":"Scania","body_type":"SIDER","axles":3},content_type="application/json",**auth_headers(gt)).json()
        trip=self.client.post("/api/v1/trips/",{"vehicle":veh["id"],"gps_consent_confirmed":True,"destination_label":"Jundiaí"},content_type="application/json",**auth_headers(dt)).json()
        exp=self.client.post(f"/api/v1/trips/{trip['id']}/expenses/",{"category":"PEDAGIO","direction":"IDA","city":"Valinhos","amount":"42.50"},content_type="application/json",**auth_headers(dt))
        self.assertEqual(exp.status_code,201)
        ev=self.client.post(f"/api/v1/trips/{trip['id']}/events/",{"kind":"CIDADE","city":"Valinhos"},content_type="application/json",**auth_headers(dt))
        self.assertEqual(ev.status_code,201)
        self.assertEqual(self.client.get("/api/v1/reports/route-intelligence/?period=month",**auth_headers(dt)).status_code,403)
        dash=self.client.get("/api/v1/reports/route-intelligence/?period=month",**auth_headers(gt))
        self.assertEqual(dash.status_code,200); self.assertEqual(dash.json()["totals"]["expenses"],"42.50")
        self.assertIn(b"PEDAGIO",self.client.get("/api/v1/reports/route-intelligence/?export=csv",**auth_headers(gt)).content)
        xlsx=self.client.get("/api/v1/reports/route-intelligence/?export=xlsx",**auth_headers(gt))
        self.assertEqual(xlsx.status_code,200); self.assertTrue(xlsx.content.startswith(b"PK"))
