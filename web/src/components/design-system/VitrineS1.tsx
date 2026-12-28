"use client";

import { useState } from "react";
import Image from "next/image";
import { CONFIRMED_COMPANY_INFO, REAL_FLEET_GALLERY } from "@/design-system/tokens";
import { BrandLogo } from "./BrandLogo";
import { Button } from "./Button";
import { StateCard } from "./StateCard";

type QuoteShowcaseState = "normal" | "empty" | "error" | "loading";

const QUOTE_STEPS = ["1. Rota", "2. Carga", "3. Data", "4. Contato", "5. Resumo"];

const SERVICE_CARDS = [
  {
    code: "01",
    route: "/servicos/transporte-de-cargas",
    title: "Transporte de Cargas",
    description:
      "Frete rodoviário com veículos de pequeno, médio e grande porte em carroceria, sider, baú e plataforma para todo o Brasil.",
    cta: "Cotar frete",
  },
  {
    code: "02",
    route: "/servicos/armazenagem",
    title: "Armazenagem e Crossdocking",
    description:
      "Movimentação com empilhadeira, recebimento e expedição no Terminal Intermodal de Cargas (TIC) em Campinas/SP.",
    cta: "Consultar armazenagem",
  },
  {
    code: "03",
    route: "/servicos/mudancas",
    title: "Mudanças Residenciais e Comerciais",
    description:
      "Coleta e transporte estruturados em caminhão baú com levantamento básico já organizado na cotação guiada.",
    cta: "Cotar mudança",
  },
];

