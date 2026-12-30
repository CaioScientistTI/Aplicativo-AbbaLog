export function BrazilHubMap() {
  return (
    <div
      style={{
        backgroundColor: "var(--abba-navy-deep)",
        borderRadius: "var(--radius-xl)",
        padding: "var(--space-6)",
        color: "var(--abba-white)",
        border: "1px solid var(--abba-navy-border)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          marginBottom: "var(--space-4)",
        }}
      >
        <span className="abba-badge abba-badge--yellow">Hub TIC Campinas/SP</span>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", opacity: 0.78 }}>
          Malha Nacional · 24h
        </span>
      </div>

      <svg
        viewBox="0 0 420 280"
        role="img"
        aria-label="Mapa ilustrativo de rotas rodoviárias saindo do hub TIC Campinas/SP para todo o Brasil"
        style={{ width: "100%", height: "auto", display: "block" }}
      >
        {/* Silhueta geométrica leve do Brasil */}
        <path
          d="M158 26 L236 32 L316 74 L356 112 L338 158 L296 196 L262 246 L224 264 L198 228 L168 202 L124 166 L82 126 L70 84 L112 46 Z"
          fill="var(--abba-navy-surface)"
          stroke="var(--abba-cyan)"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />

        {/* Corredores rodoviários saindo de Campinas (246, 198) */}
        <g stroke="var(--abba-yellow)" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.82" fill="none">
          <path d="M246 198 Q265 186 286 192" />
          <path d="M246 198 Q262 162 280 156" />
          <path d="M246 198 Q232 222 222 238" />
          <path d="M246 198 Q210 150 218 122" />
          <path d="M246 198 Q298 142 328 106" />
          <path d="M246 198 Q176 144 134 88" />
        </g>

        {/* Destinos regionais */}
        <g fill="var(--abba-cyan-bright)">
          <circle cx="286" cy="192" r="4" />
          <circle cx="280" cy="156" r="4" />
          <circle cx="222" cy="238" r="4" />
          <circle cx="218" cy="122" r="4" />
          <circle cx="328" cy="106" r="4" />
          <circle cx="134" cy="88" r="4" />
        </g>

        {/* Hub Campinas (TIC) */}
        <circle cx="246" cy="198" r="11" fill="var(--abba-yellow)" fillOpacity="0.22" />
        <circle cx="246" cy="198" r="5.5" fill="var(--abba-yellow)" />

        {/* Rótulos limpos (>= 12px) */}
        <g fontFamily="ui-monospace, monospace" fontSize="12" fill="var(--abba-on-dark)" fontWeight="700">
          <text x="148" y="212" fill="var(--abba-yellow)">Campinas (TIC)</text>
          <text x="294" y="196" fill="var(--abba-map-label)">RJ</text>
          <text x="288" y="158" fill="var(--abba-map-label)">BH / MG</text>
          <text x="232" y="246" fill="var(--abba-map-label)">Sul</text>
          <text x="150" y="122" fill="var(--abba-map-label)">Centro-Oeste</text>
          <text x="292" y="96" fill="var(--abba-map-label)">Nordeste</text>
          <text x="90" y="82" fill="var(--abba-map-label)">Norte</text>
        </g>
      </svg>

      <p style={{ margin: "12px 0 0", fontSize: "12px", color: "var(--abba-on-dark-75)", lineHeight: 1.5 }}>
        Saída estratégica do Terminal Intermodal de Cargas (TIC) em Campinas/SP com
        atendimento rodoviário para todo o território nacional.
      </p>
    </div>
  );
}
