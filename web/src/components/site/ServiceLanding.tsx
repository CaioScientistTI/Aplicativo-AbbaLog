import Image from "next/image";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { FaqAccordion } from "@/components/site/FaqAccordion";
import { GuidedQuoteForm } from "@/components/site/GuidedQuoteForm";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { REAL_FLEET_GALLERY } from "@/design-system/tokens";
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildLocalBusinessSchema,
  buildServiceSchema,
} from "@/lib/seo";
import type { ServiceDefinition } from "@/lib/site-data";

export function ServiceLanding({ service }: { service: ServiceDefinition }) {
  const path = `/servicos/${service.slug}`;
  const featurePhoto =
    service.slug === "armazenagem"
      ? REAL_FLEET_GALLERY[3]
      : service.slug === "mudancas"
        ? REAL_FLEET_GALLERY[1]
        : REAL_FLEET_GALLERY[0];

  return (
    <>
      <JsonLd
        data={buildLocalBusinessSchema(
          service.schemaType === "MovingCompany" ? "MovingCompany" : "LocalBusiness"
        )}
      />
      <JsonLd
        data={buildServiceSchema({
          name: service.name,
          description: service.seoDescription,
          path,
        })}
      />
      <JsonLd data={buildFaqSchema(service.faqs)} />
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Início", path: "/" },
          { name: service.name, path },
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
                <Link href="/">Início</Link> / <span>{service.name}</span>
              </nav>

              <p className="s1-eyebrow">{service.eyebrow}</p>
              <h1 className="s1-h1">{service.headline}</h1>
              <p className="s1-lead">{service.lead}</p>

              <div
                style={{
                  borderRadius: "var(--radius-lg)",
                  overflow: "hidden",
                  border: "2px solid rgba(6,38,77,0.16)",
                  maxWidth: "540px",
                }}
              >
                <Image
                  src={featurePhoto.src}
                  alt={featurePhoto.alt}
                  width={featurePhoto.width}
                  height={featurePhoto.height}
                  priority
                  style={{ width: "100%", height: "230px", objectFit: "cover" }}
                />
              </div>
            </div>

            <GuidedQuoteForm
              defaultService={service.slug}
              title={`Cotação: ${service.shortLabel}`}
            />
          </div>
        </section>

        <section className="s1-section">
          <div className="abba-container">
            <p className="s1-section__eyebrow">Estrutura operacional</p>
            <h2 className="s1-h2">Como a Abba Log executa {service.name}</h2>

            <div className="s1-services-grid">
              {service.highlights.map((item, idx) => (
                <article key={item.title} className="s1-service-card">
                  <div>
                    <span
                      className="abba-badge abba-badge--yellow"
                      style={{ marginBottom: "14px" }}
                    >
                      0{idx + 1}
                    </span>
                    <h3
                      style={{
                        margin: "0 0 8px",
                        fontSize: "var(--text-lg)",
                        fontWeight: 800,
                        color: "var(--abba-navy)",
                      }}
                    >
                      {item.title}
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: "var(--text-sm)",
                        color: "var(--abba-muted)",
                        lineHeight: 1.6,
                      }}
                    >
                      {item.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="s1-section s1-section--surface">
          <div className="abba-container" style={{ maxWidth: "860px" }}>
            <p className="s1-section__eyebrow">FAQ · {service.shortLabel}</p>
            <h2 className="s1-h2" style={{ marginBottom: "var(--space-6)" }}>
              Dúvidas frequentes sobre {service.name}
            </h2>
            <FaqAccordion items={service.faqs} />
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
