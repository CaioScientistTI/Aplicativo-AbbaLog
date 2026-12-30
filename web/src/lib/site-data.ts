export type ServiceSlug =
  | "transporte-de-cargas"
  | "armazenagem"
  | "mudancas";

export interface FaqItem {
  question: string;
  answer: string;
}

export interface ServiceDefinition {
  slug: ServiceSlug;
  code: string;
  name: string;
  shortLabel: string;
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  headline: string;
  lead: string;
  highlights: { title: string; description: string }[];
  faqs: FaqItem[];
  schemaType: "Service" | "MovingCompany";
}

export interface CityAreaDefinition {
  slug: string;
  name: string;
  state: string;
  role: string;
  headline: string;
  description: string;
  corridorNote: string;
}

export const SITE_CONFIG = {
  brandName: "Abba Log Transportes",
  legalName: "Abba Log Transportes Mudanças Ltda.",
  cnpj: "09.073.173/0001-04",
  streetAddress: "R. Armando de Campos, 420",
  neighborhood: "Terminal Intermodal de Cargas (TIC)",
  city: "Campinas",
  state: "SP",
  postalCode: "13069-129",
  country: "BR",
  // Coordenadas públicas da base no TIC (conferir no Perfil da Empresa antes de mudar).
  geo: { latitude: -22.844535, longitude: -47.15528 },
  hours: "24 horas por dia",
  coverage: "Todo o Brasil",
  emails: ["abbalogistica@gmail.com", "abbalogcomercial1@gmail.com"] as const,
  officePhone: "(19) 3305-2081",
  logisticsPhone: "(19) 99469-0053",
  salesPhone: "(19) 99481-3226",
  /**
   * URL base via variável de ambiente ou domínio automático da Vercel — nunca inventar domínio.
   */
  getSiteUrl(): string {
    const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    if (raw) return raw.replace(/\/+$/, "");
    const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
    if (vercelProd) return `https://${vercelProd.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
    const vercelUrl = process.env.VERCEL_URL?.trim();
    if (vercelUrl) return `https://${vercelUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
    return "http://localhost:3000";
  },
  getApiBaseUrl(): string {
    const raw = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
    if (raw) return raw.replace(/\/+$/, "");
    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      if (host !== "localhost" && host !== "127.0.0.1") {
        return "/api/v1";
      }
    }
    if (process.env.VERCEL) return "/api/v1";
    return "http://localhost:8000/api/v1";
  },
  /**
   * WhatsApp comercial configurável por variável de ambiente (override prioritário),
   * com fallback para os canais comerciais oficiais confirmados da Abba Log Transportes.
   */
  getWhatsappPrimaryDigits(): string {
    return normalizeBrazilWhatsappDigits(process.env.NEXT_PUBLIC_WHATSAPP_PRIMARY || "5519991689800");
  },
  getWhatsappSecondaryDigits(): string {
    return normalizeBrazilWhatsappDigits(process.env.NEXT_PUBLIC_WHATSAPP_SECONDARY || "5519994784183");
  },
};

export function normalizeBrazilWhatsappDigits(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 11) return `55${digits}`;
  if (digits.length === 10) return `55${digits.slice(0, 2)}9${digits.slice(2)}`;
  return digits;
}

export function formatBrazilPhone(digits: string): string {
  const clean = digits.replace(/\D/g, "");
  const local = clean.startsWith("55") && clean.length >= 12 ? clean.slice(2) : clean;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return digits;
}

export const HOME_FAQS: FaqItem[] = [
  {
    question: "Quais informações agilizam o orçamento de frete ou mudança?",
    answer:
      "Informe cidade ou CEP de origem e destino, tipo de carga, peso ou volume aproximados e a data desejada. Nossa cotação guiada organiza essas informações antes de abrir o WhatsApp comercial.",
  },
  {
    question: "A Abba Log atende apenas Campinas ou outras regiões?",
    answer:
      "Nossa base operacional fica no Terminal Intermodal de Cargas (TIC) em Campinas/SP e atendemos operações rodoviárias em todo o Brasil, com frota de pequeno, médio e grande porte.",
  },
  {
    question: "Qual o horário de atendimento comercial e operacional?",
    answer:
      "Atendemos 24 horas por dia. Assim que você finaliza a cotação guiada, o pedido fica registrado no nosso sistema e segue estruturado para o WhatsApp comercial.",
  },
  {
    question: "Quais tipos de carroceria e veículos estão disponíveis?",
    answer:
      "Operamos frotas de pequeno, médio e grande porte com carroceria aberta, sider, baú e plataforma, além de apoio de empilhadeira na movimentação de cargas.",
  },
];

