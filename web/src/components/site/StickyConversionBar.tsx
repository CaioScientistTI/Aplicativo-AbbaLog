"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getConsentPreferences, trackEvent } from "@/lib/attribution";
import { SITE_CONFIG } from "@/lib/site-data";

function subscribeConsent(cb: () => void) {
  window.addEventListener("abbalog:consent-updated", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("abbalog:consent-updated", cb);
    window.removeEventListener("storage", cb);
  };
}

/** Barra fixa mobile: ligar, WhatsApp e cotação. Oculta no app, no portal, enquanto o banner LGPD aguarda decisão ou quando #cotacao está visível. */
export function StickyConversionBar() {
  const pathname = usePathname() || "/";
  const [quoteVisibility, setQuoteVisibility] = useState<{ path: string; inView: boolean }>({
    path: pathname,
    inView: false,
  });
  const consent = useSyncExternalStore(
    subscribeConsent,
    () => (getConsentPreferences() ? "decided" : "undecided"),
    () => "ssr"
  );

  useEffect(() => {
    const target = document.getElementById("cotacao");
    if (!target || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setQuoteVisibility({ path: pathname, inView: Boolean(entries[0]?.isIntersecting) });
      },
      { threshold: 0.12 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [pathname]);

  const quoteInView = quoteVisibility.path === pathname && quoteVisibility.inView;

  if (pathname.startsWith("/app") || pathname.startsWith("/vitrine") || pathname.startsWith("/rastreio")) return null;
  if (consent !== "decided" || quoteInView) return null;

  const wa = SITE_CONFIG.getWhatsappPrimaryDigits();
  const tel = `tel:+55${SITE_CONFIG.officePhone.replace(/\D/g, "")}`;
  const waText = encodeURIComponent(
    `Olá, Abba Log! Vim pela página ${pathname} e quero cotar um frete.`
  );
  const hasQuoteForm =
    pathname === "/" ||
    pathname.startsWith("/servicos/") ||
    pathname.startsWith("/areas/") ||
    pathname.startsWith("/rotas/") ||
    pathname.startsWith("/guias/") ||
    pathname === "/frete-campinas" ||
    pathname === "/transporte-de-cargas-campinas";
  const btn: React.CSSProperties = {
    flex: 1,
    textAlign: "center",
    padding: "12px 6px",
    fontWeight: 800,
    fontSize: 14,
    borderRadius: 10,
    textDecoration: "none",
  };
  return (
    <>
      <div className="mob-only" style={{ height: 84 }} aria-hidden="true" />
      <div
        className="mob-only"
        style={{
          position: "fixed",
          left: 10,
          right: 10,
          bottom: "calc(10px + env(safe-area-inset-bottom))",
          zIndex: 55,
          gap: 8,
          padding: 8,
          borderRadius: 16,
          background: "rgba(6,38,77,0.96)",
          boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
        }}
        aria-label="Ações rápidas de contato"
      >
        <a href={tel} style={{ ...btn, background: "var(--abba-on-dark)", color: "var(--abba-navy)" }}
          onClick={() => trackEvent("call_click", { source_page: pathname, channel: "sticky_bar" })}>
          Ligar agora
        </a>
        <a href={`https://wa.me/${wa}?text=${waText}`} target="_blank" rel="noopener noreferrer"
          style={{ ...btn, background: "var(--abba-whatsapp)", color: "var(--abba-navy)" }}
          onClick={() => trackEvent("whatsapp_click", { source_page: pathname, channel: "sticky_bar" })}>
          WhatsApp
        </a>
        <Link href={hasQuoteForm ? "#cotacao" : "/#cotacao"} style={{ ...btn, background: "var(--abba-yellow)", color: "var(--abba-navy)" }}>
          Cotação
        </Link>
      </div>
    </>
  );
}
