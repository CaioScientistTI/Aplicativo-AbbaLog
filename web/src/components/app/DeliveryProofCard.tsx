"use client";
import { useRef, useState } from "react";
import { ApiError, apiRequest } from "@/lib/app-api";
import { enqueueOfflineAction, generateSyncId } from "@/lib/offline-queue";
import { BRAND_COLOR_TOKENS } from "@/design-system/tokens";

interface DeliveryProofCardProps {
  tripId?: number;
  localTripRef?: string;
  trackingCode?: string;
}

export function DeliveryProofCard({ tripId, localTripRef, trackingCode }: DeliveryProofCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [receiver, setReceiver] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "warn" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [syncId, setSyncId] = useState(() => generateSyncId("proof"));

  const pos = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (canvasRef.current!.width / r.width),
      y: (e.clientY - r.top) * (canvasRef.current!.height / r.height),
    };
  };

  const start = (e: React.PointerEvent) => {
    drawing.current = true;
    canvasRef.current?.setPointerCapture(e.pointerId);
    const c = canvasRef.current!.getContext("2d")!;
    const p = pos(e);
    c.beginPath();
    c.moveTo(p.x, p.y);
  };

  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    setDrawn(true);
    const c = canvasRef.current!.getContext("2d")!;
    const p = pos(e);
    c.lineWidth = 3;
    c.lineCap = "round";
    c.strokeStyle = BRAND_COLOR_TOKENS.find((t) => t.cssVar === "--abba-navy")?.hex ?? "black";
    c.lineTo(p.x, p.y);
    c.stroke();
  };

  const stopDrawing = () => {
    drawing.current = false;
  };

  const clear = () => {
    setDrawn(false);
    setMsg(null);
    const cv = canvasRef.current!;
    cv.getContext("2d")!.clearRect(0, 0, cv.width, cv.height);
  };

  const save = async () => {
    if (receiver.trim().length < 2) {
      setMsg({ kind: "err", text: "Informe o nome de quem recebeu a carga." });
      return;
    }
    if (!drawn) {
      setMsg({ kind: "err", text: "Assinatura em branco: peça ao recebedor para assinar na área branca." });
      return;
    }

    const payload = {
      receiver_name: receiver.trim(),
      signature_data_url: canvasRef.current!.toDataURL("image/png"),
      client_sync_id: syncId,
    };

    setSaving(true);
    setMsg(null);

    try {
      if (tripId && navigator.onLine) {
        await apiRequest(`/trips/${tripId}/delivery-proof/`, {
          method: "POST",
          body: payload,
        });
        setMsg({
          kind: "ok",
          text: "Entrega confirmada. Canhoto digital salvo e gestão notificada.",
        });
        setSyncId(generateSyncId("proof"));
        return;
      }
      throw new ApiError("Sem sinal", 0, { isNetworkError: true });
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError && err.status >= 400 && err.status < 500) {
        setMsg({ kind: "err", text: err.message });
        return;
      }
      if (!tripId && !localTripRef) {
        setMsg({ kind: "err", text: "Nenhuma viagem vinculada para salvar o canhoto." });
        return;
      }
      await enqueueOfflineAction({
        id: syncId,
        kind: "DELIVERY_PROOF",
        serverTripId: tripId,
        localTripRef,
        payload,
      });
      setMsg({
        kind: "warn",
        text: "Sem sinal agora: canhoto salvo com segurança neste aparelho. Ele será enviado assim que a internet voltar.",
      });
      setSyncId(generateSyncId("proof"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="a2-card rota-glass rota-card"
      style={{ display: "grid", gap: "14px" }}
      aria-label="Canhoto digital"
    >
      <div>
        <span className="a2-metric-label" style={{ color: "var(--abba-yellow)" }}>
          Comprovante de entrega
        </span>
        <h3 style={{ margin: "4px 0 0", fontSize: "19px", fontWeight: 800 }}>
          Canhoto digital
        </h3>
      </div>

      <div className="abba-field">
        <label htmlFor="delivery-receiver-name" className="a2-metric-label">
          Quem recebeu a carga?
        </label>
        <input
          id="delivery-receiver-name"
          className="abba-input"
          value={receiver}
          onChange={(e) => setReceiver(e.target.value)}
          placeholder="Nome de quem recebeu"
        />
      </div>

      <div className="abba-field">
        <span className="a2-metric-label">Assinatura na tela</span>
        <div
          style={{
            position: "relative",
            borderRadius: "12px",
            border: "2px solid var(--abba-cyan)",
            background: "var(--abba-surface)",
            overflow: "hidden",
          }}
        >
          <canvas
            ref={canvasRef}
            width={640}
            height={220}
            aria-label="Área de assinatura do recebedor"
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={stopDrawing}
            onPointerCancel={stopDrawing}
            onPointerLeave={stopDrawing}
            style={{
              display: "block",
              width: "100%",
              height: "168px",
              background: "var(--abba-surface)",
              touchAction: "none",
              cursor: "crosshair",
            }}
          />
          {!drawn ? (
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "none",
                color: "var(--abba-muted)",
                fontSize: "14px",
                fontWeight: 600,
                gap: "14px",
              }}
            >
              <span>Peça ao recebedor para assinar aqui</span>
              <span
                style={{
                  width: "76%",
                  borderBottom: "1.5px dashed var(--abba-border)",
                }}
              />
            </div>
          ) : null}
        </div>
      </div>

      {msg ? (
        <div
          role={msg.kind === "err" ? "alert" : "status"}
          style={{
            padding: "10px 12px",
            borderRadius: "10px",
            fontSize: "13px",
            fontWeight: 700,
            border:
              msg.kind === "err"
                ? "1px solid var(--abba-danger-on-dark)"
                : msg.kind === "warn"
                  ? "1px solid var(--abba-yellow)"
                  : "1px solid var(--abba-success-on-dark)",
            color:
              msg.kind === "err"
                ? "var(--abba-danger-on-dark)"
                : msg.kind === "warn"
                  ? "var(--abba-yellow)"
                  : "var(--abba-success-on-dark)",
            background: "var(--abba-navy-deep)",
          }}
        >
          {msg.text}
        </div>
      ) : null}

      <button
        type="button"
        className="abba-btn abba-btn--a2-primary"
        onClick={() => void save()}
        disabled={saving}
        style={{ width: "100%", minHeight: "52px", fontWeight: 800 }}
      >
        {saving ? "Salvando canhoto…" : "Confirmar entrega e salvar canhoto"}
      </button>

      <div style={{ display: "grid", gridTemplateColumns: trackingCode ? "1fr 1fr" : "1fr", gap: "10px" }}>
        <button
          type="button"
          className="abba-btn abba-btn--a2-ghost"
          onClick={clear}
          style={{ width: "100%", minHeight: "46px" }}
        >
          Limpar assinatura
        </button>
        {trackingCode ? (
          <a
            href={`/rastreio/${trackingCode}`}
            target="_blank"
            rel="noreferrer"
            className="abba-btn abba-btn--a2-ghost"
            style={{ width: "100%", minHeight: "46px", textAlign: "center" }}
          >
            Link do cliente
          </a>
        ) : null}
      </div>
    </section>
  );
}

