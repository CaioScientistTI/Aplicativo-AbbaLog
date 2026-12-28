import { JsonLd } from "@/components/seo/JsonLd";
import { CookiePreferencesPanel } from "@/components/site/CookiePreferencesPanel";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { buildBreadcrumbSchema, buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Política de Cookies e Consentimento | Abba Log Transportes",
  description:
    "Saiba como a Abba Log utiliza cookies essenciais, de medição e de publicidade, e gerencie seu consentimento LGPD.",
  path: "/cookies",
});

export default function CookiesPage() {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Início", path: "/" },
          { name: "Cookies", path: "/cookies" },
        ])}
      />
      <SiteHeader ctaHref="/#cotacao" />

      <main className="s1-section">
        <div className="abba-container" style={{ maxWidth: "820px", display: "grid", gap: "var(--space-6)" }}>
          <div>
            <p className="s1-section__eyebrow">Transparência e Consent Mode v2</p>
            <h1 className="s1-h1" style={{ fontSize: "var(--text-3xl)" }}>
              Política de Cookies
            </h1>
            <p style={{ color: "var(--abba-muted)", fontSize: "var(--text-sm)", lineHeight: 1.65 }}>
              Por padrão, cookies de análise e publicidade ficam bloqueados até sua
              escolha explícita. Você pode alterar ou revogar o consentimento a
              qualquer momento abaixo.
            </p>
          </div>

          <CookiePreferencesPanel />
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