export const SERVICES: Record<ServiceSlug, ServiceDefinition> = {
  "transporte-de-cargas": {
    slug: "transporte-de-cargas",
    code: "01",
    name: "Transporte de Cargas",
    shortLabel: "Transporte de Cargas",
    seoTitle: "Transporte de Cargas em Campinas para Todo o Brasil | Abba Log",
    seoDescription:
      "Frete rodoviário a partir do TIC Campinas/SP para todo o Brasil. Frota de pequeno, médio e grande porte em carroceria, sider, baú e plataforma. Atendimento 24h.",
    eyebrow: "Frete Rodoviário · TIC Campinas/SP → Todo o Brasil",
    headline:
      "Transporte rodoviário de cargas com frota de pequeno, médio e grande porte.",
    lead: "Operação direta a partir do Terminal Intermodal de Cargas (TIC) em Campinas/SP, com veículos em carroceria, sider, baú e plataforma. Atendimento 24 horas para rotas em todo o Brasil.",
    highlights: [
      {
        title: "Pequeno porte ágil",
        description:
          "Utilitários caracterizados para coletas urbanas, entregas urgentes e volumes compactos.",
      },
      {
        title: "Médio porte (Baú e Sider)",
        description:
          "Caminhões baú e sider ideais para carga paletizada, indústria e distribuição regional.",
      },
      {
        title: "Grande porte e plataforma",
        description:
          "Carretas sider, carroceria e plataforma para grandes volumes e longas distâncias nacionais.",
      },
    ],
    faqs: [
      {
        question: "A Abba Log realiza frete dedicado e carga fechada?",
        answer:
          "Sim. Dimensionamos o veículo de pequeno, médio ou grande porte conforme o peso, cubagem e urgência informados na cotação guiada.",
      },
      {
        question: "Vocês atendem coletas fora de Campinas?",
        answer:
          "Sim. Operamos com base no TIC Campinas/SP e atendemos rotas de coleta e entrega em todo o Brasil sob consulta de disponibilidade.",
      },
    ],
    schemaType: "Service",
  },
  armazenagem: {
    slug: "armazenagem",
    code: "02",
    name: "Armazenagem e Crossdocking",
    shortLabel: "Armazenagem",
    seoTitle: "Armazenagem e Crossdocking no TIC Campinas/SP | Abba Log",
    seoDescription:
      "Recebimento, movimentação com empilhadeira, armazenagem e crossdocking no Terminal Intermodal de Cargas (TIC) em Campinas/SP. Solicite cotação guiada.",
    eyebrow: "Armazenagem e Crossdocking · TIC Campinas/SP",
    headline:
      "Armazenagem, movimentação com empilhadeira e crossdocking no TIC Campinas.",
    lead: "Localização estratégica na R. Armando de Campos, 420 — Terminal Intermodal de Cargas (TIC), Campinas/SP, integrando recebimento, movimentação e expedição rodoviária 24h.",
    highlights: [
      {
        title: "Apoio com empilhadeira própria",
        description:
          "Carga e descarga agilizadas para paletes e volumes industriais com segurança operacional.",
      },
      {
        title: "Hub no TIC Campinas",
        description:
          "Acesso direto às principais rodovias paulistas para consolidar e redistribuir mercadorias.",
      },
      {
        title: "Integração com transporte",
        description:
          "Combine armazenagem temporária ou crossdocking com nossa frota de entrega nacional.",
      },
    ],
    faqs: [
      {
        question: "Como funciona a cotação de armazenagem ou crossdocking?",
        answer:
          "Informe tipo de mercadoria, quantidade estimada de paletes ou volume (m³) e período previsto. Nossa equipe comercial avalia a estrutura necessária.",
      },
      {
        question: "Há empilhadeira disponível para descarga e transbordo?",
        answer:
          "Sim. Contamos com apoio de empilhadeira na operação para movimentação segura de cargas paletizadas.",
      },
    ],
    schemaType: "Service",
  },
  mudancas: {
    slug: "mudancas",
    code: "03",
    name: "Mudanças Residenciais e Comerciais",
    shortLabel: "Mudanças",
    seoTitle: "Empresa de Mudanças em Campinas e Todo o Brasil | Abba Log",
    seoDescription:
      "Mudanças residenciais e comerciais com caminhão baú a partir de Campinas/SP para todo o Brasil. Atendimento 24 horas e cotação guiada rápida.",
    eyebrow: "Mudanças Residenciais e Comerciais · Campinas → Brasil",
    headline:
      "Mudanças residenciais e comerciais planejadas com caminhão baú dedicado.",
    lead: "Cuidado estruturado do planejamento ao descarregamento, com veículos baú de diferentes portes para mudanças locais em Campinas ou interestaduais em todo o Brasil.",
    highlights: [
      {
        title: "Caminhões baú fechados",
        description:
          "Proteção contra chuva, poeira e sol durante todo o trajeto residencial ou corporativo.",
      },
      {
        title: "Escala sob medida",
        description:
          "Desde utilitário para pequenos volumes até caminhões médios e grandes para escritórios e casas completas.",
      },
      {
        title: "Orçamento sem surpresas",
        description:
          "A cotação guiada coleta origem, destino, volume estimado e data antes de abrir o atendimento.",
      },
    ],
    faqs: [
      {
        question: "Vocês fazem mudanças comerciais e de escritórios?",
        answer:
          "Sim. Atendemos mudanças residenciais e corporativas em Campinas e para outros estados, com agendamento alinhado à rotina do cliente.",
      },
      {
        question: "O que preciso informar para cotar uma mudança?",
        answer:
          "Origem, destino, estimativa de cômodos ou itens principais e a data desejada. Isso permite dimensionar corretamente o caminhão baú e a equipe.",
      },
    ],
    schemaType: "MovingCompany",
  },
};

