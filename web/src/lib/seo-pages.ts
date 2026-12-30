import type { FaqItem, ServiceSlug } from "./site-data";

export interface SeoPageDefinition {
  slug: string;
  path: string;
  title: string;
  description: string;
  eyebrow: string;
  headline: string;
  lead: string;
  service: ServiceSlug;
  destination?: string;
  highlights: { title: string; description: string }[];
  sections: { title: string; body: string }[];
  faqs: FaqItem[];
}

const quoteFaq: FaqItem = {
  question: "Quais dados preciso para receber a cotação?",
  answer:
    "Origem, destino, tipo de carga, peso ou volume aproximados e data desejada. A cotação guiada organiza esses dados antes do atendimento comercial, sem preço automático inventado.",
};

export const FRETE_CAMPINAS: SeoPageDefinition = {
  slug: "frete-campinas",
  path: "/frete-campinas",
  title: "Frete em Campinas/SP para Empresas e Mudanças | Abba Log",
  description:
    "Frete rodoviário a partir do TIC Campinas/SP: carga dedicada, mudanças e distribuição regional ou nacional. Cotação guiada, frota própria e atendimento 24h.",
  eyebrow: "Frete Campinas/SP · TIC · Atendimento 24h",
  headline: "Frete em Campinas com veículo dimensionado para a sua carga.",
  lead: "Base no Terminal Intermodal de Cargas (TIC), frota de pequeno, médio e grande porte e cotação estruturada para empresas, indústrias e mudanças — sem tabela genérica e sem preço inventado.",
  service: "transporte-de-cargas",
  highlights: [
    { title: "Carga dedicada", description: "Veículo dimensionado por peso, cubagem, tipo de carroceria e janela de coleta." },
    { title: "Regional e nacional", description: "Campinas e RMC, capital paulista e rotas interestaduais a partir do TIC." },
    { title: "Cotação organizada", description: "Origem, destino, carga e data chegam estruturados ao comercial pelo WhatsApp." },
  ],
  sections: [
    { title: "Como o preço do frete é formado", body: "Distância, peso, cubagem, tipo de veículo e carroceria, janela de coleta/entrega, necessidade de ajudante ou empilhadeira, pedágios e retorno vazio influenciam o valor. Por isso a Abba Log cota sobre a operação real, não sobre uma tabela única." },
    { title: "Qual veículo entra na operação", body: "Utilitários para volumes compactos e coletas urbanas; caminhões baú e sider para carga paletizada e distribuição; carretas sider, carroceria e plataforma para grandes volumes e longa distância." },
  ],
  faqs: [
    quoteFaq,
    { question: "Vocês fazem frete fracionado ou só carga fechada?", answer: "O dimensionamento é feito caso a caso na cotação: informando peso, volume e rota, o comercial indica a configuração adequada e a disponibilidade." },
    { question: "Atendem coleta fora de Campinas?", answer: "Sim, sob consulta de disponibilidade. A base é o TIC Campinas/SP e a operação atende rotas em todo o Brasil." },
  ],
};

export const HUB_CAMPINAS: SeoPageDefinition = {
  slug: "transporte-de-cargas-campinas",
  path: "/transporte-de-cargas-campinas",
  title: "Transporte de Cargas em Campinas/SP | Abba Log Transportes",
  description:
    "Transportadora em Campinas/SP com base no TIC: transporte de cargas, armazenagem, crossdocking e mudanças para todo o Brasil. Frota real, atendimento 24h.",
  eyebrow: "Transportadora em Campinas/SP · Hub TIC",
  headline: "Transporte de cargas em Campinas, do TIC para todo o Brasil.",
  lead: "Operação rodoviária, armazenagem e crossdocking no mesmo hub, com frota de pequeno, médio e grande porte e empilhadeira para movimentação.",
  service: "transporte-de-cargas",
  highlights: [
    { title: "Hub no TIC", description: "R. Armando de Campos, 420 — Terminal Intermodal de Cargas, Campinas/SP." },
    { title: "Três frentes, um contato", description: "Transporte de cargas, armazenagem/crossdocking e mudanças residenciais e comerciais." },
    { title: "Atendimento 24 horas", description: "Cotação guiada registrada no sistema e encaminhada ao WhatsApp comercial." },
  ],
  sections: [
    { title: "Por que sair do TIC Campinas", body: "O Terminal Intermodal de Cargas concentra transportadoras e acesso rápido às rodovias Anhanguera, Bandeirantes e Dom Pedro I, reduzindo deslocamento vazio para coletas na RMC e expedição para capital, interior e outros estados." },
    { title: "Rotas mais procuradas", body: "Campinas para São Paulo, Rio de Janeiro, Belo Horizonte, Curitiba, Salvador e Recife têm páginas próprias com veículo indicado, fatores de preço e cotação pré-preenchida." },
  ],
  faqs: [quoteFaq, { question: "A Abba Log atende só Campinas?", answer: "Não. A base é Campinas/SP e o atendimento rodoviário cobre todo o Brasil, conforme rota e disponibilidade confirmadas na cotação." }],
};

