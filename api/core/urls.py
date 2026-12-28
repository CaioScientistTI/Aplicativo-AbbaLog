from django.urls import path

from . import views

urlpatterns = [
    path("health/", views.health, name="health"),
    # Autenticacao PIN com hash e sessao expiravel
    path("auth/register/", views.auth_register, name="auth-register"),
    path("auth/login/", views.auth_login, name="auth-login"),
    path("auth/me/", views.auth_me, name="auth-me"),
    path("auth/logout/", views.auth_logout, name="auth-logout"),
    # Leads (POST publico do site; GET/PATCH restritos ao Gestor)
    path("leads/", views.leads_collection, name="leads-collection"),
    path("leads/<int:pk>/", views.lead_detail, name="lead-detail"),
    path(
        "leads/offline-conversions.csv",
        views.leads_offline_conversions_csv,
        name="leads-offline-conversions-csv",
    ),
    # Gestao de funcionarios, frota, tarifas, regioes e limites
    path("employees/", views.employees_list, name="employees-list"),
    path("employees/<int:pk>/", views.employee_update, name="employee-update"),
    path("vehicles/", views.vehicles_collection, name="vehicles-collection"),
    path("vehicles/<int:pk>/", views.vehicle_detail, name="vehicle-detail"),
    path("tariffs/", views.tariffs_collection, name="tariffs-collection"),
    path("regions/", views.regions_collection, name="regions-collection"),
    path("settings/", views.operational_settings_view, name="operational-settings"),
    # Operacao: jornadas, GPS, fotos e encerramento
    path("trips/", views.trips_collection, name="trips-collection"),
    path("trips/<int:pk>/gps/", views.trip_add_gps, name="trip-add-gps"),
    path("trips/<int:pk>/photos/", views.trip_add_photo, name="trip-add-photo"),
    path("trips/<int:pk>/stop/", views.trip_stop, name="trip-stop"),
    # Alertas, auditoria e relatorios CSV/PDF
    path("alerts/", views.alerts_list, name="alerts-list"),
    path("alerts/<int:pk>/ack/", views.alert_acknowledge, name="alert-ack"),
    path("audit/", views.audit_list, name="audit-list"),
    path("reports/costs/", views.reports_costs, name="reports-costs"),
]
