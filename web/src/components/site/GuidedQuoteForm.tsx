"use client";

import { useEffect, useId, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/design-system/Button";
import {
  captureAttributionFromUrl,
  formatAttributionRef,
  getStoredAttribution,
  resetQuoteDedupeKeys,
  trackEvent,
} from "@/lib/attribution";
import { formatBrazilPhone, SITE_CONFIG, type ServiceSlug } from "@/lib/site-data";

interface GuidedQuoteFormProps {
  defaultService?: ServiceSlug;
  prefilledOrigin?: string;
  prefilledDestination?: string;
  title?: string;
  compact?: boolean;
}

const STEP_LABELS = ["1. Rota", "2. Carga e data", "3. Seu contato"];

const SERVICE_OPTIONS: { value: ServiceSlug | "fora-escopo"; label: string }[] = [
  { value: "transporte-de-cargas", label: "Transporte de Cargas" },
  { value: "armazenagem", label: "Armazenagem / Crossdocking" },
  { value: "mudancas", label: "Mudança Residencial ou Comercial" },
  {
    value: "fora-escopo",
    label: "Animais vivos / carga perigosa / encomenda postal avulsa",
  },
];

function serviceLabelFor(value: string): string {
  return (
    SERVICE_OPTIONS.find((item) => item.value === value)?.label ||
    "Transporte de Cargas"
  );
}

function maskPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function GuidedQuoteForm({
  defaultService = "transporte-de-cargas",
  prefilledOrigin = "Campinas / SP",
  prefilledDestination = "",
  title = "Cotação guiada",
  compact = false,
}: GuidedQuoteFormProps) {
  const formUid = useId();
  const pathname = usePathname() || "/";
  const [step, setStep] = useState(1);
  const [service, setService] = useState<ServiceSlug | "fora-escopo">(defaultService);
  const [origin, setOrigin] = useState(prefilledOrigin);
  const [destination, setDestination] = useState(prefilledDestination);
  const [cargoType, setCargoType] = useState(
    defaultService === "mudancas"
      ? "Mudança residencial / mobiliário"
      : defaultService === "armazenagem"
        ? "Carga paletizada para armazenagem"
        : ""
  );
  const [weight, setWeight] = useState("");
  const [volume, setVolume] = useState("");
  const [desiredDate, setDesiredDate] = useState("");
  const [urgency, setUrgency] = useState("Programada (a combinar)");
  const [contactName, setContactName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [summaryText, setSummaryText] = useState("");
  const [summaryEdited, setSummaryEdited] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    leadId: string | null;
    savedToApi: boolean;
    whatsappUrl: string | null;
    copied: boolean;
  } | null>(null);
  useEffect(() => {
    captureAttributionFromUrl();
  }, []);

  const isDisqualified = service === "fora-escopo";
  const primaryDigits = SITE_CONFIG.getWhatsappPrimaryDigits();

  function buildSummary(): string {
    const attr = getStoredAttribution();
    const lines = [
      `Olá, Abba Log Transportes! Solicito cotação via site:`,
      `• Serviço: ${serviceLabelFor(service)}`,
      `• Origem: ${origin.trim() || "A informar"}`,
      `• Destino: ${destination.trim() || "A informar"}`,
      `• Carga: ${cargoType.trim() || "A informar"}`,
      `• Peso / Volume: ${weight.trim() || "A informar"} | ${volume.trim() || "A informar"}`,
      `• Data / Urgência: ${desiredDate || "A combinar"} (${urgency})`,
      `• Contato: ${contactName.trim() || "A informar"} — ${whatsapp.trim() || "A informar"}`,
      formatAttributionRef(attr),
    ];
    return lines.join("\n");
  }

  function ensureQuoteStarted() {
    trackEvent(
      "quote_start",
      {
        service,
        source_page: pathname,
      },
      { dedupeKey: `quote_start:${formUid}` }
    );
  }

  function validateStep(currentStep: number): string | null {
    if (isDisqualified) return null;
    if (currentStep === 1) {
      if (!origin.trim()) return "Informe a cidade ou CEP de origem.";
      if (service !== "armazenagem" && !destination.trim()) {
        return "Informe a cidade ou CEP de destino.";
      }
    }
    if (currentStep === 2) {
      if (!cargoType.trim()) {
        return "Descreva brevemente o tipo de carga ou volume.";
      }
    }
    if (currentStep === 3) {
      if (!contactName.trim()) return "Informe seu nome ou empresa.";
      const digits = whatsapp.replace(/\D/g, "");
      if (digits.length < 10) {
        return "Informe um número de WhatsApp válido com DDD.";
      }
    }
    return null;
  }

  function handleNext() {
    ensureQuoteStarted();
    const validationError = validateStep(step);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    const nextStep = Math.min(3, step + 1);
    if (nextStep === 3 && !summaryEdited) {
      setSummaryText(buildSummary());
    }
    trackEvent(
      "quote_step",
      {
        step: nextStep,
        service,
        source_page: pathname,
      },
      { dedupeKey: `quote_step:${formUid}:${nextStep}` }
    );
    setStep(nextStep);
  }

  async function handleSubmit() {
    ensureQuoteStarted();
    const validationError = validateStep(3);
    if (validationError) {
      setError(validationError);
      setStep(3);
      return;
    }

    const finalMessage = (summaryEdited && summaryText ? summaryText : buildSummary()).trim();
    const attr = getStoredAttribution();
    setSubmitting(true);
    setError(null);

    let leadId: string | null = null;
    let savedToApi = false;

    try {
      const response = await fetch(`${SITE_CONFIG.getApiBaseUrl()}/leads/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service,
          origin: origin.trim(),
          destination:
            service === "armazenagem"
              ? destination.trim() || "TIC Campinas / SP"
              : destination.trim(),
          cargo_type: cargoType.trim(),
          weight: weight.trim(),
          volume: volume.trim(),
          desired_date: desiredDate || null,
          urgency,
          contact_name: contactName.trim(),
          whatsapp: whatsapp.trim(),
          summary_text: finalMessage,
          source_page: pathname,
          gclid: attr.gclid,
          utm_source: attr.utm_source,
          utm_medium: attr.utm_medium,
          utm_campaign: attr.utm_campaign,
          utm_term: attr.utm_term,
          utm_content: attr.utm_content,
        }),
      });
      if (response.ok) {
        const data = await response.json();
        leadId = String(data.id ?? "");
        savedToApi = true;
      }
    } catch {
      // Se API estiver indisponível, preserva os dados e permite envio direto no WhatsApp
    }

    const whatsappUrl = primaryDigits
      ? `https://wa.me/${primaryDigits}?text=${encodeURIComponent(finalMessage)}`
      : null;

    trackEvent(
      "quote_submit",
      {
        service,
        source_page: pathname,
        saved_to_api: savedToApi,
        has_gclid: Boolean(attr.gclid),
      },
      { dedupeKey: `quote_submit:${formUid}:${leadId || Date.now()}` }
    );

    setSubmitting(false);
    setSubmittedResult({
      leadId,
      savedToApi,
      whatsappUrl,
      copied: false,
    });
  }

  function handleReset() {
    resetQuoteDedupeKeys(`quote_start:${formUid}`);
    resetQuoteDedupeKeys(`quote_step:${formUid}`);
    setStep(1);
    setError(null);
    setSubmittedResult(null);
    setSummaryEdited(false);
    setSummaryText("");
  }

  async function handleCopySummary() {
    const text = summaryText || buildSummary();
    try {
      await navigator.clipboard.writeText(text);
      setSubmittedResult((prev) => (prev ? { ...prev, copied: true } : prev));
    } catch {
      // Sem permissão de clipboard
    }
  }

  return (
    <div id="cotacao" className="s1-quote-card">
      <div className="s1-quote-card__head">
        <div className="s1-quote-card__top">
          <div>
            <h2 className="s1-quote-card__title">{title}</h2>
            <span className="s1-quote-card__sub">
              {submittedResult
                ? "Cotação preparada"
                : isDisqualified
                  ? "Verificação de escopo"
                  : `Passo ${step} de 3 · ${STEP_LABELS[step - 1].slice(3)}`}
            </span>
          </div>
          <span className="abba-badge abba-badge--cyan">24h · Brasil</span>
        </div>

        {!isDisqualified && !submittedResult ? (
          <>
            <div className="s1-progress" aria-hidden="true">
              <div
                className="s1-progress__bar"
                style={{ width: `${(step / 3) * 100}%` }}
              />
            </div>
            <div className="s1-steps-row" role="tablist" aria-label="Etapas da cotação">
              {STEP_LABELS.map((label, index) => {
                const num = index + 1;
                const canJump = num <= step;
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
                    disabled={!canJump}
                    className={cls}
                    style={!canJump ? { opacity: 0.55, cursor: "default" } : undefined}
                    onClick={() => {
                      if (canJump) {
                        setError(null);
                        setStep(num);
                      }
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
      </div>

      <div className="s1-quote-card__body">
        {isDisqualified ? (
          <div className="abba-state abba-state--warning" role="status">
            <span className="abba-state__eyebrow">Serviço fora do escopo</span>
            <h3 className="abba-state__title">
              Não realizamos este tipo de transporte
            </h3>
            <p className="abba-state__desc">
              Para não gerar expectativa indevida, informamos que a Abba Log
              Transportes atua com transporte rodoviário de cargas gerais,
              armazenagem/crossdocking e mudanças residenciais ou comerciais —
              não atendemos animais vivos, produtos perigosos sem licença
              especial ou encomendas postais avulsas.
            </p>
            <div style={{ marginTop: "6px" }}>
              <Button
                variant="s1-subtle"
                onClick={() => {
                  setService("transporte-de-cargas");
                  setError(null);
                }}
              >
                Escolher outro serviço
              </Button>
            </div>
          </div>
        ) : submittedResult ? (
          <div style={{ display: "grid", gap: "var(--space-4)" }}>
            <div
              className="abba-state"
              style={{
                backgroundColor: "var(--abba-success-bg)",
                borderColor: "var(--abba-success-border)",
              }}
              role="status"
            >
              <span
                className="abba-state__eyebrow"
                style={{ color: "var(--abba-success)" }}
              >
                {submittedResult.savedToApi
                  ? `Lead #${submittedResult.leadId} registrado no sistema`
                  : "Resumo pronto para atendimento"}
              </span>
              <h3 className="abba-state__title">
                Tudo pronto para enviar no WhatsApp comercial
              </h3>
              <p className="abba-state__desc">
                {submittedResult.savedToApi
                  ? "Seus dados e a origem da campanha já foram gravados no painel comercial da Abba Log. Clique abaixo para abrir o WhatsApp com a mensagem preenchida."
                  : "Sua mensagem está estruturada abaixo. Clique para enviar no WhatsApp comercial sem perder nenhum dado digitado."}
              </p>
            </div>

            <div style={{ display: "grid", gap: "10px" }}>
              {submittedResult.whatsappUrl ? (
                <a
                  href={submittedResult.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="abba-btn abba-btn--s1-primary abba-btn--lg abba-btn--full"
                  onClick={() =>
                    trackEvent("whatsapp_click", {
                      source_page: pathname,
                      channel: "quote_submit_cta",
                      service,
                    })
                  }
                >
                  <span>
                    Abrir WhatsApp ({formatBrazilPhone(primaryDigits)})
                  </span>
                  <span className="abba-btn__arrow" aria-hidden="true">
                    →
                  </span>
                </a>
              ) : (
                <div className="abba-alert-error" role="status">
                  <span>
                    WhatsApp comercial ainda não configurado nesta variável de
                    ambiente (<code>NEXT_PUBLIC_WHATSAPP_PRIMARY</code>). Use o
                    botão abaixo para copiar o resumo.
                  </span>
                </div>
              )}

              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                <Button variant="s1-subtle" onClick={handleCopySummary}>
                  {submittedResult.copied
                    ? "Resumo copiado!"
                    : "Copiar resumo da cotação"}
                </Button>
                <Button variant="s1-outline" onClick={handleReset}>
                  Nova cotação
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {step === 1 ? (
              <>
                <div className="abba-field">
                  <label htmlFor={`${formUid}-service`} className="abba-label">
                    Serviço desejado *
                  </label>
                  <select
                    id={`${formUid}-service`}
                    className="abba-input"
                    value={service}
                    onChange={(e) => {
                      ensureQuoteStarted();
                      setService(e.target.value as ServiceSlug | "fora-escopo");
                      setError(null);
                    }}
                  >
                    {SERVICE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={compact ? "abba-field" : "s1-form-row"}>
                  <div className="abba-field">
                    <label htmlFor={`${formUid}-origin`} className="abba-label">
                      Origem (cidade ou CEP) *
                    </label>
                    <input
                      id={`${formUid}-origin`}
                      className={`abba-input ${error && !origin.trim() ? "abba-input--error" : ""}`}
                      value={origin}
                      onFocus={ensureQuoteStarted}
                      onChange={(e) => {
                        setOrigin(e.target.value);
                        setError(null);
                      }}
                      placeholder="Ex.: Campinas / SP ou CEP"
                    />
                  </div>
                  <div className="abba-field">
                    <label htmlFor={`${formUid}-dest`} className="abba-label">
                      {service === "armazenagem"
                        ? "Destino previsto (opcional)"
                        : "Destino (cidade ou CEP) *"}
                    </label>
                    <input
                      id={`${formUid}-dest`}
                      className={`abba-input ${
                        error && service !== "armazenagem" && !destination.trim()
                          ? "abba-input--error"
                          : ""
                      }`}
                      value={destination}
                      onFocus={ensureQuoteStarted}
                      onChange={(e) => {
                        setDestination(e.target.value);
                        setError(null);
                      }}
                      placeholder="Qualquer cidade do Brasil"
                    />
                  </div>
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <div className="abba-field">
                  <label htmlFor={`${formUid}-cargo`} className="abba-label">
                    Tipo de carga / mercadoria *
                  </label>
                  <input
                    id={`${formUid}-cargo`}
                    className={`abba-input ${error && !cargoType.trim() ? "abba-input--error" : ""}`}
                    value={cargoType}
                    onChange={(e) => {
                      setCargoType(e.target.value);
                      setError(null);
                    }}
                    placeholder="Ex.: Carga paletizada, máquinas, mudança 3 cômodos..."
                  />
                </div>
                <div className="s1-form-row">
                  <div className="abba-field">
                    <label htmlFor={`${formUid}-date`} className="abba-label">
                      Data desejada (opcional)
                    </label>
                    <input
                      id={`${formUid}-date`}
                      type="date"
                      className="abba-input"
                      value={desiredDate}
                      onChange={(e) => setDesiredDate(e.target.value)}
                    />
                  </div>
                  <div className="abba-field">
                    <label htmlFor={`${formUid}-urgency`} className="abba-label">
                      Urgência
                    </label>
                    <select
                      id={`${formUid}-urgency`}
                      className="abba-input"
                      value={urgency}
                      onChange={(e) => setUrgency(e.target.value)}
                    >
                      <option>Programada (a combinar)</option>
                      <option>Próximos 3 dias</option>
                      <option>Urgente (sujeito à disponibilidade)</option>
                    </select>
                  </div>
                </div>
                <div className="s1-form-row">
                  <div className="abba-field">
                    <label htmlFor={`${formUid}-weight`} className="abba-label">
                      Peso aproximado (opcional)
                    </label>
                    <input
                      id={`${formUid}-weight`}
                      className="abba-input"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      placeholder="Ex.: 1.500 kg"
                    />
                  </div>
                  <div className="abba-field">
                    <label htmlFor={`${formUid}-volume`} className="abba-label">
                      Volume / paletes (opcional)
                    </label>
                    <input
                      id={`${formUid}-volume`}
                      className="abba-input"
                      value={volume}
                      onChange={(e) => setVolume(e.target.value)}
                      placeholder="Ex.: 4 paletes ou 12 m³"
                    />
                  </div>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: "var(--text-xs)",
                    color: "var(--abba-muted)",
                  }}
                >
                  A disponibilidade do veículo e o valor real são confirmados pela equipe comercial após análise da rota.
                </p>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <div className="s1-form-row">
                  <div className="abba-field">
                    <label htmlFor={`${formUid}-name`} className="abba-label">
                      Seu nome ou empresa *
                    </label>
                    <input
                      id={`${formUid}-name`}
                      className={`abba-input ${error && !contactName.trim() ? "abba-input--error" : ""}`}
                      value={contactName}
                      onChange={(e) => {
                        setContactName(e.target.value);
                        setError(null);
                      }}
                      placeholder="Nome / Razão social"
                    />
                  </div>
                  <div className="abba-field">
                    <label htmlFor={`${formUid}-wa`} className="abba-label">
                      WhatsApp com DDD *
                    </label>
                    <input
                      id={`${formUid}-wa`}
                      type="tel"
                      inputMode="numeric"
                      className={`abba-input ${error && whatsapp.replace(/\D/g, "").length < 10 ? "abba-input--error" : ""}`}
                      value={whatsapp}
                      onChange={(e) => {
                        setWhatsapp(maskPhone(e.target.value));
                        setError(null);
                      }}
                      placeholder="(19) 99999-9999"
                    />
                  </div>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: "var(--text-xs)",
                    color: "var(--abba-muted)",
                  }}
                >
                  Usamos seu telefone apenas para retornar esta cotação, conforme nossa{" "}
                  <Link
                    href="/privacidade"
                    style={{ textDecoration: "underline", color: "var(--abba-cyan)" }}
                  >
                    Política de Privacidade
                  </Link>
                  .
                </p>
                <details style={{ marginTop: "4px" }}>
                  <summary
                    style={{
                      cursor: "pointer",
                      fontSize: "var(--text-xs)",
                      fontWeight: 700,
                      color: "var(--abba-cyan)",
                    }}
                  >
                    Revisar ou editar mensagem do WhatsApp (opcional)
                  </summary>
                  <div className="abba-field" style={{ marginTop: "8px" }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <label htmlFor={`${formUid}-summary`} className="abba-label">
                        Resumo antes de enviar
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setSummaryText(buildSummary());
                          setSummaryEdited(false);
                        }}
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--abba-cyan)",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                          textDecoration: "underline",
                        }}
                      >
                        Restaurar texto
                      </button>
                    </div>
                    <textarea
                      id={`${formUid}-summary`}
                      rows={6}
                      className="abba-input"
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: "12px",
                        lineHeight: 1.55,
                        backgroundColor: "var(--abba-surface)",
                      }}
                      value={summaryEdited ? summaryText : buildSummary()}
                      onChange={(e) => {
                        setSummaryText(e.target.value);
                        setSummaryEdited(true);
                      }}
                    />
                  </div>
                </details>
              </>
            ) : null}

            {error ? (
              <div className="abba-alert-error" role="alert">
                <span aria-hidden="true">!</span>
                <span>{error}</span>
              </div>
            ) : null}
          </>
        )}
      </div>

      {!isDisqualified && !submittedResult ? (
        <div className="s1-quote-card__foot">
          {step > 1 ? (
            <Button
              variant="s1-subtle"
              onClick={() => {
                setError(null);
                setStep((s) => Math.max(1, s - 1));
              }}
            >
              ← Voltar
            </Button>
          ) : (
            <span style={{ fontSize: "var(--text-xs)", color: "var(--abba-muted)" }}>
              Sem compromisso · Atendimento 24h
            </span>
          )}

          {step < 3 ? (
            <Button variant="s1-primary" arrow onClick={handleNext}>
              {step === 1 ? "Continuar para carga" : "Continuar para contato"}
            </Button>
          ) : (
            <Button
              variant="s1-primary"
              arrow
              loading={submitting}
              onClick={handleSubmit}
            >
              Enviar cotação e abrir WhatsApp
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
