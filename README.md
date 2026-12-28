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

## Status por fase

- **Fase 1 (atual):** Fundação `web/` + `api/`, Design Tokens S1/A2, assets reais da frota/logo e página de vitrine (sem regra de negócio).
- **Fase 2:** Site público completo, SEO técnico e cotação guiada.
- **Fase 3:** Medição (GTM/GA4, UTM/`gclid`, consentimento LGPD).
- **Fase 4:** Modelagem Django (`/api/v1`) e painel de leads.
- **Fase 5:** PWA `/app` (A2 Elegante Refinado) para motorista e ajudante.
- **Fase 6:** Painel do gestor, alertas configuráveis e relatórios CSV/PDF.

## Pendências `[PREENCHER]` para etapas futuras

- Domínio oficial e titularidade (trava canonical, sitemap, DNS e Ads).
- IDs de GTM, GA4 e conta Google Ads (Fase 3).
- Host de produção do backend Django e orçamento mensal (Deploy).
- Frota detalhada (placas, eixos, capacidade), tabela de tarifas/km e rastreador (Fases 4–6).
- Limites de alerta, cerca virtual e prazo de retenção GPS LGPD (Fases 5–6).
