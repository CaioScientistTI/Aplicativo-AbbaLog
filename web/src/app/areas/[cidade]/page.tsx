import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/JsonLd";
import { GuidedQuoteForm } from "@/components/site/GuidedQuoteForm";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import {
  buildBreadcrumbSchema,
  buildLocalBusinessSchema,
  buildPageMetadata,
} from "@/lib/seo";
import { CITY_AREAS, getCityArea, SERVICE_LIST } from "@/lib/site-data";

export function generateStaticParams() {
  return CITY_AREAS.map((city) => ({ cidade: city.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ cidade: string }>;
}): Promise<Metadata> {
  const { cidade } = await params;
  const area = getCityArea(cidade);
  if (!area) {
    return buildPageMetadata({
      title: "Área não encontrada | Abba Log Transportes",
      description: "Transportadora em Campinas atendendo todo o Brasil.",
      path: `/areas/${cidade}`,
      noIndex: true,
    });
  }
  return buildPageMetadata({
    title: `Transportadora em ${area.name}/${area.state} | Abba Log Transportes`,
    description: area.description,
    path: `/areas/${area.slug}`,
  });
}

export default async function AreaCidadePage({
  params,
}: {
  params: Promise<{ cidade: string }>;
}) {
  const { cidade } = await params;
  const area = getCityArea(cidade);
  if (!area) notFound();

  const path = `/areas/${area.slug}`;
  const isCampinas = area.slug === "campinas";

  return (
    <>
      <JsonLd data={buildLocalBusinessSchema("LocalBusiness")} />
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Início", path: "/" },
          { name: `${area.name}/${area.state}`, path },
        ])}
      />

      <SiteHeader ctaHref="#cotacao" />

      <main>
        <section className="s1-hero">
          <div className="abba-container s1-hero__grid">
            <div>
              <nav
                aria-label="Breadcrumb"
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "var(--abba-navy)",
                  marginBottom: "14px",
                  opacity: 0.85,
                }}
              >
                <Link href="/">Início</Link> /{" "}
                <span>
                  {area.name}/{area.state}
                </span>
              </nav>

              <p className="s1-eyebrow">{area.role} · Atendimento 24 horas</p>
              <h1 className="s1-h1">{area.headline}</h1>
              <p className="s1-lead">{area.description}</p>

              <div
                style={{
                  padding: "var(--space-4)",
                  borderRadius: "var(--radius-md)",
                  backgroundColor: "rgba(6, 38, 77, 0.08)",
                  border: "1px solid rgba(6, 38, 77, 0.16)",
                  fontSize: "var(--text-sm)",
                  fontWeight: 600,
                  color: "var(--abba-navy)",
                }}
              >
                {area.corridorNote}
              </div>
            </div>

            <GuidedQuoteForm
              defaultService="transporte-de-cargas"
              prefilledOrigin={isCampinas ? "Campinas / SP" : "Campinas / SP"}
              prefilledDestination={isCampinas ? "" : `${area.name} / ${area.state}`}
              title={`Cotar rota: ${area.name}/${area.state}`}
            />
          </div>
        </section>

        <section className="s1-section">
          <div className="abba-container">
            <p className="s1-section__eyebrow">Serviços disponíveis nesta rota</p>
            <h2 className="s1-h2">
              Atendimento completo para {area.name}/{area.state}
            </h2>
            <div className="s1-services-grid">
              {SERVICE_LIST.map((service) => (
                <article key={service.slug} className="s1-service-card">
                  <div>
                    <span
                      className="abba-badge abba-badge--yellow"
                      style={{ marginBottom: "12px" }}
                    >
                      {service.code}
                    </span>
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
                      }}
                    >
                      {service.lead}
                    </p>
                  </div>
                  <Link
                    href={`/servicos/${service.slug}`}
                    style={{
                      fontWeight: 800,
                      fontSize: "var(--text-sm)",
                      color: "var(--abba-navy)",
                    }}
                  >
                    Ver página do serviço →
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
