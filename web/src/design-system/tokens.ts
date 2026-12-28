export interface ColorToken {
  name: string;
  cssVar: string;
  hex: string;
  usage: string;
  onDark?: boolean;
}

export const BRAND_COLOR_TOKENS: ColorToken[] = [
  {
    name: "Amarelo Único S1",
    cssVar: "--abba-yellow",
    hex: "#FFD400",
    usage: "Topo do Site S1, seta do CTA e botão principal do App A2. Sem degradê ou segundo amarelo.",
  },
  {
    name: "Azul-Marinho",
    cssVar: "--abba-navy",
    hex: "#06264D",
    usage: "Navegação S1, botões primários, títulos e hierarquia institucional.",
    onDark: true,
  },
  {
    name: "Azul-Marinho Profundo",
    cssVar: "--abba-navy-deep",
    hex: "#0B1F38",
    usage: "Base principal do App A2 Elegante Refinado e rodapé institucional.",
    onDark: true,
  },
  {
    name: "Azul / Ciano",
    cssVar: "--abba-cyan",
    hex: "#0877B8",
    usage: "Acento secundário da identidade dos folders, links ativos e destaques técnicos.",
    onDark: true,
  },
  {
    name: "Preto Tipográfico",
    cssVar: "--abba-black",
    hex: "#0B131E",
    usage: "Headlines de alto contraste sobre o amarelo único S1.",
    onDark: true,
  },
  {
    name: "Superfície Clara",
    cssVar: "--abba-surface",
    hex: "#F7FAFF",
    usage: "Seções alternadas, fundos de resumo e cards técnicos.",
  },
];

export const SPACING_TOKENS = [
  { token: "--space-2", px: "8px", role: "Gap compacto / badges" },
  { token: "--space-4", px: "16px", role: "Padding de controles e cards densos" },
  { token: "--space-6", px: "24px", role: "Padding padrão de cards e formulários" },
  { token: "--space-8", px: "32px", role: "Margem lateral desktop e grupos" },
  { token: "--space-12", px: "48px", role: "Ritmo entre blocos editoriais" },
  { token: "--space-16", px: "64px", role: "Respiro vertical de seções" },
];

export const RADIUS_TOKENS = [
  { token: "--radius-sm", px: "8px", role: "Inputs, badges e chips" },
  { token: "--radius-md", px: "12px", role: "Botões principais e blocos internos" },
  { token: "--radius-lg", px: "16px", role: "Cards de serviço e galeria" },
  { token: "--radius-xl", px: "22px", role: "Card da Cotação Guiada e shell A2" },
];

/**
 * Dados institucionais confirmados pelo Caio e pelo folder oficial.
 * Qualquer item ainda não fechado fica explicitamente marcado como [PREENCHER].
 */
export const CONFIRMED_COMPANY_INFO = {
  brandName: "Abba Log Transportes",
  cnpj: "09.073.173/0001-04",
  addressLine1: "R. Armando de Campos, 420",
  addressLine2: "Terminal Intermodal de Cargas (TIC) · Campinas/SP",
  hours: "24 horas por dia",
  coverage: "Atendimento em todo o Brasil",
  fleetSummary:
    "Frotas de pequeno, médio e grande porte com carroceria, sider, baú e plataforma.",
  domainPending: "[PREENCHER: domínio oficial]",
} as const;

export const REAL_FLEET_GALLERY = [
  {
    src: "/frota/scania-sider.webp",
    alt: "Carreta Scania Sider da Abba Log Transportes",
    label: "Grande porte · Carreta Sider",
    width: 1344,
    height: 756,
  },
  {
    src: "/frota/caminhoes-sider-bau.webp",
    alt: "Caminhões baú e sider azul da Abba Log Transportes",
    label: "Médio porte · Sider e Baú",
    width: 1344,
    height: 756,
  },
  {
    src: "/frota/utilitario-fiorino.webp",
    alt: "Utilitário Fiorino caracterizado da Abba Log Transportes",
    label: "Pequeno porte · Utilitário ágil",
    width: 1152,
    height: 864,
  },
  {
    src: "/frota/carreta-empilhadeira.webp",
    alt: "Operação com carreta e empilhadeira própria da Abba Log",
    label: "Movimentação · Empilhadeira",
    width: 1344,
    height: 756,
  },
  {
    src: "/frota/frota-vw-constellation.webp",
    alt: "Frota de caminhões Volkswagen Constellation da Abba Log",
    label: "Frota rodoviária · Campinas/SP",
    width: 1344,
    height: 756,
  },
] as const;
