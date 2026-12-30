# Distribuição sem gasto — auditoria e checklist do dono (30/12/2026)

Veredito: produto/plataforma prontos; gargalo é distribuição. Site em produção no
subdomínio Vercel, ainda sem resultado em `site:aplicativo-abbalog.vercel.app`,
domínio próprio estacionado, medição preparada mas sem IDs, Ads pausado sem
conversão. Nada gasta antes dos gates da seção 6 (domínio e saldo são decisões do dono).

## Estado auditado

- Produção: home/sitemap (28 URLs)/robots corretos; `/app` e `/rastreio/` fora
  do índice; canonical/OG/schema LocalBusiness+Service+FAQ+Breadcrumb.
- Schema agora com CEP 13069-129, geo da base TIC, `hasMap` e `contactPoint`.
- GA4/GTM por env (`NEXT_PUBLIC_GTM_ID` preferido; GA4 direto só sem GTM, sem
  duplicar), Consent Mode v2, eventos `quote_start/step/submit`,
  `whatsapp_click`, `call_click`, gclid/UTM sem PII, `?debug_analytics=1`.
- Verificação Search Console/Bing por env
  (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_BING_SITE_VERIFICATION`);
  sem token, nenhuma meta é emitida.
- Domínio `abbalogtransportes.com.br`: página estacionada Hostinger (não é o
  site). Titularidade não confirmada — não apontar DNS nem anunciar nele antes.
- NAP público divergente: diretórios misturam dois CNPJs/razões e telefones
  antigos sem o 9; perfil duplicado de mudanças fragmenta avaliações.

## 1. Domínio (dono: Caio/Marcelo)

- [ ] Confirmar no Registro.br/Hostinger de quem é `abbalogtransportes.com.br`.
- [ ] Se for da empresa: na Vercel, adicionar domínio + `www`; copiar os
      registros DNS exatos que a Vercel mostrar (A/CNAME) para a Hostinger.
- [ ] Se não for: registrar domínio no CNPJ da empresa (aprovação Marcelo) e
      repetir o passo acima. Não comprar domínio de terceiro sem conferir.
- [ ] Vercel env: `NEXT_PUBLIC_SITE_URL=https://<dominio>` e redeploy.
- [ ] Conferir: HTTPS válido, canonical/sitemap/robots no domínio novo,
      subdomínio Vercel redirecionando 301, cotação/WhatsApp funcionando.
- [ ] Atualizar link do site no GBP e na bio do Instagram (com UTM).

## 2. GBP + NAP único (dono, sem gasto)

NAP canônico (usar idêntico em site, GBP, Instagram e diretórios):
Abba Log Transportes · R. Armando de Campos, 420 – Terminal Intermodal de
Cargas (TIC), Campinas/SP, 13069-129 · (19) 99168-9800 · 24h.

- [ ] Confirmar qual CNPJ/razão é o oficial do site e corrigir diretórios.
- [ ] Pedir fusão dos perfis duplicados ao Google (manter o do TIC, 24h);
      não apagar o outro antes da fusão para não perder avaliações.
- [ ] Categoria principal transporte de cargas; secundárias mudanças e
      armazenagem; serviços, áreas atendidas, fotos reais da frota/empilhadeira.
- [ ] Responder 100% das avaliações (inclusive a de 1 estrela) e pedir
      avaliação real pós-entrega com link curto/QR no canhoto. Sem comprar
      avaliação, sem depoimento inventado.
- [ ] Post semanal no GBP: rota atendida, frota real, bastidor do TIC.

## 3. GA4/GTM (dono cria, código já pronto)

- [ ] Criar GA4 + contêiner GTM web na conta Google da empresa (não pessoal).
- [ ] GTM: tag GA4 com Measurement ID real; triggers Custom Event para
      `quote_submit`, `whatsapp_click`, `call_click`, `quote_start`.
- [ ] Vercel env: `NEXT_PUBLIC_GTM_ID=GTM-XXXXXXX` (real) e redeploy.
- [ ] Validar `?debug_analytics=1` + GTM Preview + GA4 DebugView aceitando e
      recusando cookies (recusado = nenhuma tag).
- [ ] `quote_submit` como key event; WhatsApp/ligação secundários.

## 4. Search Console + Bing (dono, sem gasto)

- [ ] Search Console: propriedade de domínio (TXT no DNS) após o domínio
      próprio; antes disso, prefixo de URL do subdomínio com meta por env
      `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`.
- [ ] Enviar `sitemap.xml`, pedir indexação de home, `/frete-campinas`,
      `/transporte-de-cargas-campinas` e rotas; acompanhar cobertura semanal.
- [ ] Bing Webmaster: importar do Search Console ou meta
      `NEXT_PUBLIC_BING_SITE_VERIFICATION`; enviar o mesmo sitemap.

## 5. Google Ads — estrutura preparada, conta pausada (sem gasto)

Conta existente pausada, sem saldo, anúncio reprovado, sem conversão.
Não criar conta duplicada; não reenviar anúncio igual sem ler o motivo.

- [ ] Ler motivo da reprovação na conta e corrigir texto/destino.
- [ ] Importar conversão `quote_submit` do GA4 (uma fonte só).
- [ ] Campanhas Search pausadas (exata/frase, Campinas+RMC): Transportadora
      Campinas, Frete Campinas B2B, Mudanças, Armazenagem/Crossdocking, Marca.
- [ ] Negativas: emprego, vaga, curso, grátis, motoboy, rastreio, tabela,
      concorrentes. Assets de ligação/local só com fato operacional confirmado.
- [ ] PMax só após 30+ conversões medidas/mês.

## 6. Gates antes de colocar saldo

Domínio próprio HTTPS no ar · GBP unificado com NAP igual ao site · GA4
recebendo `quote_submit` testado · Search Console com sitemap aceito ·
anúncio aprovado · orçamento e horário de resposta do WhatsApp aprovados por
Caio/Marcelo. Só então o pai coloca saldo, começando pequeno e medindo custo
por cotação qualificada e fechamento no CRM.
