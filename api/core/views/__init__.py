from .accounts import (
    auth_bootstrap_gestor,
    auth_login,
    auth_logout,
    auth_me,
    auth_register,
    auth_sessions_list,
    auth_sessions_revoke_all,
    employee_detail,
    employee_update,
    employees_list,
)
from .crm import lead_detail, leads_collection, leads_offline_conversions_csv
from .fleet import (
    operational_settings_view,
    region_detail,
    regions_collection,
    tariffs_collection,
    vehicle_detail,
    vehicles_collection,
)
from .health import health
from .route_intelligence import route_intelligence, trip_events, trip_expenses
from .reports import alert_acknowledge, alerts_list, audit_list, reports_costs
from .trips import (
    trip_add_gps,
    trip_add_photo,
    trip_adjust_distance,
    trip_photo_content,
    trip_stop,
    trips_collection,
)

__all__ = [
    "alert_acknowledge",
    "alerts_list",
    "audit_list",
    "auth_bootstrap_gestor",
    "auth_login",
    "auth_logout",
    "auth_me",
    "auth_register",
    "auth_sessions_list",
    "auth_sessions_revoke_all",
    "employee_detail",
    "employee_update",
    "employees_list",
    "health",
    "lead_detail",
    "leads_collection",
    "leads_offline_conversions_csv",
    "operational_settings_view",
    "region_detail",
    "regions_collection",
    "reports_costs",
    "route_intelligence",
    "trip_events",
    "trip_expenses",
    "tariffs_collection",
    "trip_add_gps",
    "trip_add_photo",
    "trip_adjust_distance",
    "trip_photo_content",
    "trip_stop",
    "trips_collection",
    "vehicle_detail",
    "vehicles_collection",
]