export function VitrineS1() {
  const [step, setStep] = useState(1);
  const [uiState, setUiState] = useState<QuoteShowcaseState>("normal");
  const heroFleet = REAL_FLEET_GALLERY[0];
  const galleryFleet = REAL_FLEET_GALLERY.slice(1);

  return (
    <section id="vitrine-s1" aria-labelledby="s1-section-heading">
      {/* Header S1 · Amarelo único, logo grande sem caixinha, navegação azul-marinho */}
      <header className="s1-header">
        <div className="abba-container s1-header__inner">
          <a href="#vitrine-s1" aria-label="Abba Log Transportes">
            <BrandLogo variant="s1" priority />
          </a>

          <nav className="s1-nav" aria-label="Navegação principal do site S1">
            <a href="#s1-servicos">Serviços</a>
            <a href="#s1-frota">Frota</a>
            <a href="#s1-frota">Abrangência</a>
            <a href="#s1-frota">Sobre</a>
            <a href="#s1-frota">Contato</a>
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Button
              variant="s1-primary"
              arrow
              onClick={() => {
                document
                  .getElementById("s1-cotacao-preview")
                  ?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
            >
              <span className="desk-only">Solicitar orçamento</span>
              <span className="mob-only">Orçamento</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero S1-A · Editorial Assimétrico + Cotação Guiada */}
      <div className="s1-hero">
        <div className="abba-container s1-hero__grid">
          <div>
            <p className="s1-eyebrow">
              {CONFIRMED_COMPANY_INFO.addressLine2} · Atendimento{" "}
              {CONFIRMED_COMPANY_INFO.hours}
            </p>
            <h1 id="s1-section-heading" className="s1-h1">
              Transporte de cargas e logística em Campinas com frota própria de
              pequeno, médio e grande porte.
            </h1>
            <p className="s1-lead">
              {CONFIRMED_COMPANY_INFO.fleetSummary} Atendimento 24 horas para
              todo o Brasil, com cotação guiada que organiza origem, destino,
              carga e data antes do WhatsApp.
            </p>

            <div className="s1-actions">
              <Button variant="s1-primary" size="lg" arrow>
                Fazer cotação guiada
              </Button>
              <Button
                variant="s1-outline"
                size="lg"
                onClick={() => {
                  document
                    .getElementById("s1-frota")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Conhecer a frota real
              </Button>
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

          {/* Card Cotação Guiada (Componente visual da Fase 1 — sem regra de negócio) */}
          <div id="s1-cotacao-preview" className="s1-quote-card">
            <div className="s1-quote-card__head">
              <div className="s1-quote-card__top">
                <div>
                  <h2 className="s1-quote-card__title">Cotação guiada</h2>
                  <span className="s1-quote-card__sub">
                    Componente visual S1 · Etapa {step} de 5
                  </span>
                </div>
                <span className="abba-badge abba-badge--cyan">
                  Vitrine Fase 1
                </span>
              </div>

              <div className="s1-progress" aria-hidden="true">
                <div
                  className="s1-progress__bar"
                  style={{ width: `${(step / 5) * 100}%` }}
                />
              </div>

              <div className="s1-steps-row" role="tablist" aria-label="Etapas da cotação">
                {QUOTE_STEPS.map((label, idx) => {
                  const num = idx + 1;
                  const cls = [
                    "s1-step-btn",
                    num === step ? "s1-step-btn--active" : "",
                    num < step ? "s1-step-btn--done" : "",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <button
                      key={label}
                      type="button"
                      role="tab"
                      aria-selected={num === step}
                      className={cls}
                      onClick={() => {
                        setStep(num);
                        setUiState("normal");
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="s1-quote-card__body">
              {/* Controles de estado para conferência do Gate de interface */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                <span className="abba-label">Estado visual:</span>
                <div className="state-switch-bar">
                  {(
                    [
                      ["normal", "Normal"],
                      ["empty", "Vazio"],
                      ["error", "Erro"],
                      ["loading", "Carregando"],
                    ] as const
                  ).map(([key, text]) => (
                    <button
                      key={key}
                      type="button"
                      className={`state-pill ${uiState === key ? "state-pill--active" : ""}`}
                      onClick={() => setUiState(key)}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>

              {uiState === "loading" ? (
                <StateCard
                  kind="loading"
                  eyebrow="Estado carregando"
                  title="Registrando cotação..."
                  description="Demonstração visual do estado de envio antes da integração com a API na Fase 2/4."
                />
              ) : (
                <>
                  <div className="abba-field">
                    <label htmlFor="vitrine-servico" className="abba-label">
                      Serviço desejado
                    </label>
                    <select
                      id="vitrine-servico"
                      className="abba-input"
                      defaultValue="Transporte de Cargas"
                    >
                      <option>Transporte de Cargas</option>
                      <option>Armazenagem / Crossdocking</option>
                      <option>Mudança Residencial ou Comercial</option>
                    </select>
                  </div>

                  <div className="s1-form-row">
                    <div className="abba-field">
                      <label htmlFor="vitrine-origem" className="abba-label">
                        Origem (cidade ou CEP) *
                      </label>
                      <input
                        id="vitrine-origem"
                        className={`abba-input ${uiState === "error" ? "abba-input--error" : ""}`}
                        defaultValue={uiState === "empty" ? "" : "Campinas / SP"}
                        key={`orig-${uiState}`}
                        placeholder="Ex.: Campinas / SP"
                      />
                    </div>
                    <div className="abba-field">
                      <label htmlFor="vitrine-destino" className="abba-label">
                        Destino (cidade ou CEP) *
                      </label>
                      <input
                        id="vitrine-destino"
                        className={`abba-input ${uiState === "error" ? "abba-input--error" : ""}`}
                        defaultValue=""
                        key={`dest-${uiState}`}
                        placeholder="Cidade ou CEP em todo o Brasil"
                      />
                    </div>
                  </div>

                  {uiState === "error" ? (
                    <div className="abba-alert-error" role="alert">
                      <span aria-hidden="true">!</span>
                      <span>
                        Informe a cidade ou CEP de destino para avançar à etapa
                        de carga.
                      </span>
                    </div>
                  ) : null}

                  {uiState === "empty" ? (
                    <p
                      style={{
                        margin: 0,
                        fontSize: "var(--text-xs)",
                        color: "var(--abba-muted)",
                      }}
                    >
                      Estado inicial sem campos preenchidos — o botão avança após
                      informar origem e destino.
                    </p>
                  ) : null}
                </>
              )}
            </div>

            <div className="s1-quote-card__foot">
              <span
                style={{ fontSize: "var(--text-xs)", color: "var(--abba-muted)" }}
              >
                Sem envio real na Fase 1 · WhatsApp configurado via env na Fase 2
              </span>
              <Button
                variant="s1-primary"
                arrow
                loading={uiState === "loading"}
                onClick={() => setStep((s) => (s < 5 ? s + 1 : 1))}
              >
                {step < 5 ? `Próxima etapa (${step + 1}/5)` : "Reiniciar prévia"}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Faixa Foto Real Principal (Carreta Scania Sider) */}
      <div className="abba-container" style={{ paddingTop: "var(--space-10)" }}>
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
            <p
              style={{
                margin: 0,
                fontSize: "var(--text-xs)",
                opacity: 0.92,
              }}
            >
              {CONFIRMED_COMPANY_INFO.addressLine1} ·{" "}
              {CONFIRMED_COMPANY_INFO.addressLine2}
            </p>
          </div>
        </div>
      </div>

      {/* Parte 4 · Cards de Serviço SEO */}
      <div id="s1-servicos" className="s1-section">
        <div className="abba-container">
          <p className="s1-section__eyebrow">
            Serviços · URL própria por intenção SEO
          </p>
          <h2 className="s1-h2">
            Operação estruturada para cada necessidade logística
          </h2>

          <div className="s1-services-grid">
            {SERVICE_CARDS.map((card) => (
              <article key={card.code} className="s1-service-card">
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
                      {card.code}
                    </span>
                    <span
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: "11px",
                        color: "var(--abba-muted)",
                      }}
                    >
                      {card.route}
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
                    {card.title}
                  </h3>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "var(--text-sm)",
                      color: "var(--abba-muted)",
                      lineHeight: 1.55,
                    }}
                  >
                    {card.description}
                  </p>
                </div>

                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "var(--text-sm)",
                    fontWeight: 800,
                    color: "var(--abba-navy)",
                  }}
                >
                  {card.cta}{" "}
                  <span style={{ color: "var(--abba-cyan)" }} aria-hidden="true">
                    →
                  </span>
                </span>
              </article>
            ))}
          </div>
        </div>
      </div>

      {/* Parte 4 · Frota Real + Dados Confirmados */}
      <div id="s1-frota" className="s1-section s1-section--surface">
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
              {CONFIRMED_COMPANY_INFO.fleetSummary} Apenas fotografias reais da
              frota e dados confirmados pela operação.
            </p>

            <div className="s1-facts-grid">
              <div className="s1-fact-card">
                <div className="abba-label">Base operacional</div>
                <div
                  style={{
                    fontSize: "var(--text-sm)",
                    fontWeight: 800,
                    color: "var(--abba-navy)",
                    marginTop: "4px",
                  }}
                >
                  {CONFIRMED_COMPANY_INFO.addressLine1}
                </div>
                <div
                  style={{
                    fontSize: "var(--text-xs)",
                    color: "var(--abba-muted)",
                    marginTop: "2px",
                  }}
                >
                  TIC · Campinas/SP
                </div>
              </div>

              <div className="s1-fact-card">
                <div className="abba-label">Horário</div>
                <div
                  style={{
                    fontSize: "var(--text-sm)",
                    fontWeight: 800,
                    color: "var(--abba-navy)",
                    marginTop: "4px",
                  }}
                >
                  {CONFIRMED_COMPANY_INFO.hours}
                </div>
                <div
                  style={{
                    fontSize: "var(--text-xs)",
                    color: "var(--abba-muted)",
                    marginTop: "2px",
                  }}
                >
                  Atendimento contínuo
                </div>
              </div>

              <div className="s1-fact-card">
                <div className="abba-label">Abrangência</div>
                <div
                  style={{
                    fontSize: "var(--text-sm)",
                    fontWeight: 800,
                    color: "var(--abba-navy)",
                    marginTop: "4px",
                  }}
                >
                  {CONFIRMED_COMPANY_INFO.coverage}
                </div>
                <div
                  style={{
                    fontSize: "var(--text-xs)",
                    color: "var(--abba-muted)",
                    marginTop: "2px",
                  }}
                >
                  Saída hub Campinas/SP
                </div>
              </div>

              <div className="s1-fact-card">
                <div className="abba-label">CNPJ oficial</div>
                <div
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "var(--text-sm)",
                    fontWeight: 700,
                    color: "var(--abba-navy)",
                    marginTop: "4px",
                  }}
                >
                  {CONFIRMED_COMPANY_INFO.cnpj}
                </div>
                <div style={{ marginTop: "4px" }}>
                  <span className="abba-badge abba-badge--pending">
                    {CONFIRMED_COMPANY_INFO.domainPending}
                  </span>
                </div>
              </div>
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
      </div>
    </section>
  );
}
