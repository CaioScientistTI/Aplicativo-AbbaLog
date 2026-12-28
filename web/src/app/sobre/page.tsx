import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { BrazilHubMap } from "@/components/site/BrazilHubMap";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import {
  buildBreadcrumbSchema,
  buildLocalBusinessSchema,
  buildPageMetadata,
} from "@/lib/seo";
import { SITE_CONFIG } from "@/lib/site-data";

export const metadata = buildPageMetadata({
  title: "Sobre a Abba Log Transportes | Campinas/SP",
  description:
    "Conheça a Abba Log Transportes (CNPJ 09.073.173/0001-04), sediada no Terminal Intermodal de Cargas (TIC) em Campinas/SP, com atendimento 24 horas para todo o Brasil.",
  path: "/sobre",
});

export default function SobrePage() {
  return (
    <>
      <JsonLd data={buildLocalBusinessSchema("LocalBusiness")} />
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Início", path: "/" },
          { name: "Sobre", path: "/sobre" },
        ])}
      />
      <SiteHeader ctaHref="/#cotacao" />

      <main>
        <section className="s1-hero">
          <div className="abba-container">
            <nav aria-label="Breadcrumb" style={{ fontSize: "12px", fontWeight: 700, color: "var(--abba-navy)", marginBottom: "14px", opacity: 0.85 }}>
              <Link href="/">Início</Link> / <span>Sobre</span>
            </nav>
            <p className="s1-eyebrow">Institucional · Dados verificáveis</p>
            <h1 className="s1-h1" style={{ maxWidth: "780px" }}>
              Abba Log Transportes: base no TIC Campinas com alcance em todo o Brasil.
            </h1>
            <p className="s1-lead" style={{ maxWidth: "680px" }}>
              Atuamos em transporte rodoviário de cargas, armazenagem/crossdocking e
              mudanças residenciais e comerciais, unindo frota real e controle
              operacional digital.
            </p>
          </div>
        </section>

        <section className="s1-section">
          <div className="abba-container s1-fleet-grid">
            <div style={{ display: "grid", gap: "var(--space-4)" }}>
              <h2 className="s1-h2">Dados cadastrais e operacionais confirmados</h2>
              <div className="s1-facts-grid">
                <div className="s1-fact-card">
                  <div className="abba-label">Razão / Marca</div>
                  <div style={{ fontWeight: 800, color: "var(--abba-navy)", marginTop: "4px" }}>
                    {SITE_CONFIG.brandName}
                  </div>
                </div>
                <div className="s1-fact-card">
                  <div className="abba-label">CNPJ</div>
                  <div style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--abba-navy)", marginTop: "4px" }}>
                    {SITE_CONFIG.cnpj}
                  </div>
                </div>
                <div className="s1-fact-card">
                  <div className="abba-label">Endereço</div>
                  <div style={{ fontWeight: 700, color: "var(--abba-navy)", marginTop: "4px", fontSize: "var(--text-sm)" }}>
                    {SITE_CONFIG.streetAddress} — {SITE_CONFIG.neighborhood}, {SITE_CONFIG.city}/{SITE_CONFIG.state}
                  </div>
                </div>
                <div className="s1-fact-card">
                  <div className="abba-label">Funcionamento</div>
                  <div style={{ fontWeight: 800, color: "var(--abba-navy)", marginTop: "4px" }}>
                    {SITE_CONFIG.hours} · {SITE_CONFIG.coverage}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "8px" }}>
                <Link href="/#cotacao" className="abba-btn abba-btn--s1-primary">
                  <span>Fazer cotação guiada</span>
                  <span className="abba-btn__arrow" aria-hidden="true">→</span>
                </Link>
                <Link href="/contato" className="abba-btn abba-btn--s1-outline">
                  Ver canais de contato
                </Link>
              </div>
            </div>

            <BrazilHubMap />
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
