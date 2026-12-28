import Image from "next/image";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { BrazilHubMap } from "@/components/site/BrazilHubMap";
import { FaqAccordion } from "@/components/site/FaqAccordion";
import { GuidedQuoteForm } from "@/components/site/GuidedQuoteForm";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { CONFIRMED_COMPANY_INFO, REAL_FLEET_GALLERY } from "@/design-system/tokens";
import {
  buildFaqSchema,
  buildLocalBusinessSchema,
  buildPageMetadata,
} from "@/lib/seo";
import { CITY_AREAS, HOME_FAQS, SERVICE_LIST, SITE_CONFIG } from "@/lib/site-data";

export const metadata = buildPageMetadata({
  title: "Abba Log Transportes | Transportadora em Campinas para Todo o Brasil",
  description:
    "Transporte de cargas, armazenagem/crossdocking e mudanças a partir do TIC Campinas/SP para todo o Brasil. Frota de pequeno, médio e grande porte. Atendimento 24 horas.",
  path: "/",
});

export default function HomePage() {
  const heroFleet = REAL_FLEET_GALLERY[0];
  const galleryFleet = REAL_FLEET_GALLERY.slice(1);

  return (
    <>
      <JsonLd data={buildLocalBusinessSchema("LocalBusiness")} />
      <JsonLd data={buildFaqSchema(HOME_FAQS)} />

      <SiteHeader ctaHref="/#cotacao" />

      <main>
        {/* Hero S1-A · Editorial Amarelo + Cotação Guiada Acima da Dobra */}
        <section className="s1-hero">
          <div className="abba-container s1-hero__grid">
            <div>
              <p className="s1-eyebrow">
                {SITE_CONFIG.neighborhood} · {SITE_CONFIG.city}/{SITE_CONFIG.state} ·{" "}
                Atendimento {SITE_CONFIG.hours}
              </p>
              <h1 className="s1-h1">
                Transporte de cargas e logística em Campinas com frota própria de
                pequeno, médio e grande porte.
              </h1>
              <p className="s1-lead">
                {CONFIRMED_COMPANY_INFO.fleetSummary} Atendimento 24 horas para
                todo o Brasil, com cotação guiada que organiza origem, destino,
                carga e data antes do WhatsApp.
              </p>

              <div className="s1-actions">
                <a href="#cotacao" className="abba-btn abba-btn--s1-primary abba-btn--lg">
                  <span>Fazer cotação guiada</span>
                  <span className="abba-btn__arrow" aria-hidden="true">
                    →
                  </span>
                </a>
                <Link href="/frota" className="abba-btn abba-btn--s1-outline abba-btn--lg">
                  Conhecer a frota real
                </Link>
              </div>

              <div className="s1-proofs">
                <div>
                  <div className="s1-proof__label">Base Operacional</div>
                  <div className="s1-proof__value">TIC · Campinas/SP</div>
                </div>
                <div>
                  <div className="s1-proof__label">Atendimento</div>
                  <div className="s1-proof__value">24 horas por dia</div>
                </div>
                <div>
                  <div className="s1-proof__label">Abrangência</div>
                  <div className="s1-proof__value">Todo o Brasil</div>
                </div>
              </div>
            </div>

            <GuidedQuoteForm defaultService="transporte-de-cargas" />
          </div>
        </section>

        {/* Faixa fotográfica real da frota (LCP) */}
        <section className="abba-container" style={{ paddingTop: "var(--space-10)" }}>
          <div className="s1-fleet-banner">
            <Image
              src={heroFleet.src}
              alt={heroFleet.alt}
              width={heroFleet.width}
              height={heroFleet.height}
              priority
            />
            <div className="s1-fleet-banner__scrim" aria-hidden="true" />
            <div className="s1-fleet-banner__content">
              <span
                className="abba-badge abba-badge--yellow"
                style={{ marginBottom: "10px" }}
              >
                Frota real Abba Log
              </span>
              <h2
                style={{
                  margin: "0 0 6px",
                  fontSize: "var(--text-xl)",
                  fontWeight: 800,
                  lineHeight: 1.2,
                }}
              >
                Operação dedicada para cargas leves, médias e pesadas.
              </h2>
              <p style={{ margin: 0, fontSize: "var(--text-xs)", opacity: 0.92 }}>
                {SITE_CONFIG.streetAddress} · {SITE_CONFIG.neighborhood} ·{" "}
                {SITE_CONFIG.city}/{SITE_CONFIG.state}
              </p>
            </div>
          </div>
        </section>

        {/* Parte 4 · Serviços SEO */}
        <section id="servicos" className="s1-section">
          <div className="abba-container">
            <p className="s1-section__eyebrow">Serviços · Soluções por operação</p>
            <h2 className="s1-h2">
              Operação estruturada para cada necessidade logística
            </h2>

            <div className="s1-services-grid">
              {SERVICE_LIST.map((service) => (
                <article key={service.slug} className="s1-service-card">
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        marginBottom: "var(--space-4)",
                      }}
                    >
                      <span className="abba-badge abba-badge--yellow">
                        {service.code}
                      </span>
                      <span
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontSize: "11px",
                          color: "var(--abba-muted)",
                        }}
                      >
                        {service.shortLabel}
                      </span>
                    </div>
                    <h3
                      style={{
                        margin: "0 0 8px",
                        fontSize: "var(--text-lg)",
                        fontWeight: 800,
                        color: "var(--abba-navy)",
                      }}
                    >
                      {service.name}
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: "var(--text-sm)",
                        color: "var(--abba-muted)",
                        lineHeight: 1.55,
                      }}
                    >
                      {service.lead}
                    </p>
                  </div>

                  <Link
                    href={`/servicos/${service.slug}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "var(--text-sm)",
                      fontWeight: 800,
                      color: "var(--abba-navy)",
                    }}
                  >
                    Ver detalhes e cotar{" "}
                    <span style={{ color: "var(--abba-cyan)" }} aria-hidden="true">
                      →
                    </span>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Parte 4 · Frota Real + Transparência Operacional */}
        <section id="frota" className="s1-section s1-section--surface">
          <div className="abba-container s1-fleet-grid">
            <div>
              <p className="s1-section__eyebrow">Frota real · TIC Campinas/SP</p>
              <h2 className="s1-h2">
                Transparência operacional do orçamento à entrega
              </h2>
              <p
                style={{
                  marginTop: "var(--space-4)",
                  fontSize: "var(--text-sm)",
                  color: "var(--abba-muted)",
                  lineHeight: 1.6,
                }}
              >
                {CONFIRMED_COMPANY_INFO.fleetSummary} Contamos ainda com apoio
                de empilhadeira para agilizar carga e descarga no pátio.
              </p>

              <div className="s1-facts-grid">
                <div className="s1-fact-card">
                  <div className="abba-label">Base operacional</div>
                  <div style={{ fontSize: "var(--text-sm)", fontWeight: 800, color: "var(--abba-navy)", marginTop: "4px" }}>
                    {SITE_CONFIG.streetAddress}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--abba-muted)", marginTop: "2px" }}>
                    TIC · Campinas/SP
                  </div>
                </div>

                <div className="s1-fact-card">
                  <div className="abba-label">Atendimento</div>
                  <div style={{ fontSize: "var(--text-sm)", fontWeight: 800, color: "var(--abba-navy)", marginTop: "4px" }}>
                    {SITE_CONFIG.hours}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--abba-muted)", marginTop: "2px" }}>
                    Comercial e operacional
                  </div>
                </div>

                <div className="s1-fact-card">
                  <div className="abba-label">Abrangência</div>
                  <div style={{ fontSize: "var(--text-sm)", fontWeight: 800, color: "var(--abba-navy)", marginTop: "4px" }}>
                    {SITE_CONFIG.coverage}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--abba-muted)", marginTop: "2px" }}>
                    Saída hub Campinas/SP
                  </div>
                </div>

                <div className="s1-fact-card">
                  <div className="abba-label">CNPJ Oficial</div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--abba-navy)", marginTop: "4px" }}>
                    {SITE_CONFIG.cnpj}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--abba-muted)", marginTop: "2px" }}>
                    Cadastro verificável
                  </div>
                </div>
              </div>

              <div style={{ marginTop: "var(--space-6)" }}>
                <Link href="/frota" className="abba-btn abba-btn--s1-primary">
                  <span>Ver página completa da frota</span>
                  <span className="abba-btn__arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
              </div>
            </div>

            <div className="s1-photo-mosaic">
              {galleryFleet.map((photo) => (
                <figure key={photo.src} className="s1-photo-tile" style={{ margin: 0 }}>
                  <Image
                    src={photo.src}
                    alt={photo.alt}
                    width={photo.width}
                    height={photo.height}
                  />
                  <figcaption className="s1-photo-tile__caption">
                    {photo.label}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Abrangência Nacional + Rotas SEO + FAQ */}
        <section id="areas" className="s1-section">
          <div className="abba-container s1-fleet-grid">
            <div style={{ display: "grid", gap: "var(--space-5)" }}>
              <BrazilHubMap />

              <div>
                <p className="s1-section__eyebrow">Principais corredores atendidos</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "8px" }}>
                  {CITY_AREAS.map((city) => (
                    <Link
                      key={city.slug}
                      href={`/areas/${city.slug}`}
                      className="state-pill"
                      style={{ textDecoration: "none" }}
                    >
                      {city.name}/{city.state}
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="s1-section__eyebrow">Dúvidas frequentes</p>
              <h2 className="s1-h2" style={{ marginBottom: "var(--space-5)" }}>
                Perguntas comuns antes de contratar o transporte
              </h2>
              <FaqAccordion items={HOME_FAQS} />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
