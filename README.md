# Abba Log Transportes — Plataforma Full-Stack (Site S1 + App Operacional PWA A2 + API Django)

[![CI — Backend & Frontend](https://github.com/CaioScientistTI/Aplicativo-AbbaLog/actions/workflows/ci.yml/badge.svg)](https://github.com/CaioScientistTI/Aplicativo-AbbaLog/actions/workflows/ci.yml)
[![Site em Produção](https://img.shields.io/badge/Live-Site%20Oficial-06264D?style=flat-square&logo=vercel&logoColor=FFD400)](https://aplicativo-abbalog.vercel.app)
[![PWA Android & iOS](https://img.shields.io/badge/PWA-Android%20%26%20iOS-FFD400?style=flat-square&logo=pwa&logoColor=06264D)](https://aplicativo-abbalog.vercel.app/app)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)](web/)
[![Django 5](https://img.shields.io/badge/Django-5.2%20%2B%20DRF-092E20?style=flat-square&logo=django)](api/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](web/)

Sistema full-stack em produção desenvolvido para a **Abba Log Transportes** (Terminal Intermodal de Cargas — TIC, Campinas/SP), reunindo em um único monorepo o **site institucional focado em conversão**, o **aplicativo operacional instalável (Android e Apple iOS)**, o **painel do gestor** e a **API REST versionada em Django**.

## Links em produção

| Módulo | URL | Descrição |
| --- | --- | --- |
| **Site Institucional (S1)** | https://aplicativo-abbalog.vercel.app | Landing page SEO, páginas de serviços, corredores nacionais, frota real e **cotação guiada em 3 etapas** |
| **App Operacional PWA (A2)** | https://aplicativo-abbalog.vercel.app/app | App instalável no Android (Chrome) e Apple iPhone (Safari) com login por matrícula curta ou nome + PIN, START/STOP, despesa em 3 toques, canhoto digital e fila offline IndexedDB |
| **Painel do Gestor** | https://aplicativo-abbalog.vercel.app/app/gestor | CRM de leads com margem operacional, aprovação de equipe, mapa OSM/Leaflet de trilha GPS, alertas, carregamento sob demanda (13 → 4 requests na abertura), auditoria e BI/exportação Power BI/CSV/PDF |
| **Portal do Cliente** | https://aplicativo-abbalog.vercel.app/rastreio/abbalog | Consulta por código de acompanhamento com linha do tempo humanizada em 4 etapas, link compartilhável e zero exposição de PII |
| **API REST (`/api/v1`)** | https://aplicativo-abbalog.vercel.app/api/v1/health/ | Backend Django 5 + DRF sob o mesmo domínio HTTPS com Neon Postgres persistente ([contrato completo da API](api/API_CONTRACT.md)) |

---

## Telas reais em produção

| Site Institucional S1 + Cotação Guiada | Frota Real (`/frota`) | App Operacional PWA A2 (iOS / Android) |
| :---: | :---: | :---: |
| ![Site Institucional S1 da Abba Log Transportes](docs/screenshots/site-home-desktop.png) | ![Galeria de Frota Real da Abba Log](docs/screenshots/site-frota-desktop.png) | ![Aplicativo Operacional PWA A2 em iPhone](docs/screenshots/app-pwa-mobile.png) |

---

## Problema resolvido

1. **Aquisição sem atrito:** orçamentos chegavam sem origem, destino, tipo de carga ou data. A **cotação guiada em 3 etapas** (`1. Rota` → `2. Carga e data` → `3. Seu contato`) qualifica o pedido antes do WhatsApp, registra o lead no CRM com `UTM`/`gclid` (`Cache-Control: no-store`) e gera payload de conversão offline (`lead_qualified`).
2. **Controle operacional offline-first em campo:** substitui apontamentos manuais por **START/STOP com selfie**, lançamento de **despesas/pedágio em 3 toques**, **canhoto digital com assinatura**, ciência LGPD explícita para GPS apenas durante a jornada e **fila offline idempotente em IndexedDB** (viagem, GPS, foto, despesa e canhoto).
3. **Auditoria de margem e visibilidade ao cliente:** calcula distância via Haversine e custo operacional com fórmula transparente (`km × tarifa R$/km × fator regional`), mantém margem/receita restritas ao Gestor, oferece **Portal do Cliente** sem PII e exporta BI para **Power BI, CSV e PDF**.

---

## Arquitetura

```mermaid
flowchart LR
    Client["Navegador / Celular (Android & iOS PWA)"] --> Ingress["Vercel Services (HTTPS mesmo domínio)"]
    Ingress -->|"/(.*)"| Web["web/ · Next.js 16 (App Router + TypeScript)"]
    Ingress -->|"/api/(.*)"| Api["api/ · Django 5.2 + DRF (/api/v1)"]
    Web <-->|"Service Worker + Fila Offline Idempotente (IndexedDB)"| Client
    Web -->|"fetch same-origin /api/v1"| Ingress
    Api --> DB["PostgreSQL (Neon / DATABASE_URL)"]
```

- **Monorepo unificado (`vercel.json`):** `web/` (Next.js 16 + TypeScript) e `api/` (Django 5.2 + DRF + ReportLab + OpenPyXL) publicam juntos em uma única implantação atômica na Vercel, eliminando problemas de CORS e desalinhamento de versão.
- **Design System único:** tokens semânticos de cor (`#FFD400`, `#06264D`, `#0B1F38`, `#0877B8`, `#0B131E`), tipografia, espaçamento e raio centralizados em [`web/src/styles/tokens.css`](web/src/styles/tokens.css) — validados em teste automatizado contra hex solto ou amarelo duplicado.

---

## Decisões de engenharia, segurança e LGPD

| Pilar | Implementação verificável |
| --- | --- |
| **Autenticação, Provisionamento & RBAC** | Matrícula curta ou nome + PIN com hash PBKDF2 (`make_password`), sessões Bearer SHA-256 com TTL (`401 WWW-Authenticate`), rate limiting persistente por conta + origem (IP+UA) com `429 Retry-After`, modal seguro para reset de PIN, logout revogando token no servidor e anonimização de ex-colaborador com segredo aleatório (`secrets.token_hex`). Cadastro público **nunca** cria `GESTOR` (`403`). |
| **Privacidade & LGPD** | Google Consent Mode v2 Basic (`denied` por padrão), `Cache-Control: no-store` no envio público de leads, telefone de lead mascarado no servidor com revelação auditada em `AuditLog`, motorista sem acesso a receita/margem e GPS ativo apenas mediante aceite explícito na jornada. |
| **Integridade Transacional & Histórico** | Início, GPS, fotos, despesas, canhoto, encerramento e ajuste de distância executam sob `transaction.atomic()` + `select_for_update()`. Encerramento é idempotente por `stop_sync_id` (`200` no reenvio idêntico, `409` em encerramento duplicado). Tarifa/km e fator regional congelam no início da viagem (`rates_locked_at`). |
| **Distância GPS Filtrada & BI** | Cálculo Haversine filtra pontos `mock`, precisão ruim (`> 150m` ou `<= 0`), micro-jitter (`< 20m`) e saltos impossíveis, sem bloquear o motorista. Relatórios de custo, rota e despesas exportam em **CSV, XLSX (Power BI) e PDF** com sanitização contra formula injection (`=+-@`) e linhagem de dados. |
| **Fotografias Privadas & Validadas** | Validação estrita de MIME, tamanho máximo e **magic bytes** (JPEG/PNG/WebP), gravação em storage privado fora do banco (PostgreSQL guarda chave, tamanho e SHA-256) e entrega autenticada isolada por dono/gestor (`/photos/<id>/content/`). |
| **Resiliência Offline (PWA + IndexedDB)** | Fila persistente em **IndexedDB** (`abbalog_offline_db_v2`) para `START_TRIP`, `GPS_POINT`, `PHOTO`, `EXPENSE`, `DELIVERY_PROOF` e `STOP_TRIP`, com vínculo durável `localTripRef → serverTripId`, mutex contra flushes concorrentes e recuperação após reabrir o PWA. |
| **Performance em Aparelhos de Entrada** | Carregamento sob demanda no Painel do Gestor (**13 → 4 requisições iniciais**, demais abas carregadas no clique com guarda de concorrência), remoção de `backdrop-filter`/overlays pesados e barra fixa comercial inteligente com `IntersectionObserver`. |

---

## Evolução técnica verificável (hardening P0 / P1 / P2)

| Dimensão | Evolução implementada e coberta por testes |
| --- | --- |
| **Provisionamento privilegiado & PIN** | Bloqueio `403` de `GESTOR` no cadastro público, bootstrap único por `GESTOR_BOOTSTRAP_CODE`, modal mascarado de reset de PIN e anonimização com segredo criptográfico aleatório. |
| **Sincronização offline completa** | Fila persistente em **IndexedDB** cobrindo viagem, GPS, foto, **despesa/pedágio** e **canhoto digital** com `client_sync_id`, mutex de concorrência e recuperação pós-crash. |
| **UX operacional & conversão** | Cotação guiada reduzida de 5 para **3 passos**, despesa em **3 toques** no app, contraste corrigido no `Ver PIN`, Portal do Cliente `/rastreio/[codigo]` humanizado e carregamento sob demanda no Gestor (13 → 4 requests). |
| **Integridade financeira, LGPD & BI** | Congelamento de tarifas, filtro Haversine de ruído GPS, mascaramento de PII com auditoria, `Cache-Control: no-store` em leads, sanitização contra formula injection em CSV/XLSX e exportação PDF/Power BI. |
| **Qualidade & CI/CD** | Backend modular (`views/` + `services/`), **48 testes automatizados Django**, **20 testes TypeScript/Node** (fila offline, tokens de marca, SEO, mapa e LGPD), ESLint (0 avisos), `tsc --noEmit` e pipeline GitHub Actions (`.github/workflows/ci.yml`). |

---

## Stack técnica

- **Frontend & PWA:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, CSS Design Tokens, Leaflet/OSM, IndexedDB, Service Worker, Web App Manifest
- **Backend & Relatórios:** Python 3.12, Django 5.2, Django REST Framework, `dj-database-url`, `psycopg2`, ReportLab (PDF), OpenPyXL (Power BI / XLSX)
- **Banco & Deploy:** PostgreSQL (Neon), Vercel Services (Next.js + Python WSGI sob mesmo domínio HTTPS)
- **Qualidade & CI/CD:** GitHub Actions (`.github/workflows/ci.yml`), **48 testes automatizados Django** (`api/core/tests/`), **20 testes frontend** (`web/tests/`), ESLint, `tsc --noEmit` e `next build` (43 rotas)

---

## Estrutura do repositório

```text
Aplicativo-AbbaLog/
├── .github/workflows/ci.yml # Pipeline CI: 48 testes Django, migrações, ESLint, TypeScript, 20 testes frontend e build
├── vercel.json              # Orquestração Vercel Services (web/ + api/)
├── DEPLOY_CHECKLIST.md      # Roteiro de publicação, Neon Postgres, bootstrap seguro e instalação Android/iOS
├── web/                     # Next.js 16 + TypeScript (Site S1, PWA /app, Gestor /app/gestor e /rastreio/[codigo])
│   ├── public/              # Logo oficial, ícones PWA/Apple, fotos reais em WebP e sw.js
│   ├── tests/               # 20 testes automatizados: fila offline, tokens da marca, SEO, mapa e LGPD (node:test)
│   └── src/
│       ├── app/             # Rotas App Router, /rastreio/[codigo], rotas/guias SEO, sitemap.ts e manifest.ts
│       ├── components/      # Site (cotação 3 passos), Analytics/Consent Mode v2, PWA (despesa/canhoto) e Gestor
│       ├── lib/             # API client (timeout/sessão), fila IndexedDB, atribuição UTM/gclid e SEO JSON-LD
│       └── styles/          # tokens.css (fonte única) e design-system.css
└── api/                     # Django 5.2 + DRF (/api/v1)
    ├── API_CONTRACT.md      # Documentação completa de endpoints, códigos HTTP e payloads
    ├── config/              # settings.py, urls.py, wsgi.py (migração idempotente no boot)
    └── core/
        ├── models.py        # Entidades, rate limit, bootstrap singleton, canhoto, despesas, notificações e snapshots
        ├── serializers.py   # Validações centralizadas de coordenadas, datas, fotos, papéis e mascaramento PII
        ├── services/        # Módulos por domínio: auth_security, trips, photos, reports, audit, pii
        ├── views/           # Endpoints modulares: health, accounts, crm, fleet, trips, portal, reports
        └── tests/           # 48 testes: segurança/auth, integridade de viagens, PII/LGPD, portal/canhoto e BI
```

---

## Rodar localmente em 5 comandos

Pré-requisitos: **Node.js 22+** e **Python 3.12+**.

```bash
# 1. Configurar variáveis de ambiente locais (sem segredos no repositório)
cp api/.env.example api/.env && cp web/.env.example web/.env.local

# 2. Instalar dependências do backend Django
python3 -m venv api/.venv && api/.venv/bin/pip install -r api/requirements.txt

# 3. Migrar banco local e executar a suíte de testes da API
api/.venv/bin/python api/manage.py migrate && api/.venv/bin/python api/manage.py test core

# 4. Instalar dependências do frontend Next.js
npm --prefix web install

# 5. Subir API (porta 8000) e Frontend (porta 3000) em terminais separados
api/.venv/bin/python api/manage.py runserver 0.0.0.0:8000
npm --prefix web run dev
```

Após iniciar:
- **Site público:** `http://localhost:3000`
- **App Operacional PWA:** `http://localhost:3000/app`
- **Painel do Gestor:** `http://localhost:3000/app/gestor`
- **Vitrine do Design System:** `http://localhost:3000/vitrine`
- **Healthcheck da API:** `http://localhost:8000/api/v1/health/`

---

## Limites conhecidos (documentados com transparência)

- **GPS em segundo plano:** por ser um PWA (Android/iOS), a captura de geolocalização funciona com o aplicativo ativo em tela; rastreamento contínuo com tela bloqueada demandaria empacotamento nativo em fase posterior após validação em campo.
- **Implantação de dados reais:** placas, tarifas R$/km, cercas operacionais e IDs de GTM/GA4/Ads pertencem à operação da empresa e são configurados no painel `/app/gestor` e nas variáveis de ambiente da Vercel (detalhes em [`DEPLOY_CHECKLIST.md`](DEPLOY_CHECKLIST.md)).