interface RouteSeed { slug: string; destino: string; uf: string; nota: string }
const ROUTE_SEEDS: RouteSeed[] = [
  { slug: "campinas-sao-paulo", destino: "São Paulo", uf: "SP", nota: "Corredor Anhanguera–Bandeirantes, com veículo escolhido também pela restrição de acesso no destino (capital e RMSP)." },
  { slug: "campinas-rio-de-janeiro", destino: "Rio de Janeiro", uf: "RJ", nota: "Rota interestadual Sudeste planejada com janela de coleta e entrega alinhadas antes da saída do TIC." },
  { slug: "campinas-belo-horizonte", destino: "Belo Horizonte", uf: "MG", nota: "Ligação Campinas–Grande BH para carga paletizada, industrial e mudanças, com baú, sider ou plataforma." },
  { slug: "campinas-curitiba", destino: "Curitiba", uf: "PR", nota: "Porta de entrada para o Sul: Curitiba e polos do Paraná a partir do hub de Campinas." },
  { slug: "campinas-salvador", destino: "Salvador", uf: "BA", nota: "Longa distância Nordeste com planejamento de rota, paradas e janela de entrega confirmados na cotação." },
  { slug: "campinas-recife", destino: "Recife", uf: "PE", nota: "Longa distância Nordeste com veículo de grande porte dimensionado por peso e cubagem." },
];

export const ROUTE_PAGES: SeoPageDefinition[] = ROUTE_SEEDS.map((r) => ({
  slug: r.slug,
  path: `/rotas/${r.slug}`,
  title: `Frete Campinas para ${r.destino}/${r.uf} | Abba Log`,
  description: `Transporte de cargas e mudanças de Campinas/SP para ${r.destino}/${r.uf}. Frota de pequeno, médio e grande porte, base no TIC e cotação guiada 24h.`,
  eyebrow: `Rota Campinas/SP → ${r.destino}/${r.uf}`,
  headline: `Frete de Campinas para ${r.destino} com cotação sobre a operação real.`,
  lead: r.nota,
  service: "transporte-de-cargas",
  destination: `${r.destino} / ${r.uf}`,
  highlights: [
    { title: "Veículo sob medida", description: "Utilitário, baú, sider, carroceria ou plataforma conforme peso, cubagem e acesso no destino." },
    { title: "Prazo confirmado na cotação", description: "Janela de coleta e entrega combinadas antes da saída — sem promessa automática genérica." },
    { title: "Ida e retorno avaliados", description: "O comercial avalia aproveitamento de retorno na rota ao montar o valor final." },
  ],
  sections: [
    { title: `O que influencia o frete Campinas → ${r.destino}`, body: "Distância e pedágios do trajeto, peso e cubagem, tipo de carroceria, janela de coleta/entrega, ajudante ou empilhadeira e possibilidade de carga de retorno. Informe esses dados na cotação guiada para receber valor fechado da operação." },
  ],
  faqs: [
    quoteFaq,
    { question: `Vocês fazem o trajeto ${r.destino} → Campinas também?`, answer: "Sim, o sentido inverso também é cotado conforme disponibilidade de veículo e aproveitamento de rota." },
  ],
}));

