# Plataforma Abba Log — Red Hat / MIT-Snowflake / RAG Confluent (adaptado)

Síntese dos 3 PDFs aplicada sem reescrever o que já roda em produção.
Regra-mãe: dado confiável e humano supervisor antes de IA; sem gasto,
sem dado inventado, sem PII desnecessária.

## Catálogo de serviços e dados

| Serviço | Dono | Entrada → saída | Contrato |
|---|---|---|---|
| Site Editorial Estrada Viva (`web/src/app`, `/`) | Caio Farias (owner no catálogo) | visita → cotação guiada/WhatsApp | SEO 28 URLs no sitemap; barra Ligar/WhatsApp/Cotação; GA4/GTM só por env, sem ID inventado; Ads pausado, sem gasto |
| App Cabine (`/app`) | Operação | matrícula/PIN → jornada, GPS consentido, despesa/pedágio, foto | fila offline idempotente; uma ação principal por estado; cadastro público nunca cria Gestor |
| Gestor Torre de Controle (`/app/gestor`) | Gestor aprovado | leads/viagens/alertas/BI → decisão humana | telefone mascarado no servidor; revelar = POST auditado; KPI com fonte/período/frescor |
| API Django (`api/`, `/api/v1`) | Plataforma | REST versionada → Postgres (Neon) | `api/API_CONTRACT.md`; RBAC Gestor/aprovado; health `/api/v1/health/` |
| BI/exportação | Gestor | viagem+despesa → CSV/XLSX/PDF | `data_lineage` em `/reports/costs/` e `/reports/route-intelligence/`; sem telefone/PIN/GPS bruto |

Catálogo legível por máquina: `catalog-info.yaml` (estilo Backstage, sem lock-in).

## Contratos e linhagem de dados

`lead (cotação, UTM/gclid) → qualificação → jornada/viagem (GPS consentido,
tarifa/fator congelados) → despesa/pedágio → custo calculado → BI/exportação`

- Evento/registro novo declara: dono, fonte, período (`started_at`/`created_at`),
  frescor (`generated_at` + último registro), completude e retenção.
- Foto/documento não estruturado: metadado + hash SHA-256 + storage privado +
  entrega autenticada (já implementado); nunca URL pública.
- PII: telefone só mascarado fora do endpoint auditado; PIN com hash; GPS só
  durante jornada consentida; resumo/nota de lead redigidos no servidor.
- Qualidade visível na tela do Gestor (fonte/período/frescor por KPI e no BI),
  não escondida em log.

## Golden paths (templates repetíveis)

1. **Nova página SEO**: reusar `SeoLanding`/`seo-pages.ts`, entrar no sitemap,
   barra de conversão intacta, nenhum cliente/métrica inventados.
2. **Novo endpoint**: view por domínio em `api/core/views/`, permissão explícita
   (`IsGestor`/`IsApprovedEmployee`), auditoria em escrita sensível, teste em
   `api/core/tests/`, linha no `API_CONTRACT.md`.
3. **Nova tela app/gestor**: tokens de `web/src/styles/tokens.css` (azul-marinho/
   ciano/amarelo/preto), alvo ≥44px (`--touch-min`), foco visível, reduced-motion,
   estado vazio com próximo passo guiado e uma ação principal.
4. **Nova métrica/BI**: declarar fonte/período/frescor/linhagem no payload
   (`data_lineage`) e exibir na tela; sem número órfão.

## Segurança shift-down (CI)

`scripts/` + job `security-platform` pronto em `docs/ci-security-job.snippet.yml`
(ativação no `ci.yml` pendente da permissão `workflows` do app GitHub — 403 ao tentar publicar; scripts testados localmente):
- `scripts/secret_scan.py` — varredura de segredos nos arquivos versionados (bloqueia).
- `scripts/generate_sbom.py` — SBOM CycloneDX (requirements + package-lock) como artefato.
- SCA gratuito `pip-audit` + `npm audit --audit-level=high` em modo relatório
  (`continue-on-error`): vulnerabilidade transitiva sem correção não trava
  deploy, mas fica visível no log para triagem humana. Dependabot semanal
  (`.github/dependabot.yml`) propõe atualizações; merge é humano.
- Revisão independente no PR: quem implementa não aprova o próprio trabalho.

## Runbooks

### Deploy
Merge em `main` → CI verde → Vercel publica site+API juntos → verificar
`/`, `/app`, `/app/gestor`, `/api/v1/health/` (`production_ready: true`)
e sitemap (28 URLs). Sem verificar no destino, não anunciar "no ar".

### Rollback
1. Vercel → Deployments → promover o deployment anterior conhecido-bom
   (instant rollback) **ou** `git revert` do merge + novo PR.
2. Migração de banco só com plano de volta; nunca apagar dado de operação
   para "consertar" deploy. Conferir health e login do Gestor após voltar.
3. Registrar causa e decisão na auditoria/PR.

### Observabilidade
- Saúde: `/api/v1/health/` (banco persistente, Gestor existe, warnings).
- Auditoria de negócio: aba Relatórios do Gestor (`AuditLog`), incluindo
  `LEAD_CONTACT_REVEALED` sem telefone no log.
- Falha de mapa/GPS/offline degrada com mensagem humana; registro local
  nunca se perde em silêncio (fila IndexedDB com estado visível).
- [PREENCHER] alerta externo (e-mail/WhatsApp) e dono de plantão.

## RAG governado — somente especificação (sem copiloto solto)

Pré-condições antes de qualquer código de RAG:
1. Fontes aprovadas e versionadas (operação, tarifas, frota, rotas, políticas)
   com dono, vigência, frescor e permissão por papel/cidade/viagem.
2. **Nunca vetorizar** PIN, telefone, CPF, foto, GPS bruto ou PII desnecessária.
3. Recuperação contextual por papel; resposta sempre com citação da fonte;
   sem fonte = recusar/escalar para humano.
4. Pós-processamento valida citação, conformidade e PII; ação só com
   confirmação humana. Cache invalida por versão da fonte; latência e
   precisão medidas antes de ampliar.
5. Agentes dividem tarefas com sandbox, logs, RBAC mínimo e rollback —
   nenhum agente aprova o próprio trabalho.

Estado atual: **não implementado de propósito** até fontes/donos/vigência
serem aprovados pela operação.

## Fechamento B4–B12 (auditoria ECC)
- Django Admin somente leitura e mascarado (Lead/AuditLog/Employee/Trip/GPS/
  foto/alerta): sem telefone, nome completo de cliente, gclid, hash, PIN ou
  coordenada crua; reveal auditado continua o único caminho do telefone.
- Redação central `redact_pii`: telefone, e-mail, CPF, CNPJ, gclid rotulado
  e nome conhecido em lista/texto livre/auditoria; nome = primeiro + inicial,
  gclid truncado na tela (completo só na exportação offline Ads do Gestor).
- Frescor = idade do dado mais recente (`latest_data_at` + `age_seconds`)
  em KPI, custos e BI de rota; período inválido normaliza para mês e a
  linhagem declara despesas all-time e que TripEvent não entra nos agregados.
- BI de rota visível no Gestor (totais, categoria, cidade, caminhão, série)
  com linhagem; exports CSV/XLSX carregam fonte/linhagem/gerado/dado recente.
- Erro ≠ vazio ≠ loading: KPI sem dado mostra “—”/“…”, nunca zero falso.
- Abas do Gestor com ARIA completo (tab/tabpanel, setas/Home/End, roving).
- Tokens fonte única: sem hex solto em telas/CSS (teste anti-hex novo),
  um único amarelo, cores on-dark e de gradiente tokenizadas.
