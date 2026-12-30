"use client";

import { useState } from "react";
import { BrandLogo } from "./BrandLogo";
import { Button } from "./Button";
import { StateCard } from "./StateCard";

type AppTab = "inicio" | "jornada" | "viagem";
type AppShowcaseState = "ready" | "active" | "empty" | "loading" | "error";

export function VitrineA2() {
  const [tab, setTab] = useState<AppTab>("inicio");
  const [appState, setAppState] = useState<AppShowcaseState>("ready");

  const isRunning = appState === "active";

  return (
    <section
      id="vitrine-a2"
      className="a2-showcase-band"
      aria-labelledby="a2-section-heading"
    >
      <div className="abba-container a2-showcase-grid">
        {/* Prévia mobile do App A2 · Elegante Refinado */}
        <div className="a2-phone" aria-label="Prévia mobile do App A2 Elegante Refinado">
          <div className="a2-phone__header">
            <div className="a2-phone__brand">
              <BrandLogo variant="a2-icon" />
              <div>
                <div
                  style={{
                    fontSize: "var(--text-sm)",
                    fontWeight: 800,
                    lineHeight: 1.2,
                  }}
                >
                  Abba Log · Operação
                </div>
                <div
                  style={{
                    fontSize: "11px",
                    color: "rgba(255,255,255,0.7)",
                  }}
                >
                  Perfil: Motorista (prévia A2)
                </div>
              </div>
            </div>
            <span
              className="abba-badge"
              style={{
                backgroundColor: isRunning
                  ? "rgba(33, 134, 90, 0.25)"
                  : "rgba(255, 212, 0, 0.16)",
                color: isRunning ? "var(--abba-success-on-dark)" : "var(--abba-yellow)",
                border: `1px solid ${isRunning ? "rgba(142,240,192,0.4)" : "rgba(255,212,0,0.4)"}`,
              }}
            >
              {isRunning ? "Em jornada" : "Pronto"}
            </span>
          </div>

          <div className="a2-phone__body">
            {tab === "inicio" ? (
              <>
                {appState === "loading" ? (
                  <StateCard
                    kind="loading"
                    theme="dark"
                    eyebrow="Sincronizando"
                    title="Buscando escala do dia..."
                    description="Verificando veículo liberado e fila offline local antes de liberar o botão principal."
                  />
                ) : appState === "empty" ? (
                  <StateCard
                    kind="empty"
                    theme="dark"
                    eyebrow="Sem veículo selecionado"
                    title="Nenhum caminhão atribuído"
                    description="Selecione o veículo por placa cadastrada pelo gestor para iniciar sua jornada."
                    action={
                      <Button
                        variant="a2-ghost"
                        fullWidth
                        onClick={() => setAppState("ready")}
                      >
                        Voltar à tela Pronto para sair
                      </Button>
                    }
                  />
                ) : appState === "error" ? (
                  <StateCard
                    kind="warning"
                    theme="dark"
                    eyebrow="GPS sem sinal · Sem bloqueio"
                    title="Registro salvo na fila offline"
                    description="Conforme o briefing, falta de GPS ou internet sinaliza o gestor sem travar o motorista."
                    action={
                      <Button
                        variant="a2-ghost"
                        fullWidth
                        onClick={() => setAppState("ready")}
                      >
                        Entendi · Continuar
                      </Button>
                    }
                  />
                ) : (
                  <>
                    <div>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 800,
                          letterSpacing: "0.08em",
                          textTransform: "uppercase",
                          color: "var(--abba-yellow)",
                        }}
                      >
                        {isRunning ? "Jornada ativa" : "Pronto para sair"}
                      </span>
                      <h3
                        style={{
                          margin: "4px 0 0",
                          fontSize: "var(--text-xl)",
                          fontWeight: 800,
                          lineHeight: 1.2,
                        }}
                      >
                        {isRunning
                          ? "Acompanhando rota em andamento"
                          : "Tudo certo para iniciar"}
                      </h3>
                    </div>

                    {/* Cartão do veículo e cliente sem dados inventados */}
                    <div className="a2-card">
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "8px",
                          marginBottom: "10px",
                        }}
                      >
                        <span className="a2-metric-label">Veículo do dia</span>
                        <span className="abba-badge abba-badge--pending-dark">
                          [PREENCHER: Placa]
                        </span>
                      </div>
                      <div
                        style={{
                          display: "grid",
                          gap: "6px",
                          fontSize: "var(--text-xs)",
                          color: "rgba(255,255,255,0.85)",
                        }}
                      >
                        <div>
                          <strong style={{ color: "var(--abba-white)" }}>
                            Destino:
                          </strong>{" "}
                          <span className="abba-badge abba-badge--pending-dark">
                            [PREENCHER: Destino]
                          </span>
                        </div>
                        <div>
                          <strong style={{ color: "var(--abba-white)" }}>
                            Cliente:
                          </strong>{" "}
                          <span className="abba-badge abba-badge--pending-dark">
                            [PREENCHER: Cliente]
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Hora atual e tempo de jornada */}
                    <div className="a2-clock-grid">
                      <div className="a2-card">
                        <div className="a2-metric-label">Hora atual</div>
                        <div className="a2-metric-value">08:00</div>
                      </div>
                      <div className="a2-card">
                        <div className="a2-metric-label">Tempo de jornada</div>
                        <div
                          className="a2-metric-value"
                          style={{
                            color: isRunning
                              ? "var(--abba-yellow)"
                              : "var(--abba-white)",
                          }}
                        >
                          {isRunning ? "01:14" : "00:00"}
                        </div>
                      </div>
                    </div>

                    {/* Um botão principal por vez */}
                    <div style={{ marginTop: "auto" }}>
                      {isRunning ? (
                        <Button
                          variant="a2-stop"
                          fullWidth
                          onClick={() => setAppState("ready")}
                        >
                          Encerrar jornada (com selfie)
                        </Button>
                      ) : (
                        <Button
                          variant="a2-primary"
                          fullWidth
                          arrow
                          onClick={() => setAppState("active")}
                        >
                          Iniciar jornada
                        </Button>
                      )}
                      <p
                        style={{
                          margin: "8px 0 0",
                          textAlign: "center",
                          fontSize: "11px",
                          color: "rgba(255,255,255,0.62)",
                        }}
                      >
                        Um botão principal · GPS somente durante a jornada
                        (LGPD)
                      </p>
                    </div>
                  </>
                )}
              </>
            ) : tab === "jornada" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div className="a2-metric-label">Aba Jornada · Prévia A2</div>
                <div className="a2-card">
                  <div style={{ fontWeight: 800, marginBottom: "6px" }}>
                    Linha do tempo do expediente
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "var(--text-xs)",
                      color: "var(--abba-on-dark-74)",
                    }}
                  >
                    Na Fase 5 exibirá início com selfie, ciência LGPD de GPS,
                    status de sincronização offline e encerramento auditável.
                  </p>
                </div>
                <Button variant="a2-ghost" fullWidth onClick={() => setTab("inicio")}>
                  Voltar para Início
                </Button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div className="a2-metric-label">Aba Viagem · Prévia A2</div>
                <div className="a2-card">
                  <div style={{ fontWeight: 800, marginBottom: "6px" }}>
                    Resumo auditável da viagem
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "var(--text-xs)",
                      color: "var(--abba-on-dark-74)",
                    }}
                  >
                    Distância × custo/km do eixo × fator da região (tarifas
                    cadastradas pelo gestor na Fase 4/5, nunca no código).
                  </p>
                </div>
                <Button variant="a2-ghost" fullWidth onClick={() => setTab("inicio")}>
                  Voltar para Início
                </Button>
              </div>
            )}
          </div>

          {/* Navegação inferior exata do briefing: Início · Jornada · Viagem */}
          <nav className="a2-tabbar" aria-label="Navegação inferior do App A2">
            {(
              [
                ["inicio", "Início"],
                ["jornada", "Jornada"],
                ["viagem", "Viagem"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`a2-tab ${tab === id ? "a2-tab--active" : ""}`}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
              >
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>

        {/* Painel explicativo + seletor de estados do App A2 */}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
          <div>
            <span
              className="abba-badge abba-badge--yellow"
              style={{ marginBottom: "12px" }}
            >
              APP A2 · ELEGANTE REFINADO
            </span>
            <h2
              id="a2-section-heading"
              style={{
                margin: "0 0 12px",
                fontSize: "var(--text-2xl)",
                fontWeight: 800,
                letterSpacing: "var(--tracking-snug)",
              }}
            >
              Um botão por vez, sem menu escondido
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: "var(--text-sm)",
                color: "var(--abba-on-dark-78)",
                lineHeight: 1.65,
                maxWidth: "560px",
              }}
            >
              Reutiliza exatamente os mesmos Design Tokens do Site S1 (azul-marinho
              profundo <code style={{ fontFamily: "var(--font-mono)" }}>#0B1F38</code>,
              amarelo único{" "}
              <code style={{ fontFamily: "var(--font-mono)" }}>#FFD400</code> e
              ciano <code style={{ fontFamily: "var(--font-mono)" }}>#0877B8</code>
              ) em modo operacional de alto contraste para uso em cabine e pátio.
            </p>
          </div>

          {/* Controles de estado da prévia A2 */}
          <div className="a2-card">
            <div className="a2-metric-label" style={{ marginBottom: "10px" }}>
              Testar estados do Gate no App A2
            </div>
            <div className="state-switch-bar">
              {(
                [
                  ["ready", "Pronto para sair"],
                  ["active", "Jornada ativa"],
                  ["empty", "Sem veículo (Vazio)"],
                  ["loading", "Carregando"],
                  ["error", "GPS offline / Alerta"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`state-pill state-pill--dark ${appState === key ? "state-pill--active" : ""}`}
                  onClick={() => {
                    setTab("inicio");
                    setAppState(key);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Componentes de botão e papéis */}
          <div className="a2-card" style={{ display: "grid", gap: "14px" }}>
            <div className="a2-metric-label">
              Hierarquia de botões e papéis (Fases 5 e 6)
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
              <Button variant="a2-primary" arrow>
                Iniciar jornada
              </Button>
              <Button variant="a2-stop">Encerrar jornada</Button>
              <Button variant="a2-ghost">Registrar ocorrência</Button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <span className="abba-badge abba-badge--pending-dark">
                Motorista · START/STOP + selfie + GPS
              </span>
              <span className="abba-badge abba-badge--pending-dark">
                Ajudante · Entrada/saída simples
              </span>
              <span className="abba-badge abba-badge--pending-dark">
                Gestor · Mapa, alertas e tarifas
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
