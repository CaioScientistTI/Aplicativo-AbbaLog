# Contrato da API — Abba Log (`/api/v1`)

Base local: `http://localhost:8000/api/v1` · Produção: `https://aplicativo-abbalog.vercel.app/api/v1`

Autenticação: header `Authorization: Bearer <token>` (sessão expirável em `SESSION_TTL_HOURS`, token salvo com hash SHA-256; respostas `401 Unauthorized` com `WWW-Authenticate: Bearer` em sessões inválidas, expiradas ou revogadas).

## Saúde e Prontidão

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `GET` | `/health/` | Público | Retorna `status`, `database_mode` (`persistent` ou `ephemeral_sqlite_configure_postgres`), `has_gestor`, `gestor_bootstrap_configured`, `production_ready` e `warnings`. |

## Autenticação por PIN, Provisionamento e Sessões

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `POST` | `/auth/register/` | Público | Cadastro operacional (`name`, `role` ∈ `MOTORISTA`\|`AJUDANTE`\|`ESCRITORIO`, `pin` 4–8 dígitos). Nunca aceita `GESTOR` (`403`) e nasce sempre `PENDENTE`. |
| `POST` | `/auth/bootstrap-gestor/` | Código secreto (`GESTOR_BOOTSTRAP_CODE`) | Provisionamento atômico e de uso único do primeiro Gestor (`name`, `pin`, `bootstrap_code`). Protegido contra força bruta (`429`) e corrida (`409`). Alternativa administrativa: `python api/manage.py bootstrap_gestor`. |
| `POST` | `/auth/login/` | Público | Autentica (`name`, `pin`) com rate limiting por conta e origem (IP+UA) e bloqueio progressivo (`429` + `Retry-After` + auditoria). |
| `GET` | `/auth/me/` | Aprovado | Retorna funcionário autenticado e expiração da sessão. |
| `POST` | `/auth/logout/` | Aprovado | Revoga a sessão atual e registra auditoria. |
| `GET` | `/auth/sessions/` | Aprovado / Gestor | Lista sessões do usuário (Gestor pode consultar `?employee=<id>`). |
| `POST` | `/auth/sessions/revoke-all/` | Aprovado / Gestor | Revoga todas as sessões ativas próprias ou de `employee_id` (apenas Gestor), com `AuditLog`. |

## Leads e CRM (Site → Gestor)

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `POST` | `/leads/` | Público | Registra cotação guiada com UTM/`gclid`, proteção anti-spam (`429`) e deduplicação em janela de 2 minutos (`200`). |
| `GET` | `/leads/` | Gestor | Lista leads (filtros `?stage=`, `?limit=`, `?offset=`, header `X-Total-Count`). Telefone **mascarado no servidor** (`whatsapp`/`whatsapp_masked`, só 4 últimos dígitos); `summary_text`/`notes` redigidos. |
| `POST` | `/leads/<id>/reveal-contact/` | Gestor | Revela o WhatsApp completo de um lead com auditoria `LEAD_CONTACT_REVEALED` (sem o número no log), `Cache-Control: no-store`. `purpose` é código fechado (`contato_comercial`/`orcamento`/`suporte`/`operacional`); texto livre é ignorado. |
| `GET` / `PATCH` | `/leads/<id>/` | Gestor | Atualiza estágio (`novo` → `contatado` → `qualificado` → `orcamento_enviado` → `fechado` / `perdido` com `loss_reason` obrigatório). Ao qualificar, gera `offline_conversion_payload` (`lead_qualified`). |
| `GET` | `/leads/offline-conversions.csv` | Gestor | Exporta CSV de conversões offline (`gclid` + telefone SHA-256). |

