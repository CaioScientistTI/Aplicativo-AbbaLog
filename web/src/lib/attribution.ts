export interface AttributionData {
  gclid: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_term: string;
  utm_content: string;
  landing_page: string;
  captured_at: string;
}

export interface AnalyticsDebugRecord {
  id: string;
  event: string;
  params: Record<string, string | number | boolean>;
  timestamp: string;
  consentGranted: boolean;
  sentToDataLayer: boolean;
}

const ATTRIBUTION_KEY = "abbalog_attribution_v1";
const CONSENT_KEY = "abbalog_lgpd_consent_v1";
const DEBUG_LOG_KEY = "abbalog_analytics_debug_v1";

export interface ConsentPreferences {
  necessary: true;
  analytics: boolean;
  advertising: boolean;
  decidedAt: string;
}

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    gtag?: (...args: unknown[]) => void;
    __ABBA_EVENT_LOG__?: AnalyticsDebugRecord[];
  }
}

export function captureAttributionFromUrl(): AttributionData {
  if (typeof window === "undefined") {
    return {
      gclid: "",
      utm_source: "",
      utm_medium: "",
      utm_campaign: "",
      utm_term: "",
      utm_content: "",
      landing_page: "/",
      captured_at: "",
    };
  }

  const existing = getStoredAttribution();
  const params = new URLSearchParams(window.location.search);
  const incoming: Partial<AttributionData> = {
    gclid: params.get("gclid") || "",
    utm_source: params.get("utm_source") || "",
    utm_medium: params.get("utm_medium") || "",
    utm_campaign: params.get("utm_campaign") || "",
    utm_term: params.get("utm_term") || "",
    utm_content: params.get("utm_content") || "",
  };

  const hasIncoming = Object.values(incoming).some(Boolean);
  const merged: AttributionData = {
    gclid: incoming.gclid || existing.gclid || "",
    utm_source: incoming.utm_source || existing.utm_source || "",
    utm_medium: incoming.utm_medium || existing.utm_medium || "",
    utm_campaign: incoming.utm_campaign || existing.utm_campaign || "",
    utm_term: incoming.utm_term || existing.utm_term || "",
    utm_content: incoming.utm_content || existing.utm_content || "",
    landing_page:
      hasIncoming || !existing.landing_page
        ? window.location.pathname
        : existing.landing_page,
    captured_at:
      hasIncoming || !existing.captured_at
        ? new Date().toISOString()
        : existing.captured_at,
  };

  try {
    window.localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(merged));
  } catch {
    // Ignora falha de storage em modo privado restrito
  }

  return merged;
}

export function getStoredAttribution(): AttributionData {
  const empty: AttributionData = {
    gclid: "",
    utm_source: "",
    utm_medium: "",
    utm_campaign: "",
    utm_term: "",
    utm_content: "",
    landing_page: "",
    captured_at: "",
  };
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(ATTRIBUTION_KEY);
    if (!raw) return empty;
    return { ...empty, ...JSON.parse(raw) };
  } catch {
    return empty;
  }
}

export function getConsentPreferences(): ConsentPreferences | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ConsentPreferences;
  } catch {
    return null;
  }
}

export function saveConsentPreferences(prefs: {
  analytics: boolean;
  advertising: boolean;
}): ConsentPreferences {
  const full: ConsentPreferences = {
    necessary: true,
    analytics: prefs.analytics,
    advertising: prefs.advertising,
    decidedAt: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CONSENT_KEY, JSON.stringify(full));
    } catch {
      // Sem persistência disponível
    }

    // Google Consent Mode v2 update
    window.dataLayer = window.dataLayer || [];
    const gtagFn =
      window.gtag ||
      function (...args: unknown[]) {
        window.dataLayer?.push(args as unknown as Record<string, unknown>);
      };

    gtagFn("consent", "update", {
      analytics_storage: full.analytics ? "granted" : "denied",
      ad_storage: full.advertising ? "granted" : "denied",
      ad_user_data: full.advertising ? "granted" : "denied",
      ad_personalization: full.advertising ? "granted" : "denied",
    });

    window.dataLayer.push({
      event: "lgpd_consent_update",
      analytics_storage: full.analytics ? "granted" : "denied",
      ad_storage: full.advertising ? "granted" : "denied",
    });

    window.dispatchEvent(new CustomEvent("abbalog:consent-updated", { detail: full }));
  }

  return full;
}

const firedOnceKeys = new Set<string>();

export function trackEvent(
  event:
    | "quote_start"
    | "quote_step"
    | "quote_submit"
    | "whatsapp_click"
    | "call_click",
  params: Record<string, string | number | boolean>,
  options?: { dedupeKey?: string }
): AnalyticsDebugRecord | null {
  if (typeof window === "undefined") return null;

  if (options?.dedupeKey) {
    if (firedOnceKeys.has(options.dedupeKey)) {
      return null;
    }
    firedOnceKeys.add(options.dedupeKey);
  }

  const consent = getConsentPreferences();
  const analyticsAllowed = Boolean(consent?.analytics);
  const record: AnalyticsDebugRecord = {
    id: `${event}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    event,
    params,
    timestamp: new Date().toISOString(),
    consentGranted: analyticsAllowed,
    sentToDataLayer: analyticsAllowed,
  };

  // Somente empurra para dataLayer/gtag quando o visitante autorizou analytics (LGPD)
  if (analyticsAllowed) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event,
      ...params,
    });
    if (typeof window.gtag === "function") {
      window.gtag("event", event, params);
    }
  }

  window.__ABBA_EVENT_LOG__ = [...(window.__ABBA_EVENT_LOG__ || []), record];
  try {
    window.sessionStorage.setItem(
      DEBUG_LOG_KEY,
      JSON.stringify(window.__ABBA_EVENT_LOG__.slice(-30))
    );
  } catch {
    // Ignora
  }
  window.dispatchEvent(new CustomEvent("abbalog:event-tracked", { detail: record }));
  return record;
}

export function resetQuoteDedupeKeys(sessionPrefix: string) {
  for (const key of Array.from(firedOnceKeys)) {
    if (key.startsWith(sessionPrefix)) {
      firedOnceKeys.delete(key);
    }
  }
}

export function formatAttributionRef(attr: AttributionData): string {
  const parts: string[] = [];
  if (attr.utm_source) parts.push(`origem=${attr.utm_source}`);
  if (attr.utm_medium) parts.push(`midia=${attr.utm_medium}`);
  if (attr.utm_campaign) parts.push(`campanha=${attr.utm_campaign}`);
  if (attr.utm_term) parts.push(`termo=${attr.utm_term}`);
  if (attr.gclid) parts.push(`gclid=${attr.gclid.slice(0, 24)}`);
  return parts.length > 0 ? `[Ref: ${parts.join(" | ")}]` : "[Ref: acesso direto/orgânico]";
}
