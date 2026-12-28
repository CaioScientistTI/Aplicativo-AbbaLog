"use client";

import { trackEvent } from "@/lib/attribution";
import { formatBrazilPhone, SITE_CONFIG } from "@/lib/site-data";

export function ContactChannels() {
  const waPrimary = SITE_CONFIG.getWhatsappPrimaryDigits();
  const waSecondary = SITE_CONFIG.getWhatsappSecondaryDigits();

  return (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      <div className="s1-fact-card">
        <div className="abba-label">WhatsApp Comercial Principal (24h)</div>
        {waPrimary ? (
          <a
            href={`https://wa.me/${waPrimary}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackEvent("whatsapp_click", {
                source_page: "/contato",
                channel: "contact_primary",
              })
            }
            className="abba-btn abba-btn--s1-primary"
            style={{ marginTop: "10px" }}
          >
            <span>WhatsApp {formatBrazilPhone(waPrimary)}</span>
            <span className="abba-btn__arrow" aria-hidden="true">→</span>
          </a>
        ) : (
          <div style={{ marginTop: "8px" }}>
            <span className="abba-badge abba-badge--pending">
              [PREENCHER: NEXT_PUBLIC_WHATSAPP_PRIMARY]
            </span>
          </div>
        )}
      </div>

      {waSecondary ? (
        <div className="s1-fact-card">
          <div className="abba-label">WhatsApp Comercial Secundário</div>
          <a
            href={`https://wa.me/${waSecondary}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackEvent("whatsapp_click", {
                source_page: "/contato",
                channel: "contact_secondary",
              })
            }
            className="abba-btn abba-btn--s1-outline"
            style={{ marginTop: "10px" }}
          >
            <span>WhatsApp {formatBrazilPhone(waSecondary)}</span>
          </a>
        </div>
      ) : null}

      <div className="s1-fact-card">
        <div className="abba-label">Telefones por setor (Folder oficial)</div>
        <div style={{ display: "grid", gap: "8px", marginTop: "10px", fontSize: "var(--text-sm)" }}>
          <a
            href={`tel:+55${SITE_CONFIG.logisticsPhone.replace(/\D/g, "")}`}
            onClick={() =>
              trackEvent("call_click", {
                source_page: "/contato",
                channel: "logistics_phone",
              })
            }
            style={{ fontWeight: 700, color: "var(--abba-navy)" }}
          >
            Setor Logístico: {SITE_CONFIG.logisticsPhone}
          </a>
          <a
            href={`tel:+55${SITE_CONFIG.salesPhone.replace(/\D/g, "")}`}
            onClick={() =>
              trackEvent("call_click", {
                source_page: "/contato",
                channel: "sales_phone",
              })
            }
            style={{ fontWeight: 700, color: "var(--abba-navy)" }}
          >
            Setor de Vendas: {SITE_CONFIG.salesPhone}
          </a>
          <a
            href={`tel:+55${SITE_CONFIG.officePhone.replace(/\D/g, "")}`}
            onClick={() =>
              trackEvent("call_click", {
                source_page: "/contato",
                channel: "office_phone",
              })
            }
            style={{ fontWeight: 700, color: "var(--abba-navy)" }}
          >
            Escritório: {SITE_CONFIG.officePhone}
          </a>
        </div>
      </div>

      <div className="s1-fact-card">
        <div className="abba-label">E-mails e endereço</div>
        <div style={{ display: "grid", gap: "4px", marginTop: "8px", fontSize: "var(--text-sm)", color: "var(--abba-ink)" }}>
          {SITE_CONFIG.emails.map((mail) => (
            <a key={mail} href={`mailto:${mail}`} style={{ color: "var(--abba-cyan)", fontWeight: 700 }}>
              {mail}
            </a>
          ))}
          <p style={{ margin: "6px 0 0", color: "var(--abba-muted)", fontSize: "var(--text-xs)" }}>
            {SITE_CONFIG.streetAddress} — {SITE_CONFIG.neighborhood}, {SITE_CONFIG.city}/{SITE_CONFIG.state} · CNPJ {SITE_CONFIG.cnpj}
          </p>
        </div>
      </div>
    </div>
  );
}
