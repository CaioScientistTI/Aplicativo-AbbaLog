# SEO, GA4/GTM e Google Ads — pronto, pausado, sem gasto

## Páginas publicadas
- `/frete-campinas` e hub `/transporte-de-cargas-campinas`
- Rotas: Campinas → São Paulo, Rio de Janeiro, Belo Horizonte, Curitiba, Salvador, Recife (`/rotas/...`)
- Guias sem preço inventado: custo do frete Campinas→SP, preço de mudança, crossdocking TIC, fracionada x lotação (`/guias/...`)
- Todas com canonical/OG, schema LocalBusiness/Service/FAQ/Breadcrumb, cotação guiada e sitemap.

## Conversão
- Barra fixa mobile: Ligar agora (`call_click`), WhatsApp (`whatsapp_click`), Cotação.
- Eventos existentes: `quote_start`, `quote_step`, `quote_submit`, `whatsapp_click`, `call_click`, com gclid/UTM sem PII.

## GA4/GTM (ativar com IDs reais da empresa, nunca inventar)
1. Criar/usar GA4 + contêiner GTM web na conta da Abba Log.
2. GTM: tag GA4 com Measurement ID real; triggers Custom Event para os 5 eventos acima.
3. Vercel env: `NEXT_PUBLIC_GTM_ID=GTM-XXXXXXX` (preferido) ou `NEXT_PUBLIC_GA4_ID=G-XXXXXXXXXX`.
4. Validar `?debug_analytics=1`, GTM Preview e GA4 DebugView aceitando/recusando cookies.
5. `quote_submit` = key event primário; WhatsApp/ligação = secundários.

## Google Ads (estrutura pausada — saldo só após aprovação Caio/Marcelo)
Conta existente está pausada, sem saldo, anúncio reprovado e sem conversão: corrigir motivo da reprovação, não criar conta duplicada, não gastar antes de medir.
Campanhas Search (exata/frase, geo Campinas+RMC, landing específica):
1. Transportadora Campinas → `/transporte-de-cargas-campinas`
2. Transporte de cargas/Frete Campinas (B2B/lotação) → `/frete-campinas`
3. Mudanças Campinas → `/servicos/mudancas`
4. Armazenagem/Crossdocking B2B → `/servicos/armazenagem`
5. Marca → `/`
Negativas: emprego, vaga, curso, grátis, motoboy, rastreio, tabela, nomes de concorrentes.
Conversão primária importada: `quote_submit`. PMax só após 30+ conversões medidas/mês.

## Fora do código (decisão/acesso do dono)
Domínio próprio + Search Console, NAP/GBP unificados, avaliações reais, IDs GA4/GTM, saldo Ads.
