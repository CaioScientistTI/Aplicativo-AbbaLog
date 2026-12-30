/**
 * Mapa do hub Abba Log: coordenadas reais (lat/lng) das cidades atendidas
 * e contorno simplificado do Brasil para o fallback SVG.
 * Fonte única para Leaflet/OpenStreetMap e para o desenho sem tiles.
 */
export interface HubCity {
  name: string;
  uf: string;
  lat: number;
  lng: number;
  /** Rótulo permanente no mapa (só capitais/corredores principais). */
  label?: boolean;
  /** Lado do rótulo, escolhido para não colidir no cluster Sudeste. */
  labelSide?: "left" | "right" | "top" | "bottom";
  /** Rótulo curto do mapa (evita colisão no cluster Sudeste). */
  shortLabel?: string;
  /** false = tooltip Leaflet só sob toque/clique (borda leste colide/corta). */
  leafletPermanent?: boolean;
}

export const HUB_CAMPINAS: HubCity = {
  name: "Campinas (TIC)",
  uf: "SP",
  lat: -22.9056,
  lng: -47.0608,
  label: true,
  labelSide: "left",
};

/** Corredores principais + capitais que mostram a malha nacional. */
export const HUB_DESTINATIONS: HubCity[] = [
  { name: "São Paulo", uf: "SP", lat: -23.5505, lng: -46.6333, label: true, labelSide: "bottom", shortLabel: "SP" },
  { name: "Jundiaí", uf: "SP", lat: -23.1857, lng: -46.8978 },
  { name: "Sorocaba", uf: "SP", lat: -23.5015, lng: -47.4526 },
  { name: "Santos", uf: "SP", lat: -23.9608, lng: -46.3336 },
  { name: "Ribeirão Preto", uf: "SP", lat: -21.1775, lng: -47.8103 },
  { name: "Rio de Janeiro", uf: "RJ", lat: -22.9068, lng: -43.1729, label: true, labelSide: "right", shortLabel: "RJ" },
  { name: "Belo Horizonte", uf: "MG", lat: -19.9167, lng: -43.9345, label: true, labelSide: "top", shortLabel: "BH" },
  { name: "Curitiba", uf: "PR", lat: -25.4284, lng: -49.2733, label: true, labelSide: "left" },
  { name: "Porto Alegre", uf: "RS", lat: -30.0346, lng: -51.2177, label: true, labelSide: "left" },
  { name: "Brasília", uf: "DF", lat: -15.7939, lng: -47.8828, label: true, labelSide: "left" },
  { name: "Salvador", uf: "BA", lat: -12.9714, lng: -38.5014, label: true, labelSide: "right", leafletPermanent: false },
  { name: "Recife", uf: "PE", lat: -8.0476, lng: -34.877, label: true, labelSide: "left" },
  { name: "Belém", uf: "PA", lat: -1.4558, lng: -48.4902, label: true, labelSide: "left" },
  { name: "Manaus", uf: "AM", lat: -3.119, lng: -60.0217, label: true, labelSide: "left" },
];

/**
 * Contorno simplificado do Brasil em [lat, lng], sentido horário a partir
 * do extremo leste. Pontos sobre a fronteira/costa reais — suficiente para
 * reconhecer o país no fallback, sem fingir precisão cartográfica.
 */
export const BRAZIL_OUTLINE: ReadonlyArray<readonly [number, number]> = [
  [-7.12, -34.8], // Ponta do Seixas/PB (extremo leste)
  [-5.79, -35.21], // Natal/RN
  [-4.2, -37.3], // costa CE
  [-3.73, -38.52], // Fortaleza/CE
  [-2.9, -41.8], // costa PI/MA
  [-2.53, -44.3], // São Luís/MA
  [-1.45, -48.49], // Belém/PA
  [0.2, -50.5], // foz do Amazonas/AP
  [4.43, -51.8], // Oiapoque/AP (extremo norte costeiro)
  [4.6, -55.5], // fronteira Guianas
  [5.27, -60.2], // Monte Roraima/RR
  [2.2, -63.5], // fronteira Venezuela
  [1.2, -66.85], // fronteira Colômbia
  [-0.8, -69.9], // alto Rio Negro/AM
  [-4.23, -69.94], // Tabatinga/AM
  [-6.5, -72.5], // fronteira Peru
  [-7.53, -73.99], // Serra do Divisor/AC (extremo oeste)
  [-9.8, -72.8], // Acre
  [-11.0, -69.0], // Rondônia/Bolívia
  [-13.5, -65.3], // fronteira Bolívia/MT
  [-16.0, -60.0], // Cáceres/MT
  [-17.7, -57.7], // Corumbá/MS
  [-20.0, -58.2], // fronteira Paraguai/MS
  [-22.6, -55.7], // Ponta Porã/MS
  [-24.0, -54.3], // Guaíra/PR
  [-25.55, -54.59], // Foz do Iguaçu/PR
  [-27.2, -55.7], // fronteira Argentina/SC
  [-28.8, -56.0], // São Borja/RS
  [-30.2, -57.6], // Uruguaiana/RS
  [-32.0, -55.5], // fronteira Uruguai
  [-33.74, -53.37], // Chuí/RS (extremo sul)
  [-32.0, -52.1], // costa RS
  [-30.03, -51.22], // Porto Alegre/RS
  [-28.5, -48.85], // costa SC
  [-25.5, -48.5], // costa PR
  [-24.0, -46.4], // Santos/SP
  [-23.0, -44.8], // costa RJ
  [-20.32, -40.29], // Vitória/ES
  [-17.5, -39.2], // costa BA
  [-12.97, -38.5], // Salvador/BA
  [-10.9, -37.05], // Aracaju/SE
  [-9.67, -35.74], // Maceió/AL
  [-8.05, -34.88], // Recife/PE
];

/** Janela geográfica do fallback (graus), com respiro ao redor do país. */
export const BRAZIL_VIEW = { minLat: -34.6, maxLat: 6.2, minLng: -74.6, maxLng: -34.2 };

/** Projeta lat/lng (equiretangular) para o viewBox do fallback SVG. */
export function projectBrazil(
  lat: number,
  lng: number,
  width = 420,
  height = 400,
): { x: number; y: number } {
  const { minLat, maxLat, minLng, maxLng } = BRAZIL_VIEW;
  return {
    x: ((lng - minLng) / (maxLng - minLng)) * width,
    y: ((maxLat - lat) / (maxLat - minLat)) * height,
  };
}

export function brazilOutlinePath(width = 420, height = 400): string {
  return (
    BRAZIL_OUTLINE.map(([lat, lng], i) => {
      const { x, y } = projectBrazil(lat, lng, width, height);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(" ") + " Z"
  );
}

/** Posição do rótulo no fallback SVG conforme o lado anti-colisão. */
export function fallbackLabel(
  city: HubCity,
  width = 420,
  height = 400,
): { x: number; y: number; anchor: "start" | "middle" | "end" } {
  const p = projectBrazil(city.lat, city.lng, width, height);
  switch (city.labelSide ?? "right") {
    case "left":
      return { x: p.x - 7, y: p.y + 4, anchor: "end" };
    case "top":
      return { x: p.x, y: p.y - 9, anchor: "middle" };
    case "bottom":
      return { x: p.x, y: p.y + 17, anchor: "middle" };
    default:
      return { x: p.x + 7, y: p.y + 4, anchor: "start" };
  }
}
