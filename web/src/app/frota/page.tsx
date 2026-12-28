import Image from "next/image";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { CONFIRMED_COMPANY_INFO, REAL_FLEET_GALLERY } from "@/design-system/tokens";
import { buildBreadcrumbSchema, buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Frota Real de Pequeno, Médio e Grande Porte | Abba Log Transportes",
  description:
    "Conheça a frota real da Abba Log Transportes em Campinas/SP: utilitários, caminhões baú e sider, carretas, plataforma e empilhadeira própria.",
  path: "/frota",
});

export default function FrotaPage() {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Início", path: "/" },
          { name: "Frota", path: "/frota" },
        ])}
      />
      <SiteHeader ctaHref="/#cotacao" />

      <main>
        <section className="s1-hero">
          <div className="abba-container">
            <nav aria-label="Breadcrumb" style={{ fontSize: "12px", fontWeight: 700, color: "var(--abba-navy)", marginBottom: "14px", opacity: 0.85 }}>
              <Link href="/">Início</Link> / <span>Frota</span>
            </nav>
            <p className="s1-eyebrow">Frota real · Zero fotos de banco de imagem</p>
            <h1 className="s1-h1" style={{ maxWidth: "780px" }}>
              Veículos de pequeno, médio e grande porte para cada perfil de carga.
            </h1>
            <p className="s1-lead" style={{ maxWidth: "680px" }}>
              {CONFIRMED_COMPANY_INFO.fleetSummary} Base no Terminal Intermodal de
              Cargas (TIC) em Campinas/SP com operação 24 horas para todo o Brasil.
            </p>
            <Link href="/#cotacao" className="abba-btn abba-btn--s1-primary abba-btn--lg">
              <span>Solicitar veículo para sua carga</span>
              <span className="abba-btn__arrow" aria-hidden="true">→</span>
            </Link>
          </div>
        </section>

        <section className="s1-section">
          <div className="abba-container">
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
                gap: "var(--space-6)",
              }}
            >
              {REAL_FLEET_GALLERY.map((photo) => (
                <figure
                  key={photo.src}
                  style={{
                    margin: 0,
                    borderRadius: "var(--radius-lg)",
                    overflow: "hidden",
                    border: "1px solid var(--abba-border)",
                    backgroundColor: "var(--abba-white)",
                  }}
                >
                  <Image
                    src={photo.src}
                    alt={photo.alt}
                    width={photo.width}
                    height={photo.height}
                    style={{ width: "100%", height: "230px", objectFit: "cover" }}
                  />
                  <figcaption style={{ padding: "var(--space-4)" }}>
                    <div style={{ fontWeight: 800, color: "var(--abba-navy)", fontSize: "var(--text-base)" }}>
                      {photo.label}
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: "var(--text-xs)", color: "var(--abba-muted)" }}>
                      {photo.alt}
                    </p>
                  </figcaption>
                </figure>
              ))}
            </div>

            <div
              className="s1-fact-card"
              style={{ marginTop: "var(--space-8)", backgroundColor: "var(--abba-surface)" }}
            >
              <div className="abba-label" style={{ marginBottom: "8px" }}>
                Especificações técnicas detalhadas por veículo
              </div>
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--abba-muted)" }}>
                Capacidade exata em toneladas, medidas internas de carroceria e
                configuração de eixos são confirmadas na cotação conforme o veículo
                alocado. Tabela técnica detalhada da frota:{" "}
                <span className="abba-badge abba-badge--pending">
                  [PREENCHER: dimensões e capacidades confirmadas pelo Marcelo]
                </span>
              </p>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
