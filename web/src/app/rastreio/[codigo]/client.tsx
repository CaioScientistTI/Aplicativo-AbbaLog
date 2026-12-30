"use client";
import { useEffect, useState } from "react";
import { apiRequest, type PortalTrackingDto } from "@/lib/app-api";

export function RastreioClient({ codigo }: { codigo: string }) {
  const [data, setData] = useState<PortalTrackingDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiRequest<PortalTrackingDto>(`/portal/${encodeURIComponent(codigo)}/`, { token: null })
      .then(setData).catch((e) => setError(e instanceof Error ? e.message : "Não foi possível consultar."));
  }, [codigo]);
  return (
    <main style={{ minHeight: "100vh", background: "var(--abba-navy)", color: "var(--abba-on-dark)", padding: "32px 18px" }}>
      <section style={{ maxWidth: 720, margin: "0 auto", display: "grid", gap: 16 }}>
        <p style={{ color: "var(--abba-yellow)", fontWeight: 800, letterSpacing: 1 }}>ABBA LOG · ACOMPANHAMENTO</p>
        <h1 style={{ margin: 0, fontSize: 34 }}>Sua carga, sem mistério.</h1>
        {error ? <p role="alert">{error} Confira o código recebido.</p> : null}
        {!data && !error ? <p role="status">Consultando…</p> : null}
        {data ? <>
          <article style={{ background: "var(--abba-surface)", color: "var(--abba-navy)", borderRadius: 18, padding: 20, display: "grid", gap: 8 }}>
            <strong style={{ fontSize: 24 }}>{data.status_label}</strong>
            {data.destination ? <span>Destino: {data.destination}</span> : null}
            {data.service ? <span>Serviço: {data.service}</span> : null}
            {data.vehicle_plate_masked ? <span>Veículo: {data.vehicle_plate_masked}</span> : null}
            <span>Início: {new Date(data.started_at).toLocaleString("pt-BR")}</span>
            {data.delivery ? <span>Recebido por {data.delivery.receiver} em {new Date(data.delivery.delivered_at).toLocaleString("pt-BR")}</span> : <span>{data.eta_note}</span>}
          </article>
          <ol style={{ display: "grid", gap: 10, paddingLeft: 20 }}>
            {data.events.map((e, i) => <li key={i}>{e.kind}{e.city ? ` · ${e.city}` : ""} — {new Date(e.occurred_at).toLocaleString("pt-BR")}</li>)}
          </ol>
          {data.events.length === 0 ? <p>Ainda sem eventos registrados nesta viagem.</p> : null}
        </> : null}
      </section>
    </main>
  );
}
