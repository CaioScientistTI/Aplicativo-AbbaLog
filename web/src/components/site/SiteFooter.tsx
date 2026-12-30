"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/attribution";
import { formatBrazilPhone, SITE_CONFIG } from "@/lib/site-data";

export function SiteFooter() {
  const pathname = usePathname() || "/";
  const waPrimary = SITE_CONFIG.getWhatsappPrimaryDigits();
  const waSecondary = SITE_CONFIG.getWhatsappSecondaryDigits();

  return (
    <footer
      style={{
        backgroundColor: "var(--abba-navy-deep)",
        color: "var(--abba-white)",
      }}
    >
      {/* Faixa CTA final */}
      <div
        style={{
          borderBottom: "1px solid var(--abba-navy-border)",
          padding: "var(--space-10) 0",
        }}
      >
        <div
          className="abba-container"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "var(--space-6)",
          }}
        >
          <div style={{ maxWidth: "560px" }}>
            <span
              className="abba-badge abba-badge--yellow"
              style={{ marginBottom: "10px" }}
            >
              Atendimento 24 horas · Todo o Brasil
            </span>
            <h2
              style={{
                margin: 0,
                fontSize: "var(--text-2xl)",
                fontWeight: 800,
                letterSpacing: "var(--tracking-snug)",
              }}
            >
              Precisa cotar frete, armazenagem ou mudança?
            </h2>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
            <Link href="/#cotacao" className="abba-btn abba-btn--a2-primary">
              <span>Iniciar cotação guiada</span>
              <span className="abba-btn__arrow" aria-hidden="true">
                →
              </span>
            </Link>
            <Link href="/app" className="abba-btn abba-btn--a2-ghost">
              <span>Abrir App da Equipe</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Colunas institucionais */}
      <div className="abba-container" style={{ padding: "var(--space-10) var(--space-8)" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "var(--space-8)",
            fontSize: "var(--text-xs)",
          }}
        >
          <div style={{ display: "grid", gap: "8px", alignContent: "start" }}>
            <div style={{ fontSize: "var(--text-lg)", fontWeight: 800 }}>
              <span>ABBA </span>
              <span style={{ color: "var(--abba-cyan-bright)" }}>log</span>
            </div>
            <p style={{ margin: 0, color: "var(--abba-on-dark-78)", lineHeight: 1.6 }}>
              {SITE_CONFIG.streetAddress} — {SITE_CONFIG.neighborhood},{" "}
              {SITE_CONFIG.city}/{SITE_CONFIG.state}.
            </p>
            <p style={{ margin: 0, fontFamily: "var(--font-mono)", color: "rgba(255,255,255,0.86)" }}>
              CNPJ: {SITE_CONFIG.cnpj}
            </p>
            <p style={{ margin: 0, color: "var(--abba-yellow)", fontWeight: 700 }}>
              {SITE_CONFIG.hours} · {SITE_CONFIG.coverage}
            </p>
          </div>

          <div style={{ display: "grid", gap: "8px", alignContent: "start" }}>
            <div className="a2-metric-label">Serviços</div>
            <Link href="/servicos/transporte-de-cargas">Transporte de Cargas</Link>
            <Link href="/servicos/armazenagem">Armazenagem e Crossdocking</Link>
            <Link href="/servicos/mudancas">Mudanças Residenciais e Comerciais</Link>
            <Link href="/areas/campinas">Transportadora em Campinas</Link>
            <Link href="/frete-campinas">Frete em Campinas</Link>
            <Link href="/transporte-de-cargas-campinas">Transporte de Cargas Campinas</Link>
            <Link href="/rotas/campinas-sao-paulo">Frete Campinas → São Paulo</Link>
            <Link href="/guias/quanto-custa-frete-campinas-sao-paulo">Quanto custa o frete?</Link>
          </div>

          <div style={{ display: "grid", gap: "8px", alignContent: "start" }}>
            <div className="a2-metric-label">Institucional e LGPD</div>
            <Link href="/frota">Nossa Frota Real</Link>
            <Link href="/sobre">Sobre a Abba Log</Link>
            <Link href="/contato">Contato Comercial</Link>
            <Link href="/privacidade">Política de Privacidade</Link>
            <Link href="/cookies">Política de Cookies</Link>
            <a href="https://www.instagram.com/abbalogtransportes/" target="_blank" rel="noopener noreferrer">Instagram @abbalogtransportes</a>
          </div>

          <div style={{ display: "grid", gap: "8px", alignContent: "start" }}>
            <div className="a2-metric-label">Atendimento Comercial</div>
            {waPrimary ? (
              <a
                href={`https://wa.me/${waPrimary}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackEvent("whatsapp_click", {
                    source_page: pathname,
                    channel: "footer_primary",
                  })
                }
                style={{ color: "var(--abba-yellow)", fontWeight: 700 }}
              >
                WhatsApp 1: {formatBrazilPhone(waPrimary)}
              </a>
            ) : (
              <span style={{ color: "var(--abba-on-dark-78)", fontSize: "13px" }}>
                WhatsApp comercial disponível pelo telefone abaixo
              </span>
            )}

            {waSecondary ? (
              <a
                href={`https://wa.me/${waSecondary}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackEvent("whatsapp_click", {
                    source_page: pathname,
                    channel: "footer_secondary",
                  })
                }
                style={{ color: "rgba(255,255,255,0.9)", fontWeight: 600 }}
              >
                WhatsApp 2: {formatBrazilPhone(waSecondary)}
              </a>
            ) : null}

            <a
              href={`tel:+55${SITE_CONFIG.officePhone.replace(/\D/g, "")}`}
              onClick={() =>
                trackEvent("call_click", {
                  source_page: pathname,
                  channel: "footer_office",
                })
              }
              style={{ color: "rgba(255,255,255,0.82)" }}
            >
              Escritório: {SITE_CONFIG.officePhone}
            </a>

            <span style={{ color: "var(--abba-on-dark-72)" }}>
              {SITE_CONFIG.emails[0]}
            </span>
          </div>
        </div>
      </div>

      <div
        style={{
          borderTop: "1px solid var(--abba-navy-border)",
          padding: "var(--space-4) 0",
          fontSize: "12px",
          color: "rgba(255,255,255,0.62)",
        }}
      >
        <div
          className="abba-container"
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: "8px",
          }}
        >
          <span>© 2026 {SITE_CONFIG.brandName}. Todos os direitos reservados.</span>
          <span>CNPJ {SITE_CONFIG.cnpj} · TIC Campinas/SP</span>
        </div>
      </div>
    </footer>
  );
}
