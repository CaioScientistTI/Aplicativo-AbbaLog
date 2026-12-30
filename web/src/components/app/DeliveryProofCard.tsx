"use client";
import { useRef, useState } from "react";
import { apiRequest } from "@/lib/app-api";
import { generateSyncId } from "@/lib/offline-queue";
import { BRAND_COLOR_TOKENS } from "@/design-system/tokens";

export function DeliveryProofCard({ tripId, trackingCode }: { tripId: number; trackingCode?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [receiver, setReceiver] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [syncId] = useState(() => generateSyncId());
  const pos = (e: React.PointerEvent) => { const r = canvasRef.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) * (canvasRef.current!.width / r.width), y: (e.clientY - r.top) * (canvasRef.current!.height / r.height) }; };
  const start = (e: React.PointerEvent) => { drawing.current = true; const c = canvasRef.current!.getContext("2d")!; const p = pos(e); c.beginPath(); c.moveTo(p.x, p.y); };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; setDrawn(true); const c = canvasRef.current!.getContext("2d")!; const p = pos(e); c.lineWidth = 2.5; c.lineCap = "round"; c.strokeStyle = BRAND_COLOR_TOKENS.find((t) => t.cssVar === "--abba-navy")?.hex ?? "black"; c.lineTo(p.x, p.y); c.stroke(); };
  const clear = () => { setDrawn(false); const cv = canvasRef.current!; cv.getContext("2d")!.clearRect(0, 0, cv.width, cv.height); };
  const save = async () => {
    if (receiver.trim().length < 2) { setMsg("Informe quem recebeu."); return; }
    if (!drawn) { setMsg("Assinatura em branco: peça ao recebedor para assinar."); return; }
    if (!navigator.onLine) { setMsg("Sem internet: canhoto NÃO salvo. Mantenha a tela aberta e tente de novo quando voltar o sinal."); return; }
    setSaving(true);
    try {
      await apiRequest(`/trips/${tripId}/delivery-proof/`, { method: "POST", body: { receiver_name: receiver.trim(), signature_data_url: canvasRef.current!.toDataURL("image/png"), client_sync_id: syncId } });
      setMsg("Canhoto digital registrado. Gestor foi notificado.");
    } catch (err) { setMsg(err instanceof Error ? err.message : "Falha ao registrar canhoto."); }
    finally { setSaving(false); }
  };
  return (
    <section className="a2-card rota-glass rota-card" style={{ display: "grid", gap: 12 }} aria-label="Canhoto digital">
      <h3 style={{ margin: 0 }}>Entrega · canhoto digital</h3>
      <label>Quem recebeu<input value={receiver} onChange={(e) => setReceiver(e.target.value)} placeholder="Nome do recebedor" style={{ width: "100%", minHeight: 44, marginTop: 6 }} /></label>
      <canvas ref={canvasRef} width={640} height={220} aria-label="Área de assinatura do recebedor" onPointerDown={start} onPointerMove={move} onPointerUp={() => { drawing.current = false; }} onPointerLeave={() => { drawing.current = false; }} style={{ width: "100%", height: 160, background: "var(--abba-surface)", borderRadius: 12, touchAction: "none" }} />
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" onClick={clear}>Limpar assinatura</button>
        <button type="button" onClick={save} disabled={saving} style={{ fontWeight: 800 }}>{saving ? "Salvando…" : "Registrar entrega"}</button>
        {trackingCode ? <a href={`/rastreio/${trackingCode}`} target="_blank" rel="noreferrer">Link do cliente</a> : null}
      </div>
      {msg ? <p role="status" style={{ margin: 0 }}>{msg}</p> : null}
    </section>
  );
}
