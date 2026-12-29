from __future__ import annotations

import base64
import tempfile
from datetime import timedelta
from decimal import Decimal

from django.test import TestCase, override_settings
from django.utils import timezone

from core.models import Alert, AuditLog, Trip, TripGpsPoint, TripPhoto
from core.services import calculate_trip_cost
from .helpers import (
    VALID_PNG_DATA_URL,
    auth_headers,
    bootstrap_test_gestor,
    register_approve_and_login_employee,
)


class TripsIntegrityAndFinancialHistoryTests(TestCase):
    def setUp(self):
        self._tmp_media = tempfile.TemporaryDirectory()
        self._override = override_settings(PRIVATE_MEDIA_ROOT=self._tmp_media.name)
        self._override.enable()

        _, self.gestor_token = bootstrap_test_gestor(self.client)
        _, self.driver_token = register_approve_and_login_employee(
            self.client, self.gestor_token, name="Joao Motorista", role="MOTORISTA", pin="4321"
        )
        _, self.other_driver_token = register_approve_and_login_employee(
            self.client, self.gestor_token, name="Pedro Motorista", role="MOTORISTA", pin="5678"
        )

        self.vehicle = self.client.post(
            "/api/v1/vehicles/",
            {"plate": "TST1A23", "model": "VW Constellation", "body_type": "BAU", "axles": 3},
            content_type="application/json",
            **auth_headers(self.gestor_token),
        ).json()
        self.client.post(
            "/api/v1/tariffs/",
            {"axles": 3, "cost_per_km": "5.00"},
            content_type="application/json",
            **auth_headers(self.gestor_token),
        )
        self.region = self.client.post(
            "/api/v1/regions/",
            {
                "name": "RMC Campinas",
                "region_factor": "1.200",
                "center_lat": -22.9056,
                "center_lng": -47.0608,
                "radius_km": 30.0,
            },
            content_type="application/json",
            **auth_headers(self.gestor_token),
        ).json()

    def tearDown(self):
        self._override.disable()
        self._tmp_media.cleanup()

    def test_cost_formula_matches_manual_calculation(self):
        cost = calculate_trip_cost(Decimal("125.50"), Decimal("4.80"), Decimal("1.150"))
        self.assertEqual(cost, Decimal("692.76"))

    def test_concurrent_double_start_blocked_while_same_sync_id_is_idempotent(self):
        payload = {
            "client_sync_id": "start-sync-100",
            "vehicle": self.vehicle["id"],
            "region": self.region["id"],
            "gps_consent_confirmed": True,
            "start_lat": -22.9056,
            "start_lng": -47.0608,
        }
        r1 = self.client.post(
            "/api/v1/trips/", payload, content_type="application/json", **auth_headers(self.driver_token)
        )
        self.assertEqual(r1.status_code, 201)

        # Replay idempotente com mesmo client_sync_id -> 200 e sem duplicar
        r_replay = self.client.post(
            "/api/v1/trips/", payload, content_type="application/json", **auth_headers(self.driver_token)
        )
        self.assertEqual(r_replay.status_code, 200)
        self.assertEqual(r_replay.json()["id"], r1.json()["id"])
        self.assertEqual(Trip.objects.count(), 1)

        # Tentativa de abrir segunda viagem concorrente com outro sync_id -> 409 Conflict
        payload2 = {**payload, "client_sync_id": "start-sync-200"}
        r2 = self.client.post(
            "/api/v1/trips/", payload2, content_type="application/json", **auth_headers(self.driver_token)
        )
        self.assertEqual(r2.status_code, 409)
        self.assertEqual(Trip.objects.count(), 1)

    def test_idempotent_stop_prevents_duplicate_photos_points_occurrences_and_audits(self):
        t0 = timezone.now() - timedelta(minutes=40)
        trip_id = self.client.post(
            "/api/v1/trips/",
            {
                "client_sync_id": "trip-idemp-1",
                "vehicle": self.vehicle["id"],
                "region": self.region["id"],
                "gps_consent_confirmed": True,
                "started_at": t0.isoformat(),
                "start_lat": -22.9056,
                "start_lng": -47.0608,
                "selfie_data_url": VALID_PNG_DATA_URL,
            },
            content_type="application/json",
            **auth_headers(self.driver_token),
        ).json()["id"]

        stop_payload = {
            "client_sync_id": "stop-sync-001",
            "ended_at": (t0 + timedelta(minutes=35)).isoformat(),
            "end_lat": -22.9500,
            "end_lng": -47.0900,
            "accuracy_m": 12,
            "selfie_data_url": VALID_PNG_DATA_URL,
            "occurrences": "Entrega sem avarias",
            "manual_distance_km": "100.00",
        }
        s1 = self.client.post(
            f"/api/v1/trips/{trip_id}/stop/",
            stop_payload,
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(s1.status_code, 200)
        self.assertEqual(s1.json()["calculated_cost"], "600.00")

        photos_after_1 = TripPhoto.objects.filter(trip_id=trip_id).count()
        gps_after_1 = TripGpsPoint.objects.filter(trip_id=trip_id).count()
        audits_after_1 = AuditLog.objects.filter(action="TRIP_STOPPED", entity_id=str(trip_id)).count()
        occ_after_1 = Trip.objects.get(pk=trip_id).occurrences

        # Reenvio repetido (rede instavel) com MESMO client_sync_id -> 200 sem duplicar NADA
        s2 = self.client.post(
            f"/api/v1/trips/{trip_id}/stop/",
            stop_payload,
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(s2.status_code, 200)
        self.assertEqual(TripPhoto.objects.filter(trip_id=trip_id).count(), photos_after_1)
        self.assertEqual(TripGpsPoint.objects.filter(trip_id=trip_id).count(), gps_after_1)
        self.assertEqual(
            AuditLog.objects.filter(action="TRIP_STOPPED", entity_id=str(trip_id)).count(),
            audits_after_1,
        )
        self.assertEqual(Trip.objects.get(pk=trip_id).occurrences, occ_after_1)

        # Novo encerramento com client_sync_id diferente -> 409 Conflict
        s3 = self.client.post(
            f"/api/v1/trips/{trip_id}/stop/",
            {**stop_payload, "client_sync_id": "stop-sync-002"},
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(s3.status_code, 409)

        # GPS e foto adicionais apos viagem encerrada -> 409 Conflict
        self.assertEqual(
            self.client.post(
                f"/api/v1/trips/{trip_id}/gps/",
                {"lat": -22.96, "lng": -47.10},
                content_type="application/json",
                **auth_headers(self.driver_token),
            ).status_code,
            409,
        )
        self.assertEqual(
            self.client.post(
                f"/api/v1/trips/{trip_id}/photos/",
                {"kind": "OCORRENCIA", "image_data_url": VALID_PNG_DATA_URL},
                content_type="application/json",
                **auth_headers(self.driver_token),
            ).status_code,
            409,
        )

    def test_invalid_coordinates_dates_inactive_entities_and_bad_photos_rejected(self):
        # Coordenada fora de faixa (-90..90 / -180..180)
        r_bad_lat = self.client.post(
            "/api/v1/trips/",
            {
                "vehicle": self.vehicle["id"],
                "gps_consent_confirmed": True,
                "start_lat": 95.5,
                "start_lng": -47.0,
            },
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(r_bad_lat.status_code, 400)

        # Fotografia falsificada (texto fingindo ser PNG -> falha magic bytes)
        fake_png = "data:image/png;base64," + base64.b64encode(b"<html>not a png</html>").decode()
        r_fake_photo = self.client.post(
            "/api/v1/trips/",
            {
                "vehicle": self.vehicle["id"],
                "gps_consent_confirmed": True,
                "selfie_data_url": fake_png,
            },
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(r_fake_photo.status_code, 400)
        # Transacao atomica: viagem nao deve ter sido criada quando selfie falha!
        self.assertEqual(Trip.objects.count(), 0)

        # Fotografia acima do limite MAX_PHOTO_BYTES
        with override_settings(MAX_PHOTO_BYTES=50):
            r_big = self.client.post(
                "/api/v1/trips/",
                {
                    "vehicle": self.vehicle["id"],
                    "gps_consent_confirmed": True,
                    "selfie_data_url": VALID_PNG_DATA_URL,
                },
                content_type="application/json",
                **auth_headers(self.driver_token),
            )
            self.assertEqual(r_big.status_code, 400)

        # Veiculo inativo nao pode iniciar viagem
        self.client.delete(
            f"/api/v1/vehicles/{self.vehicle['id']}/", **auth_headers(self.gestor_token)
        )
        r_inactive = self.client.post(
            "/api/v1/trips/",
            {"vehicle": self.vehicle["id"], "gps_consent_confirmed": True},
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(r_inactive.status_code, 400)

        # Reativa veiculo e valida ended_at < started_at e distancia negativa
        self.client.patch(
            f"/api/v1/vehicles/{self.vehicle['id']}/",
            {"active": True},
            content_type="application/json",
            **auth_headers(self.gestor_token),
        )
        t0 = timezone.now()
        trip_id = self.client.post(
            "/api/v1/trips/",
            {"vehicle": self.vehicle["id"], "gps_consent_confirmed": True, "started_at": t0.isoformat()},
            content_type="application/json",
            **auth_headers(self.driver_token),
        ).json()["id"]

        r_past_end = self.client.post(
            f"/api/v1/trips/{trip_id}/stop/",
            {"ended_at": (t0 - timedelta(minutes=10)).isoformat()},
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(r_past_end.status_code, 400)

        r_neg_dist = self.client.post(
            f"/api/v1/trips/{trip_id}/stop/",
            {"manual_distance_km": "-10.00"},
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(r_neg_dist.status_code, 400)

    def test_private_photo_storage_metadata_and_access_control(self):
        trip = self.client.post(
            "/api/v1/trips/",
            {
                "vehicle": self.vehicle["id"],
                "gps_consent_confirmed": True,
                "selfie_data_url": VALID_PNG_DATA_URL,
            },
            content_type="application/json",
            **auth_headers(self.driver_token),
        ).json()

        photo_obj = TripPhoto.objects.get(trip_id=trip["id"])
        # Banco guarda apenas metadados + chave + hash (nao o base64 inline)
        self.assertEqual(photo_obj.storage_backend, TripPhoto.StorageBackend.PRIVATE_FS)
        self.assertEqual(photo_obj.image_data_url, "")
        self.assertTrue(photo_obj.storage_key.startswith(f"trips/{trip['id']}/"))
        self.assertEqual(len(photo_obj.sha256_hash), 64)
        self.assertGreater(photo_obj.size_bytes, 0)

        content_url = f"/api/v1/trips/{trip['id']}/photos/{photo_obj.id}/content/"
        # Dono e Gestor acessam (200 PNG); outro motorista e bloqueado (403); anonimo (401)
        self.assertEqual(self.client.get(content_url).status_code, 401)
        self.assertEqual(
            self.client.get(content_url, **auth_headers(self.other_driver_token)).status_code, 403
        )
        ok_owner = self.client.get(content_url, **auth_headers(self.driver_token))
        self.assertEqual(ok_owner.status_code, 200)
        self.assertEqual(ok_owner["Content-Type"], "image/png")
        ok_gestor = self.client.get(content_url, **auth_headers(self.gestor_token))
        self.assertEqual(ok_gestor.status_code, 200)

    def test_gps_noise_filtering_downward_manual_override_and_historical_rate_preservation(self):
        t0 = timezone.now() - timedelta(minutes=60)
        trip_id = self.client.post(
            "/api/v1/trips/",
            {
                "vehicle": self.vehicle["id"],
                "region": self.region["id"],
                "gps_consent_confirmed": True,
                "started_at": t0.isoformat(),
                "start_lat": -22.9056,
                "start_lng": -47.0608,
                "accuracy_m": 10,
            },
            content_type="application/json",
            **auth_headers(self.driver_token),
        ).json()["id"]

        # Ponto legitimo (~35 km ate Jundiai em 30 min = 70 km/h) -> conta na distancia + gera alerta FORA_DA_REGIAO
        r_legit = self.client.post(
            f"/api/v1/trips/{trip_id}/gps/",
            {
                "client_sync_id": "gps-legit-1",
                "recorded_at": (t0 + timedelta(minutes=30)).isoformat(),
                "lat": -23.1857,
                "lng": -46.8978,
                "accuracy_m": 12,
            },
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(r_legit.status_code, 201)
        legit_km = Decimal(r_legit.json()["distance_km"])
        self.assertGreater(legit_km, Decimal("30.00"))
        self.assertLess(legit_km, Decimal("45.00"))
        self.assertIn(
            Alert.AlertType.FORA_DA_REGIAO,
            {a["alert_type"] for a in r_legit.json()["alerts_created"]},
        )

        # Ponto ruidoso (accuracy 500m) e salto impossivel (~350 km ate Rio em 60s) -> alertas criados, mas NAO inflam distancia!
        r_noisy = self.client.post(
            f"/api/v1/trips/{trip_id}/gps/",
            {
                "client_sync_id": "gps-noisy-1",
                "recorded_at": (t0 + timedelta(minutes=31)).isoformat(),
                "lat": -22.9068,
                "lng": -43.1729,
                "accuracy_m": 15,
            },
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(r_noisy.status_code, 201)
        self.assertEqual(Decimal(r_noisy.json()["distance_km"]), legit_km)
        self.assertIn(
            Alert.AlertType.SALTO_IMPOSSIVEL,
            {a["alert_type"] for a in r_noisy.json()["alerts_created"]},
        )

        # Gestor ALTERA tarifa (5.00 -> 9.00) e fator da regiao (1.200 -> 2.000) ANTES do encerramento
        self.client.post(
            "/api/v1/tariffs/",
            {"axles": 3, "cost_per_km": "9.00"},
            content_type="application/json",
            **auth_headers(self.gestor_token),
        )
        self.client.patch(
            f"/api/v1/regions/{self.region['id']}/",
            {"region_factor": "2.000"},
            content_type="application/json",
            **auth_headers(self.gestor_token),
        )

        # Encerra com hodometro MENOR que GPS (20.00 km < ~35 km) -> deve aceitar correcao para baixo
        # E custo DEVE preservar snapshot historico (20 * 5.00 * 1.200 = 120.00, NAO 360.00!)
        stop = self.client.post(
            f"/api/v1/trips/{trip_id}/stop/",
            {
                "client_sync_id": "stop-hist-1",
                "ended_at": (t0 + timedelta(minutes=55)).isoformat(),
                "manual_distance_km": "20.00",
            },
            content_type="application/json",
            **auth_headers(self.driver_token),
        )
        self.assertEqual(stop.status_code, 200)
        stop_data = stop.json()
        self.assertEqual(stop_data["distance_km"], "20.00")
        self.assertEqual(stop_data["applied_cost_per_km"], "5.00")
        self.assertEqual(stop_data["applied_region_factor"], "1.200")
        self.assertEqual(stop_data["calculated_cost"], "120.00")

        # Motorista nao pode chamar ajuste administrativo de distancia (403)
        self.assertEqual(
            self.client.post(
                f"/api/v1/trips/{trip_id}/adjust-distance/",
                {"distance_km": "10.00", "reason": "Tentativa indevida"},
                content_type="application/json",
                **auth_headers(self.driver_token),
            ).status_code,
            403,
        )

        # Gestor faz ajuste auditado para 50.00 km -> preserva snapshot historico (50 * 5.00 * 1.200 = 300.00)
        adj = self.client.post(
            f"/api/v1/trips/{trip_id}/adjust-distance/",
            {"distance_km": "50.00", "reason": "Conferência de hodômetro físico na chegada"},
            content_type="application/json",
            **auth_headers(self.gestor_token),
        )
        self.assertEqual(adj.status_code, 200)
        self.assertEqual(adj.json()["distance_km"], "50.00")
        self.assertEqual(adj.json()["calculated_cost"], "300.00")
        self.assertEqual(adj.json()["distance_source"], Trip.DistanceSource.AJUSTE_GESTOR)
        self.assertTrue(
            AuditLog.objects.filter(action="TRIP_DISTANCE_ADJUSTED", entity_id=str(trip_id)).exists()
        )
