"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BrandLogo } from "@/components/design-system/BrandLogo";
import { apiRequest, type PortalTrackingDto } from "@/lib/app-api";
import { formatBrazilPhone, SITE_CONFIG } from "@/lib/site-data";

const EVENT_LABELS: Record<string, string> = {
  SAIDA: "Saída registrada",
  INICIO: "Coleta iniciada",
  EM_ROTA: "Em deslocamento na rodovia",
  PEDAGIO: "Passagem em pedágio",
  ABASTECIMENTO: "Parada para abastecimento",
  PARADA: "Parada operacional",
  CHEGADA: "Chegada na região de destino",
  OCORRENCIA: "Atualização operacional",
  ENTREGA: "Entrega confirmada com canhoto digital",
  FIM: "Viagem concluída",
};

function humanEventLabel(kind: string): string {
  const key = (kind || "").trim().toUpperCase();
  if (EVENT_LABELS[key]) return EVENT_LABELS[key];
  return key.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) || "Atualização de rota";
}

export function RastreioClient({ codigo }: { codigo: string }) {
  const router = useRouter();
  const [result, setResult] = useState<{
    codigo: string;
    data: PortalTrackingDto | null;
    error: string | null;
  } | null>(null);
  const [lookupDraft, setLookupDraft] = useState<{ base: string; value: string }>({
    base: codigo,
    value: codigo,
  });
  const [copied, setCopied] = useState(false);

  const lookup = lookupDraft.base === codigo ? lookupDraft.value : codigo;
  const data = result?.codigo === codigo ? result.data : null;
  const [lookupError, setLookupError] = useState<string | null>(null);
  const error = lookupError ?? (result?.codigo === codigo ? result.error : null);

  const waDigits = SITE_CONFIG.getWhatsappPrimaryDigits();
  const waFormatted = formatBrazilPhone(waDigits);
  const waUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(
    `Olá, Abba Log! Preciso de informações sobre a entrega do código ${codigo}.`
  )}`;

  useEffect(() => {
    let active = true;
    apiRequest<PortalTrackingDto>(`/portal/${encodeURIComponent(codigo)}/`, { token: null })
      .then((payload) => {
        if (active) setResult({ codigo, data: payload, error: null });
      })
      .catch((e) => {
        if (active) {
          setResult({
            codigo,
            data: null,
            error: e instanceof Error ? e.message : "Não foi possível consultar este código agora.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [codigo]);

  function handleLookupSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    const clean = lookup.trim();
    if (clean.length < 16) {
      setLookupError("Por segurança, o código de acompanhamento tem pelo menos 16 caracteres.");
      return;
    }
    setLookupError(null);
    if (clean !== codigo) {
      router.push(`/rastreio/${encodeURIComponent(clean)}`);
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // Sem permissão de área de transferência
    }
  }

  const isDelivered = Boolean(data?.delivery);

  return (
    <div style={{ minHeight: "100vh", background: "var(--abba-surface)", color: "var(--abba-ink)" }}>
      <header
        style={{
          background: "var(--abba-navy)",
          color: "var(--abba-on-dark)",
          borderBottom: "4px solid var(--abba-yellow)",
          padding: "14px 18px",
        }}
      >
        <div
          style={{
            maxWidth: 760,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <Link
            href="/"
            aria-label="Voltar ao site da Abba Log Transportes"
            style={{
              display: "inline-flex",
              alignItems: "center",
              background: "var(--abba-white)",
              padding: "4px 10px",
              borderRadius: "8px",
            }}
          >
            <BrandLogo variant="s1" priority />
          </Link>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="abba-btn abba-btn--a2-primary"
            style={{ minHeight: 42, padding: "8px 14px", fontSize: 13 }}
          >
            Falar no WhatsApp
          </a>
        </div>
      </header>

      <main style={{ maxWidth: 760, margin: "0 auto", padding: "24px 18px 56px", display: "grid", gap: 20 }}>
        <div>
          <span
            style={{
              display: "inline-block",
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--abba-cyan)",
            }}
          >
            Acompanhamento da entrega
          </span>
          <h1 style={{ margin: "4px 0 6px", fontSize: "clamp(26px, 5vw, 34px)", lineHeight: 1.15, color: "var(--abba-navy)" }}>
            Sua carga, sem mistério.
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: "var(--abba-muted)" }}>
            Por privacidade (LGPD), a placa do veículo e o nome de quem recebeu aparecem mascarados.
          </p>
        </div>

        <form onSubmit={handleLookupSubmit} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <label htmlFor="portal-code-lookup" className="sr-only">
            Código de acompanhamento
          </label>
          <input
            id="portal-code-lookup"
            className="abba-input"
            value={lookup}
            onChange={(e) => {
              setLookupDraft({ base: codigo, value: e.target.value });
              setLookupError(null);
            }}
            placeholder="Digite o código de acompanhamento (16+ caracteres)"
            style={{ flex: 1, minWidth: 220 }}
          />
          <button
            type="submit"
            className="abba-btn"
            style={{
              minHeight: 48,
              padding: "0 20px",
              background: "var(--abba-navy)",
              color: "var(--abba-white)",
              borderColor: "var(--abba-navy)",
            }}
          >
            Consultar
          </button>
        </form>

        {error ? (
          <div className="abba-alert-error" role="alert">
            <span aria-hidden="true">!</span>
            <span>{error} Confira o código recebido da equipe Abba Log.</span>
          </div>
        ) : null}

        {!data && !error ? (
          <div
            role="status"
            style={{
              background: "var(--abba-white)",
              border: "1px solid var(--abba-border)",
              borderRadius: 14,
              padding: 20,
              fontWeight: 700,
              color: "var(--abba-navy)",
            }}
          >
            Consultando andamento da entrega…
          </div>
        ) : null}

        {data ? (
          <>
            <article
              style={{
                background: "var(--abba-white)",
                border: "1px solid var(--abba-border)",
                borderLeft: isDelivered ? "5px solid var(--abba-success)" : "5px solid var(--abba-cyan)",
                borderRadius: 14,
                padding: 20,
                display: "grid",
                gap: 14,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <span
                    className={`abba-badge ${isDelivered ? "abba-badge--ok" : "abba-badge--cyan"}`}
                    style={{ marginBottom: 8 }}
                  >
                    {isDelivered ? "Entrega concluída" : "Em acompanhamento"}
                  </span>
                  <h2 style={{ margin: "6px 0 0", fontSize: 24, lineHeight: 1.2, color: "var(--abba-navy)" }}>
                    {data.status_label}
                  </h2>
                </div>
                <span style={{ fontSize: 12, color: "var(--abba-muted)", fontWeight: 700 }}>
                  Código: {codigo}
                </span>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: 12,
                  paddingTop: 12,
                  borderTop: "1px solid var(--abba-border-subtle)",
                  fontSize: 14,
                }}
              >
                {data.destination ? (
                  <div>
                    <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: "var(--abba-muted)" }}>
                      Destino
                    </span>
                    <strong>{data.destination}</strong>
                  </div>
                ) : null}
                {data.service ? (
                  <div>
                    <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: "var(--abba-muted)" }}>
                      Serviço
                    </span>
                    <strong>{data.service}</strong>
                  </div>
                ) : null}
                {data.vehicle_plate_masked ? (
                  <div>
                    <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: "var(--abba-muted)" }}>
                      Veículo (placa mascarada)
                    </span>
                    <strong>{data.vehicle_plate_masked}</strong>
                  </div>
                ) : null}
                <div>
                  <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: "var(--abba-muted)" }}>
                    Início da operação
                  </span>
                  <strong>{new Date(data.started_at).toLocaleString("pt-BR")}</strong>
                </div>
                {data.delivery ? (
                  <div>
                    <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: "var(--abba-muted)" }}>
                      Recebido por (mascarado · LGPD)
                    </span>
                    <strong>
                      {data.delivery.receiver} · {new Date(data.delivery.delivered_at).toLocaleString("pt-BR")}
                    </strong>
                  </div>
                ) : null}
              </div>

              <p
                style={{
                  margin: 0,
                  fontSize: 13,
                  color: "var(--abba-muted)",
                  background: "var(--abba-surface)",
                  border: "1px solid var(--abba-border-subtle)",
                  borderRadius: 8,
                  padding: "10px 12px",
                }}
              >
                {data.delivery
                  ? "Comprovante de entrega registrado digitalmente. Para segunda via fiscal ou detalhes, fale com a base Abba Log."
                  : data.eta_note}
              </p>
            </article>

            <section aria-label="Linha do tempo da entrega" style={{ display: "grid", gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "var(--abba-navy)" }}>
                Etapas da entrega
              </h3>
              <ol
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  background: "var(--abba-white)",
                  border: "1px solid var(--abba-border)",
                  borderRadius: 14,
                  overflow: "hidden",
                }}
              >
                <li
                  style={{
                    display: "grid",
                    gridTemplateColumns: "20px 1fr",
                    gap: 12,
                    padding: "14px 16px",
                    borderBottom: "1px solid var(--abba-border-subtle)",
                    alignItems: "start",
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 14,
                      height: 14,
                      marginTop: 4,
                      borderRadius: "50%",
                      background: "var(--abba-success)",
                    }}
                  />
                  <div>
                    <strong style={{ display: "block", color: "var(--abba-navy)", fontSize: 15 }}>
                      Coleta iniciada
                    </strong>
                    <span style={{ fontSize: 13, color: "var(--abba-muted)" }}>
                      {new Date(data.started_at).toLocaleString("pt-BR")}
                    </span>
                  </div>
                </li>

                {data.events.map((e, i) => (
                  <li
                    key={`${e.kind}-${e.occurred_at}-${i}`}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "20px 1fr",
                      gap: 12,
                      padding: "14px 16px",
                      borderBottom: "1px solid var(--abba-border-subtle)",
                      alignItems: "start",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 14,
                        height: 14,
                        marginTop: 4,
                        borderRadius: "50%",
                        background: "var(--abba-cyan)",
                      }}
                    />
                    <div>
                      <strong style={{ display: "block", color: "var(--abba-navy)", fontSize: 15 }}>
                        {humanEventLabel(e.kind)}
                        {e.city ? ` · ${e.city}` : ""}
                      </strong>
                      <span style={{ fontSize: 13, color: "var(--abba-muted)" }}>
                        {new Date(e.occurred_at).toLocaleString("pt-BR")}
                      </span>
                    </div>
                  </li>
                ))}

                <li
                  style={{
                    display: "grid",
                    gridTemplateColumns: "20px 1fr",
                    gap: 12,
                    padding: "14px 16px",
                    alignItems: "start",
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 14,
                      height: 14,
                      marginTop: 4,
                      borderRadius: "50%",
                      background: isDelivered ? "var(--abba-success)" : "var(--abba-yellow)",
                      border: isDelivered ? "none" : "2px solid var(--abba-navy)",
                    }}
                  />
                  <div>
                    <strong style={{ display: "block", color: "var(--abba-navy)", fontSize: 15 }}>
                      {isDelivered ? "Entrega confirmada com canhoto digital" : "Aguardando confirmação de entrega"}
                    </strong>
                    <span style={{ fontSize: 13, color: "var(--abba-muted)" }}>
                      {data.delivery
                        ? `Recebido por ${data.delivery.receiver} em ${new Date(data.delivery.delivered_at).toLocaleString("pt-BR")}`
                        : "Esta etapa será atualizada assim que o recebedor assinar o canhoto."}
                    </span>
                  </div>
                </li>
              </ol>
            </section>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="abba-btn abba-btn--a2-primary"
                style={{ flex: 1, minHeight: 48 }}
              >
                Tirar dúvida no WhatsApp ({waFormatted})
              </a>
              <button
                type="button"
                className="abba-btn abba-btn--s1-outline"
                onClick={() => void handleCopyLink()}
                style={{ minHeight: 48 }}
              >
                {copied ? "Link copiado ✓" : "Copiar link"}
              </button>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}