export const GUIDE_PAGES: SeoPageDefinition[] = [
  {
    slug: "quanto-custa-frete-campinas-sao-paulo",
    path: "/guias/quanto-custa-frete-campinas-sao-paulo",
    title: "Quanto Custa o Frete Campinas → São Paulo? Fatores do Preço",
    description: "Entenda o que forma o preço do frete entre Campinas e São Paulo: distância, peso, cubagem, veículo, janela e pedágios. Cote com dados reais.",
    eyebrow: "Guia de preço · Sem tabela inventada",
    headline: "Quanto custa o frete de Campinas para São Paulo?",
    lead: "Não existe um preço único honesto: o valor nasce da operação. Este guia mostra os fatores que o comercial usa para fechar sua cotação.",
    service: "transporte-de-cargas",
    highlights: [
      { title: "Distância e pedágios", description: "Trajeto, praças de pedágio e deslocamento até a coleta entram na conta." },
      { title: "Peso e cubagem", description: "O maior entre peso real e volume ocupado define a faixa do veículo." },
      { title: "Janela e acesso", description: "Horário marcado, restrição de caminhão e espera na descarga alteram o custo." },
    ],
    sections: [
      { title: "Como pedir um preço fechado", body: "Informe origem e destino com CEP, tipo de carga, peso ou medidas, data e janela desejadas. Com isso o comercial dimensiona o veículo e devolve valor da operação, em vez de estimativa genérica que muda depois." },
      { title: "Carga fracionada ou dedicada?", body: "Volumes pequenos podem compartilhar espaço quando há consolidação disponível; carga dedicada reserva o veículo inteiro e costuma valer para urgência, fragilidade ou janela rígida." },
    ],
    faqs: [quoteFaq],
  },
  {
    slug: "mudanca-campinas-preco",
    path: "/guias/mudanca-campinas-preco",
    title: "Mudança em Campinas: O Que Define o Preço | Abba Log",
    description: "Preço de mudança em Campinas depende de volume, distância, acesso, equipe e embalagem. Veja como cotar sem surpresa com a Abba Log.",
    eyebrow: "Guia de preço · Mudanças",
    headline: "Mudança em Campinas: o que define o preço.",
    lead: "Cômodos, itens grandes, escadas ou elevador, distância e necessidade de equipe mudam o valor. Cotação boa começa com inventário honesto.",
    service: "mudancas",
    highlights: [
      { title: "Volume real", description: "Lista de móveis e caixas dimensiona o caminhão baú sem sobra nem falta." },
      { title: "Acesso nos dois endereços", description: "Escada, elevador, portaria e distância até o caminhão afetam tempo de equipe." },
      { title: "Data e janela", description: "Fins de semana e janelas rígidas de condomínio entram no planejamento." },
    ],
    sections: [
      { title: "Checklist para cotar", body: "Origem, destino, cômodos ou itens principais, andar e elevador, data desejada e se precisa de desmontagem/montagem ou embalagem. Com isso o valor sai fechado e comparável." },
    ],
    faqs: [quoteFaq],
  },
  {
    slug: "crossdocking-tic-campinas",
    path: "/guias/crossdocking-tic-campinas",
    title: "Crossdocking no TIC Campinas: Como Funciona | Abba Log",
    description: "Crossdocking e armazenagem no Terminal Intermodal de Cargas de Campinas: recebimento, movimentação com empilhadeira e expedição rodoviária.",
    eyebrow: "Guia operacional · TIC Campinas",
    headline: "Crossdocking no TIC Campinas, sem estoque parado.",
    lead: "Receber, movimentar e expedir no mesmo hub reduz etapa e deslocamento entre armazém e transportadora.",
    service: "armazenagem",
    highlights: [
      { title: "Recebimento e conferência", description: "Volumes e paletes recebidos com registro para expedição programada." },
      { title: "Empilhadeira na operação", description: "Movimentação de paletes e volumes industriais com equipamento próprio." },
      { title: "Expedição integrada", description: "Saída pela frota Abba Log para RMC, capital e rotas nacionais." },
    ],
    sections: [
      { title: "Quando crossdocking vale a pena", body: "Quando a mercadoria já tem destino e o gargalo é consolidar, separar por rota e expedir rápido — sem pagar armazenagem longa. Se o giro é lento, armazenagem temporária pode sair mais barata; a cotação compara os dois cenários." },
    ],
    faqs: [quoteFaq],
  },
  {
    slug: "carga-fracionada-ou-lotacao",
    path: "/guias/carga-fracionada-ou-lotacao",
    title: "Carga Fracionada ou Lotação: Qual Escolher? | Abba Log",
    description: "Diferença entre carga fracionada e lotação (carga fechada), quando cada uma compensa e como cotar em Campinas com a Abba Log.",
    eyebrow: "Guia logístico",
    headline: "Carga fracionada ou lotação: qual compensa para você?",
    lead: "Fracionada divide o caminhão; lotação reserva o veículo inteiro. A escolha certa depende de volume, prazo e risco.",
    service: "transporte-de-cargas",
    highlights: [
      { title: "Fracionada", description: "Boa para volumes menores sem urgência rígida, pagando pelo espaço usado." },
      { title: "Lotação dedicada", description: "Coleta e entrega diretas, menos manuseio e janela sob seu controle." },
      { title: "Ponto de virada", description: "Quando o volume ocupa boa parte do veículo, a lotação costuma empatar ou ganhar." },
    ],
    sections: [
      { title: "Como decidir com números", body: "Informe peso, medidas e rota: o comercial dimensiona o veículo e apresenta a configuração adequada, com prazo e valor fechados para comparar." },
    ],
    faqs: [quoteFaq],
  },
];

export const ALL_SEO_PAGES: SeoPageDefinition[] = [
  FRETE_CAMPINAS,
  HUB_CAMPINAS,
  ...ROUTE_PAGES,
  ...GUIDE_PAGES,
];
