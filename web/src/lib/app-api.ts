import { SITE_CONFIG } from "./site-data";

export type EmployeeRole = "MOTORISTA" | "AJUDANTE" | "ESCRITORIO" | "GESTOR";
export type ApprovalStatus = "PENDENTE" | "APROVADO" | "BLOQUEADO";

export interface EmployeeDto {
  id: number;
  name: string;
  role: EmployeeRole;
  approval_status: ApprovalStatus;
  helper_photo_required: boolean;
  lgpd_gps_consent_at: string | null;
  created_at: string;
}

export interface VehicleDto {
  id: number;
  plate: string;
  model: string;
  body_type: string;
  axles: number;
  capacity_kg: number | null;
  dimensions_label: string;
  tracker_external_id: string;
  active: boolean;
}

export interface TariffRateDto {
  id: number;
  axles: number;
  cost_per_km: string;
  notes: string;
  updated_at: string;
}

export interface OperationRegionDto {
  id: number;
  name: string;
  region_factor: string;
  center_lat: number | null;
  center_lng: number | null;
  radius_km: number | null;
  active: boolean;
}

export interface OperationalSettingsDto {
  max_stopped_minutes: number;
  max_jump_kmh: number;
  gps_signal_timeout_minutes: number;
  gps_retention_days: number;
  tracker_api_provider: string;
  updated_at: string;
}

export interface TripGpsPointDto {
  id: number;
  client_sync_id: string | null;
  recorded_at: string;
  lat: number;
  lng: number;
  accuracy_m: number | null;
  speed_kmh: number | null;
  is_mock_suspected: boolean;
  source: string;
}

export interface TripDto {
  id: number;
  client_sync_id: string | null;
  employee: number;
  employee_name: string;
  role_snapshot: EmployeeRole;
  vehicle: number | null;
  vehicle_plate: string | null;
  vehicle_axles: number | null;
  region: number | null;
  region_name: string | null;
  customer_name: string;
  destination_label: string;
  service_description: string;
  status: "EM_ANDAMENTO" | "CONCLUIDA";
  gps_consent_confirmed: boolean;
  started_at: string;
  ended_at: string | null;
  start_lat: number | null;
  start_lng: number | null;
  end_lat: number | null;
  end_lng: number | null;
  distance_km: string;
  applied_cost_per_km: string | null;
  applied_region_factor: string;
  calculated_cost: string | null;
  occurrences: string;
  gps_points: TripGpsPointDto[];
  photos_count: number;
  alerts_count: number;
}

export interface LeadDto {
  id: number;
  service: string;
  origin: string;
  destination: string;
  cargo_type: string;
  weight: string;
  volume: string;
  desired_date: string | null;
  urgency: string;
  contact_name: string;
  whatsapp: string;
  summary_text: string;
  source_page: string;
  gclid: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_term: string;
  utm_content: string;
  stage:
    | "novo"
    | "contatado"
    | "qualificado"
    | "orcamento_enviado"
    | "fechado"
    | "perdido";
  loss_reason: string;
  notes: string;
  qualified_at: string | null;
  offline_conversion_payload: Record<string, unknown> | null;
  created_at: string;
}

export interface AlertDto {
  id: number;
  alert_type: string;
  severity: "INFO" | "AVISO" | "CRITICO";
  trip: number | null;
  employee: number | null;
  employee_name: string | null;
  message: string;
  details: Record<string, unknown>;
  acknowledged_by: number | null;
  acknowledged_by_name: string | null;
  acknowledged_at: string | null;
  created_at: string;
}

export interface AuditLogDto {
  id: number;
  actor: number | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  changes: Record<string, unknown>;
  created_at: string;
}

export interface CostReportDto {
  formula: string;
  trips_count: number;
  total_distance_km: string;
  total_cost: string;
  trips: TripDto[];
}

const SESSION_KEY = "abbalog_app_session_v1";

export interface StoredSession {
  token: string;
  expiresAt: string;
  employee: EmployeeDto;
}

export function getStoredSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed.token || !parsed.employee) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredSession | null) {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_KEY);
    } else {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Sem persistencia
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
  } = {}
): Promise<T> {
  const base = SITE_CONFIG.getApiBaseUrl();
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token = options.token ?? getStoredSession()?.token;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && token) {
    saveStoredSession(null);
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    const detail =
      typeof payload === "object" && payload && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : typeof payload === "object" && payload
          ? JSON.stringify(payload)
          : String(payload || "Erro de comunicação com a API.");
    throw new ApiError(detail, res.status);
  }

  return payload as T;
}

export async function apiDownloadFile(
  path: string,
  filename: string,
  token?: string | null
): Promise<void> {
  const base = SITE_CONFIG.getApiBaseUrl();
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const activeToken = token ?? getStoredSession()?.token;
  const res = await fetch(url, {
    headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
  });
  if (!res.ok) {
    throw new ApiError("Não foi possível exportar o arquivo.", res.status);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}
