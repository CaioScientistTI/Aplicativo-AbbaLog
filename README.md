# Abba Log Transportes — Plataforma Full-Stack (Site S1 + App Operacional PWA A2 + API Django)

Sistema full-stack em produção desenvolvido para a **Abba Log Transportes** (Terminal Intermodal de Cargas — TIC, Campinas/SP), reunindo em um único monorepo o **site institucional focado em conversão**, o **aplicativo operacional instalável (Android e Apple iOS)**, o **painel do gestor** e a **API REST versionada em Django**.

## Links em produção

| Módulo | URL | Descrição |
| --- | --- | --- |
| **Site Institucional (S1)** | https://aplicativo-abbalog.vercel.app | Landing page SEO, páginas de serviços, corredores nacionais, frota real e cotação guiada em 5 etapas |
| **App Operacional PWA (A2)** | https://aplicativo-abbalog.vercel.app/app | App instalável no Android (Chrome) e Apple iPhone (Safari) com login por PIN, START/STOP, selfie e GPS na jornada |
| **Painel do Gestor** | https://aplicativo-abbalog.vercel.app/app/gestor | CRM de leads, aprovação de equipe, mapa de trilha GPS, alertas operacionais, cadastros, auditoria e relatórios CSV/PDF |
| **API REST (`/api/v1`)** | https://aplicativo-abbalog.vercel.app/api/v1/health/ | Backend Django 5 + DRF sob o mesmo domínio HTTPS ([contrato completo da API](api/API_CONTRACT.md)) |

---

## Telas reais em produção

| Site Institucional S1 + Cotação Guiada | Frota Real (`/frota`) | App Operacional PWA A2 (iOS / Android) |
| :---: | :---: | :---: |
| ![Site Institucional S1 da Abba Log Transportes](docs/screenshots/site-home-desktop.png) | ![Galeria de Frota Real da Abba Log](docs/screenshots/site-frota-desktop.png) | ![Aplicativo Operacional PWA A2 em iPhone](docs/screenshots/app-pwa-mobile.png) |

---

## Problema resolvido

1. **Aquisição desestruturada:** orçamentos chegavam sem origem, destino, tipo de carga ou data. A **cotação guiada em 5 etapas** qualifica o pedido antes do WhatsApp, registra o lead no CRM com `UTM`/`gclid` e gera payload de conversão offline (`lead_qualified`).
2. **Controle operacional e segurança em campo:** substitui apontamentos manuais por **START/STOP com selfie**, seleção de veículo por placa, ciência LGPD explícita para GPS apenas durante a jornada e **fila offline idempotente** para trechos sem sinal.
3. **Auditoria de custo por viagem:** calcula distância via Haversine e custo operacional com fórmula transparente (`km × tarifa R$/km × fator regional`), dispara alertas de anomalia sem bloquear o motorista e exporta relatórios em **CSV e PDF**.

---

## Arquitetura

```mermaid
flowchart LR
    Client["Navegador / Celular (Android & iOS PWA)"] --> Ingress["Vercel Services (HTTPS mesmo domínio)"]
    Ingress -->|"/(.*)"| Web["web/ · Next.js 16 (App Router + TypeScript)"]
    Ingress -->|"/api/(.*)"| Api["api/ · Django 5.2 + DRF (/api/v1)"]
    Web <-->|"Service Worker + Fila Offline Idempotente"| Client
    Web -->|"fetch same-origin /api/v1"| Ingress
    Api --> DB["PostgreSQL (Neon / DATABASE_URL)"]
```

- **Monorepo unificado (`vercel.json`):** `web/` (Next.js 16 + TypeScript) e `api/` (Django 5.2 + DRF + ReportLab) publicam juntos em uma única implantação atômica na Vercel, eliminando problemas de CORS e desalinhamento de versão.
- **Design System único:** tokens semânticos de cor (`#FFD400`, `#06264D`, `#0B1F38`, `#0877B8`, `#0B131E`), tipografia, espaçamento e raio centralizados em [`web/src/styles/tokens.css`](web/src/styles/tokens.css) e compartilhados entre o Site (**S1**) e o App (**A2**).

---

