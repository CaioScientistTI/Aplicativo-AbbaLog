# Abba Log Transportes — Site S1 & App A2

Monorepo único do sistema **Abba Log Transportes** (Campinas/SP):

- **`web/`** — Next.js (App Router, TypeScript): site institucional SEO (**S1 · Editorial Amarelo**), cotação guiada e futuro PWA operacional em `/app` (**A2 · Elegante Refinado**).
- **`api/`** — Django + Django REST Framework + PostgreSQL: API versionada em `/api/v1/` (regras de negócio entram a partir da Fase 4).

## Rodar localmente em 5 comandos

Pré-requisitos: Node.js 22+ e Python 3.12+.

```bash
# 1. Configurar variáveis de ambiente locais (sem segredos no repositório)
cp api/.env.example api/.env && cp web/.env.example web/.env.local

# 2. Instalar dependências do backend Django
python3 -m venv api/.venv && api/.venv/bin/pip install -r api/requirements.txt

# 3. Verificar backend e rodar testes da API
api/.venv/bin/python api/manage.py migrate && api/.venv/bin/python api/manage.py test core

# 4. Instalar dependências do frontend Next.js
npm --prefix web install

# 5. Subir API (porta 8000) e Frontend (porta 3000) em terminais separados
api/.venv/bin/python api/manage.py runserver 0.0.0.0:8000
npm --prefix web run dev
```

Após iniciar:
- **Vitrine do Design System (Fase 1):** `http://localhost:3000` (também disponível em `http://localhost:3000/vitrine`)
- **Healthcheck da API:** `http://localhost:8000/api/v1/health/`

## Identidade visual fechada (Design Tokens únicos)

Todos os tokens de cor, tipografia, espaçamento e raio vivem em [`web/src/styles/tokens.css`](web/src/styles/tokens.css) e são compartilhados entre o site e o app:

- **Amarelo único (sem degradê):** `#FFD400`
- **Azul-marinho:** `#06264D` (institucional) / `#0B1F38` (App A2 e rodapé)
- **Azul/Ciano:** `#0877B8`
- **Preto tipográfico:** `#0B131E`

## Status por fase (construção local concluída)

- **Fase 1:** Fundação `web/` + `api/`, Design Tokens S1/A2, assets reais da frota/logo e vitrine (`/vitrine`).
- **Fase 2:** Site público completo (`/`, `/servicos/*`, `/areas/[cidade]`, `/frota`, `/sobre`, `/contato`, `/privacidade`, `/cookies`, 404), SEO técnico (`sitemap.xml`, `robots.txt`, JSON-LD) e Cotação Guiada em 5 etapas.
- **Fase 3:** Medição GTM/GA4 por variável de ambiente, Google Consent Mode v2, banner LGPD, captura UTM/`gclid` e depurador (`?debug_analytics=1`).
- **Fase 4:** Backend Django `/api/v1` completo (ver [`api/API_CONTRACT.md`](api/API_CONTRACT.md)), PIN com hash, permissões por papel, CRM de leads + conversão offline `lead_qualified`, alertas e relatórios CSV/PDF.
- **Fase 5:** PWA `/app` instalável para **Android e Apple iOS** (visual A2 Elegante Refinado, selfies, GPS somente na jornada com ciência LGPD e fila offline idempotente).
- **Fase 6:** Painel do Gestor `/app/gestor` com CRM de leads, mapa de trilha GPS, aprovações, cadastros `[PREENCHER]` pela tela, alertas configuráveis, relatórios CSV/PDF e auditoria.

Consulte [`DEPLOY_CHECKLIST.md`](DEPLOY_CHECKLIST.md) para colocar no ar e orientar a instalação nos celulares Android e iPhone da equipe.

## Pendências `[PREENCHER]` (nunca inventadas no código)

- Domínio oficial e titularidade (trava canonical, sitemap, DNS e Ads).
- IDs de GTM, GA4 e conta Google Ads.
- Host de produção do backend Django + PostgreSQL.
- Frota detalhada (placas, eixos, capacidade), tabela de tarifas/km, regiões/cercas e limites LGPD — todos cadastráveis pela tela `/app/gestor`.
