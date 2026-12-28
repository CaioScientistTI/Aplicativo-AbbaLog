import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { ContactChannels } from "@/components/site/ContactChannels";
import { GuidedQuoteForm } from "@/components/site/GuidedQuoteForm";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import {
  buildBreadcrumbSchema,
  buildLocalBusinessSchema,
  buildPageMetadata,
} from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Contato Comercial 24h | Abba Log Transportes Campinas",
  description:
    "Fale com a Abba Log Transportes no TIC Campinas/SP. Atendimento 24 horas para cotações de frete, armazenagem e mudanças em todo o Brasil.",
  path: "/contato",
});

export default function ContatoPage() {
  return (
    <>
      <JsonLd data={buildLocalBusinessSchema("LocalBusiness")} />
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Início", path: "/" },
          { name: "Contato", path: "/contato" },
        ])}
      />
      <SiteHeader ctaHref="#cotacao" />

      <main>
        <section className="s1-hero">
          <div className="abba-container s1-hero__grid">
            <div>
              <nav aria-label="Breadcrumb" style={{ fontSize: "12px", fontWeight: 700, color: "var(--abba-navy)", marginBottom: "14px", opacity: 0.85 }}>
                <Link href="/">Início</Link> / <span>Contato</span>
              </nav>
              <p className="s1-eyebrow">Atendimento 24 horas · TIC Campinas/SP</p>
              <h1 className="s1-h1">Fale direto com a equipe da Abba Log.</h1>
              <p className="s1-lead">
                Para receber orçamento mais rápido, preencha a cotação guiada ao
                lado — ou entre em contato diretamente pelos nossos canais abaixo.
              </p>
              <ContactChannels />
            </div>

            <GuidedQuoteForm title="Cotação rápida via contato" />
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
