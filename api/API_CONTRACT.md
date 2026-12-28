# Contrato da API — Abba Log Transportes (`/api/v1`)

Todas as rotas operacionais exigem header `Authorization: Bearer <token>` (sessão com expiração configurável por `SESSION_TTL_HOURS`, token armazenado somente com hash SHA-256).

## Endpoints públicos

| Método | Rota | Finalidade |
|---|---|---|
| `GET` | `/api/v1/health/` | Saúde da API e indicação se já existe gestor aprovado |
| `POST` | `/api/v1/leads/` | Grava lead da Cotação Guiada com `utm_*` e `gclid` |
| `POST` | `/api/v1/auth/register/` | Cadastro de funcionário (nome, função, PIN com hash; nasce `PENDENTE`) |
| `POST` | `/api/v1/auth/login/` | Login por nome + PIN (bloqueia `PENDENTE` e `BLOQUEADO`) |

## Endpoints do funcionário aprovado (`MOTORISTA`, `AJUDANTE`, `ESCRITORIO`, `GESTOR`)

| Método | Rota | Finalidade |
|---|---|---|
| `GET` | `/api/v1/auth/me/` | Dados do funcionário autenticado e expiração da sessão |
| `POST` | `/api/v1/auth/logout/` | Revoga sessão atual |
| `GET` | `/api/v1/vehicles/` | Lista veículos ativos cadastrados pelo gestor |
| `GET` | `/api/v1/regions/` | Lista regiões/cercas ativas cadastradas pelo gestor |
| `GET/POST` | `/api/v1/trips/` | Lista jornadas do usuário (ou todas para Gestor) / inicia jornada (idempotente via `client_sync_id`) |
| `POST` | `/api/v1/trips/<id>/gps/` | Envia ponto GPS, recalcula distância/custo e avalia alertas sem bloquear o funcionário |
| `POST` | `/api/v1/trips/<id>/photos/` | Envia foto (selfie ou ocorrência), idempotente via `client_sync_id` |
| `POST` | `/api/v1/trips/<id>/stop/` | Encerra jornada, aplica fórmula de custo `distância × custo/km × fator` e registra auditoria |

## Endpoints restritos ao `GESTOR` (403 para demais papéis)

| Método | Rota | Finalidade |
|---|---|---|
| `GET/PATCH` | `/api/v1/leads/`, `/api/v1/leads/<id>/` | Pipeline CRM (`novo → contatado → qualificado → orcamento_enviado → fechado/perdido`). Marcar `qualificado` gera evento `lead_qualified` para conversão offline |
| `GET` | `/api/v1/leads/offline-conversions.csv` | Exportação CSV para importação de conversões offline (`gclid` + SHA-256) |
| `GET/PATCH` | `/api/v1/employees/`, `/api/v1/employees/<id>/` | Aprovar/bloquear acessos e configurar foto obrigatória do ajudante |
| `POST/PATCH/DELETE` | `/api/v1/vehicles/`, `/api/v1/vehicles/<id>/` | Cadastro e desativação de frota (placas, eixos, capacidade, rastreador) |
| `GET/POST` | `/api/v1/tariffs/` | Cadastro de custo/km por eixo |
| `POST` | `/api/v1/regions/` | Cadastro de regiões, fator regional e cerca virtual (centro + raio km) |
| `GET/PATCH` | `/api/v1/settings/` | Limites configuráveis de alertas e prazo de retenção GPS LGPD |
| `GET/POST` | `/api/v1/alerts/`, `/api/v1/alerts/<id>/ack/` | Lista alertas e registra ciência do gestor |
| `GET` | `/api/v1/audit/` | Trilha completa de auditoria |
| `GET` | `/api/v1/reports/costs/?export=json|csv|pdf` | Relatório auditável de custos por viagem/veículo/rota/cliente |
