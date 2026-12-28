import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { buildBreadcrumbSchema, buildPageMetadata } from "@/lib/seo";
import { SITE_CONFIG } from "@/lib/site-data";

export const metadata = buildPageMetadata({
  title: "Política de Privacidade e LGPD | Abba Log Transportes",
  description:
    "Política de Privacidade e proteção de dados (LGPD) do site institucional e do aplicativo operacional da Abba Log Transportes.",
  path: "/privacidade",
});

export default function PrivacidadePage() {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Início", path: "/" },
          { name: "Privacidade", path: "/privacidade" },
        ])}
      />
      <SiteHeader ctaHref="/#cotacao" />

      <main className="s1-section">
        <div className="abba-container" style={{ maxWidth: "820px", display: "grid", gap: "var(--space-6)" }}>
          <div>
            <p className="s1-section__eyebrow">LGPD · Lei nº 13.709/2018</p>
            <h1 className="s1-h1" style={{ fontSize: "var(--text-3xl)" }}>
              Política de Privacidade
            </h1>
            <p style={{ color: "var(--abba-muted)", fontSize: "var(--text-sm)" }}>
              Controladora: <strong>{SITE_CONFIG.brandName}</strong> (CNPJ{" "}
              {SITE_CONFIG.cnpj}), sediada em {SITE_CONFIG.streetAddress} —{" "}
              {SITE_CONFIG.neighborhood}, {SITE_CONFIG.city}/{SITE_CONFIG.state}.
            </p>
          </div>

          <section className="s1-fact-card">
            <h2 style={{ margin: "0 0 8px", fontSize: "var(--text-lg)", color: "var(--abba-navy)" }}>
              1. Dados coletados na Cotação Guiada (Site)
            </h2>
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--abba-muted)", lineHeight: 1.65 }}>
              Coletamos apenas os dados fornecidos voluntariamente para elaborar seu
              orçamento: serviço, origem, destino, características da carga, data
              desejada, nome/empresa, WhatsApp e parâmetros de origem da campanha
              (UTM e gclid) para medição comercial.
            </p>
          </section>

          <section className="s1-fact-card">
            <h2 style={{ margin: "0 0 8px", fontSize: "var(--text-lg)", color: "var(--abba-navy)" }}>
              2. Dados no Aplicativo Operacional (/app)
            </h2>
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--abba-muted)", lineHeight: 1.65 }}>
              Para funcionários cadastrados e aprovados pelo gestor, o aplicativo
              registra PIN armazenado com hash criptográfico, início/fim de jornada,
              fotos operacionais quando exigidas e geolocalização{" "}
              <strong>exclusivamente durante a jornada ativa</strong>, mediante
              ciência registrada do colaborador. O prazo de retenção da trilha GPS é
              configurável pelo gestor conforme política interna da empresa.
            </p>
          </section>

          <section className="s1-fact-card">
            <h2 style={{ margin: "0 0 8px", fontSize: "var(--text-lg)", color: "var(--abba-navy)" }}>
              3. Cookies, Medição e Direitos do Titular
            </h2>
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--abba-muted)", lineHeight: 1.65 }}>
              Tags de análise e publicidade só disparam mediante sua escolha no
              banner de consentimento ou na página de{" "}
              <Link href="/cookies" style={{ color: "var(--abba-cyan)", textDecoration: "underline" }}>
                Política de Cookies
              </Link>
              . Para solicitar acesso, correção ou exclusão de dados pessoais, envie
              mensagem para <strong>{SITE_CONFIG.emails[0]}</strong>.
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