## Equipe, Frota, Tarifas, Regiões e Limites

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `GET` / `PATCH` | `/employees/` · `/employees/<id>/` | Gestor | Lista equipe, aprova/bloqueia (revoga sessões ao bloquear), promove papel e define `helper_photo_required`. |
| `GET` / `POST` / `PATCH` / `DELETE` | `/vehicles/` · `/vehicles/<id>/` | Aprovado (GET ativos) / Gestor | Cadastro de frota por placa, modelo, carroceria e eixos (`DELETE` desativa com auditoria). |
| `GET` / `POST` | `/tariffs/` | Gestor | Upsert atômico de tarifa R$/km por eixo (`cost_per_km > 0`). |
| `GET` / `POST` / `PATCH` | `/regions/` · `/regions/<id>/` | Aprovado (GET ativas) / Gestor | Regiões operacionais, fator regional e cerca virtual (`center_lat`, `center_lng`, `radius_km`). |
| `GET` / `PATCH` | `/settings/` | Gestor | Limites de alerta (`max_stopped_minutes`, `max_jump_kmh`, `gps_signal_timeout_minutes`) e retenção LGPD (`gps_retention_days`). |

## Operação, Viagens, GPS, Fotos Privadas e Ajustes Auditados

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `GET` | `/trips/` | Aprovado (isolado por dono) / Gestor | Lista viagens (`?limit=`, `?offset=`, header `X-Total-Count`). |
| `POST` | `/trips/` | Aprovado | Inicia viagem atomicamente (`select_for_update`), idempotente por `client_sync_id`, bloqueia segunda viagem simultânea (`409`), valida veículo/região ativos e congela snapshot financeiro histórico (`applied_cost_per_km`, `applied_region_factor`, `rates_locked_at`). |
| `POST` | `/trips/<id>/gps/` | Dono / Gestor | Registra ponto GPS validado (`lat` -90..90, `lng` -180..180), idempotente por `client_sync_id`, rejeita em viagem encerrada (`409`), dispara alertas sem bloquear e recalcula distância filtrada. |
| `POST` | `/trips/<id>/photos/` | Dono / Gestor | Valida MIME + magic bytes (JPEG/PNG/WebP) + tamanho máximo, grava em storage privado (banco guarda chave + tamanho + SHA-256), idempotente por `client_sync_id`, rejeita em viagem encerrada (`409`). |
| `GET` | `/trips/<id>/photos/<photo_id>/content/` | Dono / Gestor | Entrega autenticada e isolada da fotografia a partir do storage privado (`401`/`403` para terceiros). |
| `POST` | `/trips/<id>/stop/` | Dono / Gestor | Encerramento transacional e idempotente (`client_sync_id` → `stop_sync_id`): reenvio com mesmo `client_sync_id` retorna `200` sem duplicar fotos/pontos/auditoria; encerramento repetido com outro ID retorna `409`. Aceita `manual_distance_km` (maior ou menor) e preserva parâmetros financeiros históricos. |
| `POST` | `/trips/<id>/adjust-distance/` | Gestor | Ajuste explícito de distância (`distance_km >= 0` + `reason` obrigatório), preservando tarifa/fator histórico e registrando `TRIP_DISTANCE_ADJUSTED` em `AuditLog`. |

## Alertas, Auditoria e Relatórios

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `GET` / `POST` | `/alerts/` · `/alerts/<id>/ack/` | Gestor | Lista alertas (`?unacknowledged=1`, `?limit=`, `?offset=`) e registra ciência. |
| `GET` | `/audit/` | Gestor | Trilha de auditoria (`?limit=`, `?offset=`, `X-Total-Count`). |
| `GET` | `/reports/kpis/` | Gestor | Totais reais do banco (leads, qualificados, viagens, alertas abertos, pendências) com `data_lineage`. |
| `GET` | `/reports/costs/` | Gestor | Relatório auditável de custos em JSON (com `data_lineage`: fonte/período/frescor/completude), `?export=csv` ou `?export=pdf` (filtros `plate`, `customer`, `destination`). |
| `GET` | `/reports/route-intelligence/` | Gestor | BI trilha da rota (série, despesas, por veículo) com `data_lineage`; `?export=csv`/`xlsx` sem telefone/PIN/GPS bruto. |