export const SERVICE_LIST = Object.values(SERVICES);

/**
 * Polos logísticos reais atendidos (abrangência confirmada: Todo o Brasil a partir do TIC Campinas).
 */
export const CITY_AREAS: CityAreaDefinition[] = [
  {
    slug: "campinas",
    name: "Campinas",
    state: "SP",
    role: "Base operacional · TIC",
    headline: "Transportadora em Campinas/SP com base no Terminal Intermodal de Cargas",
    description:
      "Sede na R. Armando de Campos, 420 (TIC Campinas), atendimento 24 horas e frota de pequeno, médio e grande porte para coleta imediata e expedição nacional.",
    corridorNote: "Base operacional própria no TIC Campinas com acesso direto à Anhanguera, Bandeirantes e Dom Pedro I.",
  },
  {
    slug: "sao-paulo",
    name: "São Paulo",
    state: "SP",
    role: "Corredor Campinas ↔ Capital",
    headline: "Transporte de cargas entre Campinas e São Paulo (Capital e RMSP)",
    description:
      "Operação rodoviária dedicada ligando o polo industrial de Campinas à Grande São Paulo com utilitários, caminhões baú, sider e carretas.",
    corridorNote: "Conexão diária pelo sistema Anhanguera-Bandeirantes com veículos dimensionados para acesso urbano ou rodoviário.",
  },
  {
    slug: "jundiai",
    name: "Jundiaí",
    state: "SP",
    role: "Corredor Anhanguera-Bandeirantes",
    headline: "Transportadora e frete em Jundiaí e região com saída do TIC Campinas",
    description:
      "Atendimento ágil para indústrias, centros de distribuição e mudanças em Jundiaí, Louveira, Vinhedo e Valinhos.",
    corridorNote: "Proximidade imediata ao TIC Campinas facilitando coletas programadas e entregas dedicadas 24h.",
  },
  {
    slug: "sorocaba",
    name: "Sorocaba",
    state: "SP",
    role: "Polo Industrial Paulista",
    headline: "Frete e transporte rodoviário em Sorocaba e interior de SP",
    description:
      "Transporte de cargas industriais, paletizadas e mudanças entre Sorocaba, Campinas e demais estados do Brasil.",
    corridorNote: "Rotas planejadas com carroceria aberta, sider, baú e plataforma conforme o perfil da carga.",
  },
  {
    slug: "santos",
    name: "Santos",
    state: "SP",
    role: "Conexão Interior ↔ Litoral",
    headline: "Transporte de cargas entre Campinas e Baixada Santista",
    description:
      "Conexão rodoviária entre o Terminal Intermodal de Cargas em Campinas e a região de Santos sob escopo e documentação confirmados.",
    corridorNote: "Frota de médio e grande porte para operações comerciais e industriais entre o interior e o litoral.",
  },
  {
    slug: "ribeirao-preto",
    name: "Ribeirão Preto",
    state: "SP",
    role: "Interior de São Paulo",
    headline: "Transportadora atendendo Ribeirão Preto e interior paulista",
    description:
      "Frete rodoviário dedicado e mudanças conectando Campinas a Ribeirão Preto e toda a malha do interior paulista.",
    corridorNote: "Atendimento 24h com cotação guiada estruturada para carga paletizada, máquinas e volumes comerciais.",
  },
  {
    slug: "rio-de-janeiro",
    name: "Rio de Janeiro",
    state: "RJ",
    role: "Rota Interestadual Sudeste",
    headline: "Transporte de cargas e mudanças Campinas ↔ Rio de Janeiro",
    description:
      "Frete interestadual com frota própria de pequeno, médio e grande porte atendendo empresas e mudanças entre SP e RJ.",
    corridorNote: "Planejamento de rota interestadual com acompanhamento operacional completo.",
  },
  {
    slug: "belo-horizonte",
    name: "Belo Horizonte",
    state: "MG",
    role: "Rota Interestadual MG",
    headline: "Transporte rodoviário Campinas ↔ Belo Horizonte e Minas Gerais",
    description:
      "Soluções em transporte rodoviário de cargas e mudanças ligando Campinas/SP à Grande Belo Horizonte e interior de MG.",
    corridorNote: "Veículos baú, sider, carroceria e plataforma selecionados conforme peso e volume da operação.",
  },
  {
    slug: "curitiba",
    name: "Curitiba",
    state: "PR",
    role: "Rota Interestadual Sul",
    headline: "Transporte de cargas Campinas ↔ Curitiba e Região Sul",
    description:
      "Operação rodoviária nacional conectando o hub de Campinas/SP a Curitiba e principais polos do Sul do Brasil.",
    corridorNote: "Cotação guiada rápida com envio organizado de rota, carga e data direto ao comercial.",
  },
];

export function getCityArea(slug: string): CityAreaDefinition | undefined {
  return CITY_AREAS.find((c) => c.slug === slug);
}
