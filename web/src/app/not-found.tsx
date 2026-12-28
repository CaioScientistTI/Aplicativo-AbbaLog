import Link from "next/link";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";

export default function NotFound() {
  return (
    <>
      <SiteHeader ctaHref="/#cotacao" />
      <main className="s1-section">
        <div className="abba-container" style={{ maxWidth: "700px", textAlign: "center", padding: "var(--space-10) var(--space-5)" }}>
          <span className="abba-badge abba-badge--yellow" style={{ marginBottom: "14px" }}>
            Erro 404
          </span>
          <h1 className="s1-h1" style={{ fontSize: "var(--text-3xl)" }}>
            Página não encontrada
          </h1>
          <p className="s1-lead">
            O endereço acessado não existe ou foi movido. Use os atalhos abaixo
            para iniciar sua cotação ou falar com nossa equipe 24 horas.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "12px" }}>
            <Link href="/#cotacao" className="abba-btn abba-btn--s1-primary abba-btn--lg">
              <span>Ir para cotação guiada</span>
              <span className="abba-btn__arrow" aria-hidden="true">→</span>
            </Link>
            <Link href="/servicos/transporte-de-cargas" className="abba-btn abba-btn--s1-outline abba-btn--lg">
              Transporte de Cargas
            </Link>
            <Link href="/contato" className="abba-btn abba-btn--s1-subtle abba-btn--lg">
              Contato 24h
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
