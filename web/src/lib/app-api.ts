import { SITE_CONFIG } from "./site-data";

export type EmployeeRole = "MOTORISTA" | "AJUDANTE" | "ESCRITORIO" | "GESTOR";
export type ApprovalStatus = "PENDENTE" | "APROVADO" | "BLOQUEADO";

export interface EmployeeDto {
  id: number;
  name: string;
  matricula: number | null;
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

export interface TripExpenseDto { id:number; trip:number; category:string; direction:string; city:string; description:string; amount:string; lat:number|null; lng:number|null; occurred_at:string; created_by:number|null; }
export interface TripEventDto { id:number; trip:number; kind:string; city:string; note:string; occurred_at:string; lat:number|null; lng:number|null; }
export interface TripPhotoDto {
  id: number;
  client_sync_id: string | null;
  kind: string;
  storage_key: string;
  storage_backend: string;
  content_type: string;
  size_bytes: number;
  sha256_hash: string;
  caption: string;
  captured_at: string;
  content_url: string;
}

export interface TripDto {
  id: number;
  client_sync_id: string | null;
  stop_sync_id: string | null;
  employee: number;
  employee_name: string;
  role_snapshot: EmployeeRole;
  vehicle: number | null;
  vehicle_plate: string | null;
  vehicle_axles: number | null;
  applied_vehicle_axles: number | null;
  region: number | null;
  region_name: string | null;
  applied_region_name: string;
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
  gps_distance_km: string;
  manual_distance_km: string | null;
  distance_km: string;
  distance_source: "GPS_FILTRADO" | "MANUAL_ENCERRAMENTO" | "AJUSTE_GESTOR";
  distance_adjustment_reason: string;
  distance_adjusted_by_name?: string | null;
  distance_adjusted_at?: string | null;
  applied_cost_per_km: string | null;
  applied_region_factor: string;
  rates_locked_at: string | null;
  calculated_cost: string | null;
  revenue_amount?: string | null;
  margin_amount?: string | null;
  lead?: number | null;
  tracking_code?: string;
  occurrences: string;
  gps_points: TripGpsPointDto[];
  photos?: TripPhotoDto[];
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
  /** Sempre mascarado pelo servidor; completo só via reveal-contact auditado. */
  whatsapp: string;
  whatsapp_masked?: string;
  whatsapp_revealed?: boolean;
  summary_text: string;
  source_page: string;
  /** Truncado pelo servidor; completo só na exportação Ads. */
  gclid: string;
  has_gclid?: boolean;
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
  estimated_value?: string | null;
  closed_value?: string | null;
  assigned_to?: number | null;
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

export interface DataLineageDto {
  source: string;
  period: { basis: string; from: string | null; to: string | null };
  freshness: { generated_at: string; latest_data_at?: string | null; age_seconds?: number | null; latest_trip_started_at?: string | null; latest_trip_ended_at?: string | null };
  completeness?: { trips_with_calculated_cost: number; trips_total: number };
  lineage: string;
}

export interface CostReportDto {
  formula: string;
  trips_count: number;
  total_distance_km: string;
  total_cost: string;
  trips: TripDto[];
  data_lineage?: DataLineageDto;
}

export interface KpisDto {
  leads_total: number;
  leads_qualified: number;
  trips_total: number;
  alerts_open: number;
  employees_pending: number;
  pipeline_estimated?: string;
  closed_value_total?: string;
  revenue_total?: string;
  expenses_total?: string;
  calculated_cost_total?: string;
  margin_formula?: string;
  data_lineage?: DataLineageDto;
}

export interface RouteBiDto {
  period: string;
  data_lineage?: DataLineageDto & { pii?: string };
  series: { bucket: string; trips: number; distance_km: string | null; calculated_cost: string | null }[];
  expenses_by_category: { category: string; direction: string; total: string; items: number }[];
  expenses_by_city: { city: string; total: string; items: number }[];
  by_vehicle: { vehicle__plate: string | null; trips: number; distance_km: string | null; calculated_cost: string | null }[];
  totals: { trips: number; distance_km: string; calculated_cost: string; expenses: string };
}

export interface LeadRevealDto {
  id: number;
  whatsapp: string;
  whatsapp_masked: string;
  revealed_at: string;
  audit_action: string;
}

export interface HealthDto {
  status: string;
  service: string;
  version: string;
  database_mode: string;
  has_gestor: boolean;
  gestor_bootstrap_configured?: boolean;
  production_ready?: boolean;
  warnings?: string[];
}

const SESSION_KEY = "abbalog_app_session_v1";

export interface StoredSession {
  token: string;
  expiresAt: string;
  employee: EmployeeDto;
}

export function isSessionExpired(session: StoredSession | null): boolean {
  if (!session || !session.expiresAt) return true;
  const expMs = Date.parse(session.expiresAt);
  if (Number.isNaN(expMs)) return false;
  return expMs <= Date.now();
}

export function getStoredSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed.token || !parsed.employee) return null;
    if (isSessionExpired(parsed)) {
      window.localStorage.removeItem(SESSION_KEY);
      return null;
    }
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
  retryAfterSeconds: number | null;
  isNetworkError: boolean;

  constructor(
    message: string,
    status: number,
    options?: { retryAfterSeconds?: number | null; isNetworkError?: boolean }
  ) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = options?.retryAfterSeconds ?? null;
    this.isNetworkError = options?.isNetworkError ?? false;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const base = SITE_CONFIG.getApiBaseUrl();
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token = options.token === undefined ? getStoredSession()?.token : options.token;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const timeoutMs = options.timeoutMs ?? 15000;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutHandle =
    controller && timeoutMs > 0
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller?.signal,
    });
  } catch (err) {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    const aborted = err instanceof Error && err.name === "AbortError";
    throw new ApiError(
      aborted
        ? "Tempo limite excedido ao comunicar com o servidor."
        : "Sem conexão com o servidor no momento.",
      aborted ? 408 : 0,
      { isNetworkError: true }
    );
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }

  if (res.status === 401 && token) {
    saveStoredSession(null);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("abbalog:session-expired"));
    }
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : await res.text();

  if (!res.ok) {
    const retryHeader = res.headers.get("Retry-After");
    const retryAfterSeconds = retryHeader ? Number(retryHeader) || null : null;
    let detail = "Erro de comunicação com a API.";
    if (typeof payload === "object" && payload) {
      if ("detail" in payload) {
        detail = String((payload as { detail: unknown }).detail);
      } else {
        const firstVal = Object.values(payload as Record<string, unknown>)[0];
        detail = Array.isArray(firstVal)
          ? String(firstVal[0])
          : JSON.stringify(payload);
      }
    } else if (typeof payload === "string" && payload.trim()) {
      detail = payload;
    }
    throw new ApiError(detail, res.status, { retryAfterSeconds });
  }

  return payload as T;
}

export async function apiDownloadFile(path: string, filename: string, token: string) {
  const base = SITE_CONFIG.getApiBaseUrl();
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new ApiError("Não foi possível baixar o relatório.", res.status);
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

export interface NotificationDto { id:number; kind:string; title:string; message:string; entity_type:string; entity_id:string; read_at:string|null; created_at:string; }
export interface PortalTrackingDto { status:string; status_label:string; customer:string; destination:string; service:string; vehicle_plate_masked:string; started_at:string; ended_at:string|null; distance_km:string; events:{kind:string;city:string;occurred_at:string}[]; delivery:{receiver:string;delivered_at:string}|null; eta:string|null; eta_note:string; }
