from django.urls import path

from . import views

urlpatterns = [
    path("health/", views.health, name="health"),
    # Autenticacao PIN com hash, rate limiting, sessoes e provisionamento protegido
    path("auth/register/", views.auth_register, name="auth-register"),
    path("auth/bootstrap-gestor/", views.auth_bootstrap_gestor, name="auth-bootstrap-gestor"),
    path("auth/login/", views.auth_login, name="auth-login"),
    path("auth/me/", views.auth_me, name="auth-me"),
    path("auth/logout/", views.auth_logout, name="auth-logout"),
    path("auth/sessions/", views.auth_sessions_list, name="auth-sessions-list"),
    path("auth/sessions/revoke-all/", views.auth_sessions_revoke_all, name="auth-sessions-revoke-all"),
    # Leads (POST publico com anti-spam; GET/PATCH restritos ao Gestor)
    path("leads/", views.leads_collection, name="leads-collection"),
    path("leads/<int:pk>/", views.lead_detail, name="lead-detail"),
    path("leads/<int:pk>/reveal-contact/", views.lead_reveal_contact, name="lead-reveal-contact"),
    path(
        "leads/offline-conversions.csv",
        views.leads_offline_conversions_csv,
        name="leads-offline-conversions-csv",
    ),
    # Gestao de funcionarios, frota, tarifas, regioes e limites
    path("employees/", views.employees_list, name="employees-list"),
    path("employees/<int:pk>/", views.employee_detail, name="employee-update"),
    path("employees/<int:pk>/reset-pin/", views.employee_reset_pin, name="employee-reset-pin"),
    path("vehicles/", views.vehicles_collection, name="vehicles-collection"),
    path("vehicles/<int:pk>/", views.vehicle_detail, name="vehicle-detail"),
    path("tariffs/", views.tariffs_collection, name="tariffs-collection"),
    path("regions/", views.regions_collection, name="regions-collection"),
    path("regions/<int:pk>/", views.region_detail, name="region-detail"),
    path("settings/", views.operational_settings_view, name="operational-settings"),
    # Operacao: jornadas, GPS, fotos privadas, encerramento idempotente e ajuste auditado
    path("trips/", views.trips_collection, name="trips-collection"),
    path("trips/<int:pk>/gps/", views.trip_add_gps, name="trip-add-gps"),
    path("trips/<int:pk>/photos/", views.trip_add_photo, name="trip-add-photo"),
    path(
        "trips/<int:pk>/photos/<int:photo_id>/content/",
        views.trip_photo_content,
        name="trip-photo-content",
    ),
    path("trips/<int:pk>/stop/", views.trip_stop, name="trip-stop"),
    path("trips/<int:pk>/adjust-distance/", views.trip_adjust_distance, name="trip-adjust-distance"),
    # Alertas, auditoria e relatorios CSV/PDF
    path("alerts/", views.alerts_list, name="alerts-list"),
    path("alerts/<int:pk>/ack/", views.alert_acknowledge, name="alert-ack"),
    path("audit/", views.audit_list, name="audit-list"),
    path("trips/<int:pk>/expenses/", views.trip_expenses, name="trip-expenses"),
    path("trips/<int:pk>/events/", views.trip_events, name="trip-events"),
    path("reports/route-intelligence/", views.route_intelligence, name="route-intelligence"),
    path("reports/costs/", views.reports_costs, name="reports-costs"),
    path("reports/kpis/", views.reports_kpis, name="reports-kpis"),
    path("portal/<str:code>/", views.portal_tracking, name="portal-tracking"),
    path("trips/<int:pk>/delivery-proof/", views.trip_delivery_proof, name="trip-delivery-proof"),
    path("trips/<int:pk>/financial/", views.trip_financial, name="trip-financial"),
    path("notifications/", views.notifications_list, name="notifications-list"),
    path("notifications/<int:pk>/read/", views.notification_read, name="notification-read"),
]
