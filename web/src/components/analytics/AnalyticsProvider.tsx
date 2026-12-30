"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Script from "next/script";
import {
  captureAttributionFromUrl,
  getConsentPreferences,
  saveConsentPreferences,
  type AnalyticsDebugRecord,
} from "@/lib/attribution";

function subscribeConsent(cb: () => void) {
  window.addEventListener("abbalog:consent-updated", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("abbalog:consent-updated", cb);
    window.removeEventListener("storage", cb);
  };
}

function getConsentSnapshot(): string {
  const prefs = getConsentPreferences();
  if (!prefs) return "undecided";
  return `${prefs.analytics ? 1 : 0}:${prefs.advertising ? 1 : 0}`;
}

export function AnalyticsProvider() {
  const pathname = usePathname() || "/";
  const gtmId = (process.env.NEXT_PUBLIC_GTM_ID || "").trim();
  const ga4Id = (process.env.NEXT_PUBLIC_GA4_ID || "").trim();

  const consentState = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    () => "ssr"
  );

  const [debugOpen, setDebugOpen] = useState(false);
  const [debugEvents, setDebugEvents] = useState<AnalyticsDebugRecord[]>([]);

  useEffect(() => {
    captureAttributionFromUrl();

    // Inicializa Google Consent Mode v2 em modo negado por padrão (Basic LGPD)
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== "function") {
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args as unknown as Record<string, unknown>);
      };
    }

    const stored = getConsentPreferences();
    window.gtag("consent", "default", {
      analytics_storage: stored?.analytics ? "granted" : "denied",
      ad_storage: stored?.advertising ? "granted" : "denied",
      ad_user_data: stored?.advertising ? "granted" : "denied",
      ad_personalization: stored?.advertising ? "granted" : "denied",
      wait_for_update: 500,
    });

    const params = new URLSearchParams(window.location.search);
    if (params.get("debug_analytics") === "1") {
      queueMicrotask(() => {
        setDebugOpen(true);
        setDebugEvents(window.__ABBA_EVENT_LOG__ || []);
      });
    }

    const onTracked = (ev: Event) => {
      const custom = ev as CustomEvent<AnalyticsDebugRecord>;
      if (custom.detail) {
        setDebugEvents((prev) => [...prev.slice(-19), custom.detail]);
      }
    };
    window.addEventListener("abbalog:event-tracked", onTracked);
    return () => window.removeEventListener("abbalog:event-tracked", onTracked);
  }, [pathname]);

  const isAppRoute = pathname.startsWith("/app") || pathname.startsWith("/vitrine");
  const showBanner = consentState === "undecided" && !isAppRoute;
  const analyticsGranted = consentState.startsWith("1:");
  const adsGranted = consentState.endsWith(":1");
  const shouldLoadTags = analyticsGranted || adsGranted;

  return (
    <>
      {/* GTM por variável de ambiente — só carrega após consentimento explícito */}
      {gtmId && shouldLoadTags ? (
        <Script
          id="abba-gtm-script"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`,
          }}
        />
      ) : null}

      {/* GA4 direto por variável de ambiente (quando não via GTM) */}
      {ga4Id && !gtmId && analyticsGranted ? (
        <>
          <Script
            id="abba-ga4-src"
            src={`https://www.googletagmanager.com/gtag/js?id=${ga4Id}`}
            strategy="afterInteractive"
          />
          <Script
            id="abba-ga4-init"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4Id}',{anonymize_ip:true});`,
            }}
          />
        </>
      ) : null}

      {/* Banner de Consentimento LGPD */}
      {showBanner ? (
        <aside
          aria-label="Consentimento de cookies LGPD"
          style={{
            position: "fixed",
            left: "16px",
            right: "16px",
            bottom: "16px",
            zIndex: 60,
            maxWidth: "960px",
            margin: "0 auto",
            backgroundColor: "var(--abba-navy-deep)",
            color: "var(--abba-white)",
            border: "1px solid rgba(255,212,0,0.35)",
            borderRadius: "var(--radius-lg)",
            padding: "16px 20px",
            boxShadow: "0 20px 50px rgba(6,38,77,0.35)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "14px",
          }}
        >
          <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.5, maxWidth: "560px", color: "rgba(255,255,255,0.9)" }}>
            <strong>Privacidade e Cookies (LGPD):</strong> tags de medição (GA4) e
            publicidade (Google Ads) só disparam com sua autorização.{" "}
            <Link
              href="/cookies"
              style={{ color: "var(--abba-yellow)", textDecoration: "underline", fontWeight: 700 }}
            >
              Configurar preferências
            </Link>
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <button
              type="button"
              className="abba-btn abba-btn--a2-ghost"
              style={{ padding: "8px 14px", fontSize: "12px" }}
              onClick={() =>
                saveConsentPreferences({ analytics: false, advertising: false })
              }
            >
              Recusar opcionais
            </button>
            <button
              type="button"
              className="abba-btn abba-btn--a2-primary"
              style={{ padding: "8px 16px", fontSize: "12px", borderRadius: "var(--radius-md)" }}
              onClick={() =>
                saveConsentPreferences({ analytics: true, advertising: true })
              }
            >
              Aceitar cookies
            </button>
          </div>
        </aside>
      ) : null}

      {/* Painel de Depuração de Eventos (?debug_analytics=1) */}
      {debugOpen ? (
        <aside
          aria-label="Depurador de eventos GA4/GTM"
          style={{
            position: "fixed",
            right: "14px",
            top: "74px",
            zIndex: 70,
            width: "340px",
            maxWidth: "calc(100vw - 28px)",
            maxHeight: "340px",
            overflowY: "auto",
            backgroundColor: "var(--abba-black)",
            color: "var(--abba-white)",
            border: "1px solid var(--abba-yellow)",
            borderRadius: "var(--radius-md)",
            padding: "12px",
            fontFamily: "var(--font-mono)",
            fontSize: "11px",
            boxShadow: "0 16px 40px rgba(0,0,0,0.45)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
            <strong style={{ color: "var(--abba-yellow)" }}>
              DEBUG MEDIÇÃO ({debugEvents.length})
            </strong>
            <button
              type="button"
              onClick={() => setDebugOpen(false)}
              style={{ background: "none", border: "none", color: "var(--abba-on-dark)", cursor: "pointer" }}
            >
              ✕
            </button>
          </div>
          <div style={{ marginBottom: "8px", opacity: 0.8 }}>
            Consent: {consentState} · GTM: {gtmId || "[env vazio]"} · GA4:{" "}
            {ga4Id || "[env vazio]"}
          </div>
          {debugEvents.length === 0 ? (
            <div style={{ opacity: 0.7 }}>Aguardando eventos...</div>
          ) : (
            <div style={{ display: "grid", gap: "6px" }}>
              {debugEvents.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    padding: "6px",
                    borderRadius: "6px",
                    backgroundColor: "rgba(255,255,255,0.06)",
                  }}
                >
                  <div style={{ color: ev.sentToDataLayer ? "var(--abba-success-on-dark)" : "var(--abba-yellow)", fontWeight: 700 }}>
                    {ev.event} {ev.sentToDataLayer ? "✓ dataLayer" : "⊘ bloqueado LGPD"}
                  </div>
                  <div style={{ opacity: 0.8, wordBreak: "break-word" }}>
                    {JSON.stringify(ev.params)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      ) : null}
    </>
  );
}