## Decisões de engenharia, segurança e LGPD

| Pilar | Implementação verificável |
| --- | --- |
| **Autenticação & RBAC** | PIN armazenado com hash criptográfico (`make_password`), sessões Bearer com hash SHA-256 e TTL configurável, controle de acesso estrito no backend por papel (`MOTORISTA`, `AJUDANTE`, `ESCRITORIO`, `GESTOR`) em [`api/core/permissions.py`](api/core/permissions.py). Todo novo funcionário nasce `PENDENTE` até aprovação do Gestor. |
| **Privacidade & LGPD** | Google Consent Mode v2 (Basic) com todos os 4 sinais em `denied` por padrão, banner de consentimento e gerenciamento em `/cookies`. GPS no aplicativo só inicia mediante aceite explícito na jornada ativa. |
| **SEO Técnico & Aquisição** | Páginas estáticas e dinâmicas (`/`, `/servicos/*`, `/areas/[cidade]`, `/frota`, `/sobre`, `/contato`), `sitemap.xml`, `robots.txt`, JSON-LD (`LocalBusiness`, `Service`, `FAQPage`, `BreadcrumbList`), deduplicação de eventos GA4/GTM e exportação de conversão offline com telefone em SHA-256. |
| **Cálculo Auditável & Alertas** | Fórmula de custo registrada por viagem (`km × custo_km × fator_regional`), motor de alertas (`PARADO_DEMAIS`, `FORA_DA_REGIAO`, `SALTO_IMPOSSIVEL`, `GPS_SEM_SINAL`, `SUSPEITA_LOCALIZACAO_FALSA` — apenas sinalização, nunca bloqueia o trabalhador) e trilha de auditoria (`AuditLog`) em [`api/core/services.py`](api/core/services.py). |
| **Resiliência Offline (PWA)** | Manifesto Web App, Service Worker (`/sw.js`), instalação nativa no Android e guia integrado no Apple iOS, compressão de selfies no cliente e fila offline com chave de idempotência (`client_sync_id`) em [`web/src/lib/offline-queue.ts`](web/src/lib/offline-queue.ts). |
| **Zero dados inventados** | Nenhum segredo, telefone comercial, ID de Ads/GTM, placa ou tarifa privada fica fixado no código — tudo é injetado via variáveis de ambiente ou cadastrado pelo Gestor em `/app/gestor`. |

---

## Stack técnica

- **Frontend & PWA:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, CSS Design Tokens, Service Worker, Web App Manifest
- **Backend & Relatórios:** Python 3.12, Django 5.2, Django REST Framework, `dj-database-url`, `psycopg2`, ReportLab (geração de PDF)
- **Banco & Deploy:** PostgreSQL (Neon), Vercel Services (Next.js + Python WSGI sob mesmo domínio HTTPS)
- **Qualidade & Verificação:** testes unitários/integração Django (`api/core/tests.py`), ESLint, `next build` (TypeScript strict) e validação E2E em navegador real (Playwright)

---

## Estrutura do repositório

```text
Aplicativo-AbbaLog/
├── vercel.json              # Orquestração Vercel Services (web/ + api/)
├── DEPLOY_CHECKLIST.md      # Roteiro de publicação, Neon Postgres e instalação Android/iOS
├── web/                     # Next.js 16 + TypeScript (Site S1, PWA /app e Painel /app/gestor)
│   ├── public/              # Logo oficial, ícones PWA/Apple, fotos reais em WebP e sw.js
│   └── src/
│       ├── app/             # Rotas App Router, sitemap.ts, robots.ts e manifest.ts
│       ├── components/      # Site, Analytics/Consent Mode v2, PWA e Painel do Gestor
│       ├── lib/             # API client, atribuição UTM/gclid, SEO JSON-LD e fila offline
│       └── styles/          # tokens.css (fonte única) e design-system.css
└── api/                     # Django 5.2 + DRF (/api/v1)
    ├── API_CONTRACT.md      # Documentação de endpoints e payloads
    ├── config/              # settings.py, urls.py, wsgi.py (migração idempotente no boot)
    └── core/                # models, serializers, views, permissions, services e tests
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
