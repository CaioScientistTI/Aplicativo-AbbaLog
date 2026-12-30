import {
  BRAND_COLOR_TOKENS,
  CONFIRMED_COMPANY_INFO,
  RADIUS_TOKENS,
  SPACING_TOKENS,
} from "@/design-system/tokens";
import { StateCard } from "./StateCard";
import { VitrineA2 } from "./VitrineA2";
import { VitrineS1 } from "./VitrineS1";

export function VitrinePageContent() {
  return (
    <div>
      {/* Barra fixa de navegação da Vitrine (Fase 1) */}
      <div className="vitrine-topbar">
        <div className="abba-container vitrine-topbar__inner">
          <div className="vitrine-topbar__brand">
            <span className="abba-badge abba-badge--yellow">FASE 1</span>
            <span>Fundação &amp; Design System · Abba Log Transportes</span>
          </div>
          <nav className="vitrine-topbar__nav" aria-label="Seções da vitrine">
            <a className="vitrine-topbar__link" href="#vitrine-s1">
              Site S1 · Amarelo
            </a>
            <a className="vitrine-topbar__link" href="#vitrine-a2">
              App A2 · Operação
            </a>
            <a className="vitrine-topbar__link" href="#vitrine-tokens">
              Design Tokens
            </a>
            <a className="vitrine-topbar__link" href="#vitrine-estados">
              Estados do Gate
            </a>
          </nav>
        </div>
      </div>

      <main>
        {/* 1. Vitrine Site S1 · Editorial Amarelo */}
        <VitrineS1 />

        {/* 2. Vitrine App A2 · Elegante Refinado */}
        <VitrineA2 />

        {/* 3. Design Tokens Únicos (Cores, Tipografia, Espaçamentos e Raios) */}
        <section
          id="vitrine-tokens"
          className="s1-section"
          aria-labelledby="tokens-heading"
        >
          <div className="abba-container">
            <p className="s1-section__eyebrow">
              Fonte única · web/src/styles/tokens.css
            </p>
            <h2 id="tokens-heading" className="s1-h2">
              Design Tokens compartilhados entre Site S1 e App A2
            </h2>

            <div className="tokens-grid">
              {BRAND_COLOR_TOKENS.map((t) => (
                <div key={t.cssVar} className="token-swatch">
                  <div
                    className="token-swatch__color"
                    style={{
                      backgroundColor: t.hex,
                      color: t.onDark ? "var(--abba-on-dark)" : "var(--abba-navy)",
                    }}
                  >
                    <span>{t.hex}</span>
                    <span>{t.cssVar}</span>
                  </div>
                  <div className="token-swatch__info">
                    <div
                      style={{
                        fontSize: "var(--text-sm)",
                        fontWeight: 800,
                        color: "var(--abba-navy)",
                        marginBottom: "4px",
                      }}
                    >
                      {t.name}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: "var(--text-xs)",
                        color: "var(--abba-muted)",
                        lineHeight: 1.5,
                      }}
                    >
                      {t.usage}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div
              className="s1-form-row"
              style={{ marginTop: "var(--space-8)", gap: "var(--space-6)" }}
            >
              <div className="s1-fact-card">
                <div className="abba-label" style={{ marginBottom: "12px" }}>
                  Escala de espaçamento
                </div>
                <div style={{ display: "grid", gap: "8px" }}>
                  {SPACING_TOKENS.map((item) => (
                    <div
                      key={item.token}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        fontSize: "var(--text-xs)",
                      }}
                    >
                      <code
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontWeight: 700,
                          color: "var(--abba-navy)",
                        }}
                      >
                        {item.token} ({item.px})
                      </code>
                      <span style={{ color: "var(--abba-muted)" }}>
                        {item.role}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="s1-fact-card">
                <div className="abba-label" style={{ marginBottom: "12px" }}>
                  Escala de raios de borda
                </div>
                <div style={{ display: "grid", gap: "8px" }}>
                  {RADIUS_TOKENS.map((item) => (
                    <div
                      key={item.token}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        fontSize: "var(--text-xs)",
                      }}
                    >
                      <code
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontWeight: 700,
                          color: "var(--abba-navy)",
                        }}
                      >
                        {item.token} ({item.px})
                      </code>
                      <span style={{ color: "var(--abba-muted)" }}>
                        {item.role}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Matriz de Estados Obrigatórios do Gate (Vazio, Carregando, Erro) */}
        <section
          id="vitrine-estados"
          className="s1-section s1-section--surface"
          aria-labelledby="estados-heading"
        >
          <div className="abba-container">
            <p className="s1-section__eyebrow">
              Gate de interface · Evidência obrigatória
            </p>
            <h2 id="estados-heading" className="s1-h2">
              Estados padrão: Vazio, Carregando e Erro
            </h2>

            <div className="states-matrix">
              <StateCard
                kind="empty"
                eyebrow="Estado vazio"
                title="Nenhum registro encontrado"
                description="Usado em listas sem cotações, viagens ou veículos atribuídos — sempre orientando o próximo passo claro."
              />
              <StateCard
                kind="loading"
                eyebrow="Estado carregando"
                title="Carregando dados da operação..."
                description="Skeleton leve em CSS puro sem layout shift enquanto aguarda a resposta de /api/v1."
              />
              <StateCard
                kind="error"
                eyebrow="Estado de erro"
                title="Não foi possível concluir a ação"
                description="Mensagem direta em português claro com opção de tentar novamente sem perder os dados digitados."
              />
            </div>
          </div>
        </section>
      </main>

      <footer
        style={{
          backgroundColor: "var(--abba-navy-deep)",
          color: "var(--abba-on-dark-78)",
          padding: "var(--space-8) 0",
          fontSize: "var(--text-xs)",
        }}
      >
        <div
          className="abba-container"
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <span>
            {CONFIRMED_COMPANY_INFO.brandName} · CNPJ{" "}
            {CONFIRMED_COMPANY_INFO.cnpj} · {CONFIRMED_COMPANY_INFO.addressLine1}
            , Campinas/SP
          </span>
          <span>Fase 1 · Vitrine do Design System (sem regra de negócio)</span>
        </div>
      </footer>
    </div>
  );
}
