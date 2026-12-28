import type { TripGpsPointDto } from "@/lib/app-api";

export function TripTrailMap({
  points,
  tripId,
}: {
  points: TripGpsPointDto[];
  tripId: number;
}) {
  if (points.length === 0) {
    return (
      <div className="abba-state abba-state--dark">
        <span className="abba-state__eyebrow">Trilha GPS · Viagem #{tripId}</span>
        <p className="abba-state__desc">
          Nenhum ponto GPS registrado nesta viagem (operação sem sinal ou perfil
          sem rastreamento).
        </p>
      </div>
    );
  }

  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const spanLat = Math.max(maxLat - minLat, 0.002);
  const spanLng = Math.max(maxLng - minLng, 0.002);

  const W = 760;
  const H = 240;
  const PAD = 36;

  const projected = points.map((p) => {
    const x = PAD + ((p.lng - minLng) / spanLng) * (W - PAD * 2);
    const y = H - PAD - ((p.lat - minLat) / spanLat) * (H - PAD * 2);
    return { ...p, x, y };
  });

  const polyline = projected.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const first = projected[0];
  const last = projected[projected.length - 1];

  return (
    <div className="a2-card" style={{ display: "grid", gap: "10px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <span className="a2-metric-label">
          Mapa da trilha GPS · Viagem #{tripId} ({points.length} pontos)
        </span>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${last.lat},${last.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{ fontSize: "12px", color: "var(--abba-yellow)", fontWeight: 700, textDecoration: "underline" }}
        >
          Abrir último ponto no Google Maps ↗
        </a>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Trilha GPS da viagem ${tripId} com ${points.length} pontos`}
        style={{
          width: "100%",
          maxHeight: "280px",
          height: "auto",
          borderRadius: "10px",
          backgroundColor: "#07162A",
          border: "1px solid var(--abba-navy-border)",
        }}
      >
        {projected.length >= 2 ? (
          <polyline
            points={polyline}
            fill="none"
            stroke="#FFD400"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {projected.map((p, idx) => (
          <g key={p.id}>
            {p.is_mock_suspected ? (
              <circle cx={p.x} cy={p.y} r="10" fill="none" stroke="#E74C3C" strokeWidth="2" />
            ) : null}
            <circle
              cx={p.x}
              cy={p.y}
              r={idx === 0 || idx === projected.length - 1 ? 6 : 3.5}
              fill={
                idx === 0
                  ? "#2ECC71"
                  : idx === projected.length - 1
                    ? "#FFD400"
                    : "#3BA6E8"
              }
            />
          </g>
        ))}

        <text x="12" y="18" fill="#B9D7F5" fontFamily="ui-monospace, monospace" fontSize="12">
          Início: {first.lat.toFixed(4)}, {first.lng.toFixed(4)}
        </text>
        <text x="12" y={H - 10} fill="#FFD400" fontFamily="ui-monospace, monospace" fontSize="12">
          Último: {last.lat.toFixed(4)}, {last.lng.toFixed(4)}
        </text>
      </svg>
    </div>
  );
}
