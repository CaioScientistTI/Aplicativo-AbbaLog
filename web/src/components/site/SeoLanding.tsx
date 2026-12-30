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
import { ALL_SEO_PAGES, type SeoPageDefinition } from "@/lib/seo-pages";

export function SeoLanding({ page }: { page: SeoPageDefinition }) {
  const photo = REAL_FLEET_GALLERY[0];
  const idx = ALL_SEO_PAGES.findIndex((p) => p.path === page.path);
  const related = Array.from({ length: 6 }, (_, i) => ALL_SEO_PAGES[(idx + 1 + i) % ALL_SEO_PAGES.length]);
  return (
    <>
      <JsonLd data={buildLocalBusinessSchema()} />
      <JsonLd data={buildServiceSchema({ name: page.headline, description: page.description, path: page.path })} />
      <JsonLd data={buildFaqSchema(page.faqs)} />
      <JsonLd data={buildBreadcrumbSchema([{ name: "Início", path: "/" }, { name: page.eyebrow, path: page.path }])} />
      <SiteHeader ctaHref="#cotacao" />
      <main>
        <section className="s1-hero">
          <div className="abba-container s1-hero__grid">
            <div>
              <nav aria-label="Breadcrumb" style={{ fontSize: 12, fontWeight: 700, marginBottom: 14 }}>
                <Link href="/">Início</Link> / <span>{page.eyebrow}</span>
              </nav>
              <p className="s1-eyebrow">{page.eyebrow}</p>
              <h1 className="s1-h1">{page.headline}</h1>
              <p className="s1-lead">{page.lead}</p>
              <div style={{ borderRadius: "var(--radius-lg)", overflow: "hidden", maxWidth: 540 }}>
                <Image src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} priority style={{ width: "100%", height: 230, objectFit: "cover" }} />
              </div>
            </div>
            <GuidedQuoteForm defaultService={page.service} prefilledDestination={page.destination ?? ""} title="Cotação guiada Abba Log" />
          </div>
        </section>
        <section className="s1-section">
          <div className="abba-container">
            <div className="s1-services-grid">
              {page.highlights.map((item, idx) => (
                <article key={item.title} className="s1-service-card">
                  <span className="abba-badge abba-badge--yellow" style={{ marginBottom: 14 }}>0{idx + 1}</span>
                  <h2 style={{ margin: "0 0 8px", fontSize: "var(--text-lg)", fontWeight: 800 }}>{item.title}</h2>
                  <p style={{ margin: 0, fontSize: "var(--text-sm)", lineHeight: 1.6 }}>{item.description}</p>
                </article>
              ))}
            </div>
            <div style={{ maxWidth: 860, marginTop: 40, display: "grid", gap: 28 }}>
              {page.sections.map((s) => (
                <article key={s.title}>
                  <h2 className="s1-h2">{s.title}</h2>
                  <p style={{ lineHeight: 1.7 }}>{s.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section className="s1-section s1-section--surface">
          <div className="abba-container" style={{ maxWidth: 860 }}>
            <h2 className="s1-h2">Dúvidas frequentes</h2>
            <FaqAccordion items={page.faqs} />
            <h2 className="s1-h2" style={{ marginTop: 40 }}>Rotas e guias relacionados</h2>
            <ul style={{ lineHeight: 2 }}>
              {related.map((p) => (
                <li key={p.path}><Link href={p.path}>{p.title}</Link></li>
              ))}
            </ul>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
