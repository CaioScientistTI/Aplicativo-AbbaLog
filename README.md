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
| **Autenticação, Provisionamento & RBAC** | PIN armazenado com hash PBKDF2 (`make_password`), sessões Bearer com hash SHA-256, TTL e `401 WWW-Authenticate: Bearer`, rate limiting persistente por conta + origem (IP+UA) com bloqueio progressivo (`429 Retry-After`) e revogação global de sessões. Cadastro público **nunca** permite perfil `GESTOR`; primeiro gestor é provisionado por código secreto de uso único (`GESTOR_BOOTSTRAP_CODE`) ou CLI `manage.py bootstrap_gestor` com lock atômico (`GestorBootstrapRecord`). |
| **Privacidade & LGPD** | Google Consent Mode v2 (Basic) com todos os 4 sinais em `denied` por padrão, banner de consentimento e gerenciamento em `/cookies`. GPS no aplicativo só inicia mediante aceite explícito na jornada ativa e exibe disponibilidade, precisão e horário da última captura. |
| **Integridade Transacional & Histórico** | Início, GPS, fotos, encerramento e ajuste de distância executam sob `transaction.atomic()` + `select_for_update()`. Encerramento é idempotente por `stop_sync_id` (`200` no reenvio idêntico, `409` em encerramento duplicado). Tarifa/km e fator regional são congelados no início da viagem (`rates_locked_at`), preservando o cálculo histórico mesmo após alterações futuras de tabela. |
| **Distância GPS Filtrada & Ajuste Auditado** | Cálculo Haversine filtra pontos `mock`, precisão ruim (`> 150m` ou `<= 0`), micro-jitter (`< 20m`) e saltos impossíveis, sem bloquear o motorista. Aceita correção manual de hodômetro para cima ou para baixo e oferece ajuste explícito pelo Gestor com justificativa obrigatória em `AuditLog`. |
| **Fotografias Privadas & Validadas** | Validação estrita de MIME, tamanho máximo e **magic bytes** (JPEG/PNG/WebP), gravação em storage privado fora do banco (PostgreSQL guarda chave, tamanho e hash SHA-256) e entrega autenticada com isolamento por dono/gestor (`/photos/<id>/content/`). |
| **Resiliência Offline (PWA + IndexedDB)** | Fila persistente em **IndexedDB** (`abbalog_offline_db_v2`) com vínculo durável `localTripRef → serverTripId` salvo após cada etapa parcial, mutex contra flushes simultâneos, recuperação após fechar/reabrir o PWA e estados distintos na interface (`Salvo localmente`, `Aguardando envio`, `Sincronizando`, `Sincronizado no servidor`, `Falhou`). |
| **SEO Técnico & CRM Anti-Spam** | Páginas estáticas e dinâmicas (`/`, `/servicos/*`, `/areas/[cidade]`, `/frota`, `/sobre`, `/contato`), `sitemap.xml`, `robots.txt`, JSON-LD, anti-spam + deduplicação de leads em janela de 2 min e exportação `lead_qualified` com telefone SHA-256. |

---

## Evolução técnica verificável (hardening P0 / P1 / P2)

| Dimensão | Evolução implementada e coberta por testes |
| --- | --- |
| **Provisionamento privilegiado** | Removida escolha pública de `GESTOR`; criado `/auth/bootstrap-gestor/` de uso único com segredo em variável de ambiente, lock transacional e auditoria. |
| **Sincronização offline** | Migração de mapa temporário em memória para **IndexedDB** com persistência incremental do vínculo local→servidor, mutex de concorrência e idempotência no `STOP_TRIP`. |
| **Segurança de autenticação** | Rate limiting por conta + origem (IP+UA), bloqueio temporário progressivo (`429`), auditoria de tentativas suspeitas e revogação de sessões por usuário ou gestor. |
| **Integridade financeira e GPS** | Congelamento dos parâmetros históricos na viagem, filtro de ruído/saltos no cálculo Haversine e ajuste manual auditado para cima ou para baixo. |
| **Modularização & CI/CD** | Backend dividido por domínio (`views/` e `services/`), 15 testes críticos de segurança/concorrência/integridade no Django, 3 testes de recuperação offline no frontend e pipeline GitHub Actions (`.github/workflows/ci.yml`). |

---

## Stack técnica

- **Frontend & PWA:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, CSS Design Tokens, IndexedDB, Service Worker, Web App Manifest
- **Backend & Relatórios:** Python 3.12, Django 5.2, Django REST Framework, `dj-database-url`, `psycopg2`, ReportLab (geração de PDF)
- **Banco & Deploy:** PostgreSQL (Neon), Vercel Services (Next.js + Python WSGI sob mesmo domínio HTTPS)
- **Qualidade & CI/CD:** GitHub Actions (`.github/workflows/ci.yml`), 15 testes automatizados Django (`api/core/tests/`), testes unitários da fila offline (`web/tests/offline-queue.test.ts`), ESLint, `tsc --noEmit` e `next build`

---

## Estrutura do repositório

```text
Aplicativo-AbbaLog/
├── .github/workflows/ci.yml # Pipeline CI: testes Django, migrações, ESLint, TypeScript, fila offline e build
├── vercel.json              # Orquestração Vercel Services (web/ + api/)
├── DEPLOY_CHECKLIST.md      # Roteiro de publicação, Neon Postgres, bootstrap seguro e instalação Android/iOS
├── web/                     # Next.js 16 + TypeScript (Site S1, PWA /app e Painel /app/gestor)
│   ├── public/              # Logo oficial, ícones PWA/Apple, fotos reais em WebP e sw.js
│   ├── tests/               # Testes automatizados de recuperação offline e mutex (node:test)
│   └── src/
│       ├── app/             # Rotas App Router, sitemap.ts, robots.ts e manifest.ts
│       ├── components/      # Site, Analytics/Consent Mode v2, PWA e Painel do Gestor
│       ├── lib/             # API client (timeout/sessão), fila IndexedDB, atribuição UTM/gclid e SEO JSON-LD
│       └── styles/          # tokens.css (fonte única) e design-system.css
└── api/                     # Django 5.2 + DRF (/api/v1)
    ├── API_CONTRACT.md      # Documentação completa de endpoints, códigos HTTP e payloads
    ├── config/              # settings.py, urls.py, wsgi.py (migração idempotente no boot)
    └── core/
        ├── models.py        # Entidades, trackers de rate limit, singleton bootstrap e snapshots históricos
        ├── serializers.py   # Validações centralizadas de coordenadas, datas, fotos, papéis e distâncias
        ├── services/        # Módulos por domínio: auth_security, trips, photos, reports, audit
        ├── views/           # Endpoints modulares: health, accounts, crm, fleet, trips, reports
        └── tests/           # Suítes: test_security_and_auth, test_trips_integrity, test_crm_and_reports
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
