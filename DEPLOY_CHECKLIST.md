# Checklist de Publicação e Distribuição (Site + App Android/iOS)

Roteiro atualizado para a arquitetura em produção (**Vercel Services** com `web/` Next.js + `api/` Django no mesmo domínio HTTPS + **Neon PostgreSQL**).

## 1. Banco permanente PostgreSQL (Neon na Vercel)

1. No painel do projeto na Vercel (`aplicativo-abbalog`), acesse **Storage → Create Database → Neon (Serverless Postgres — Free)** e conecte ao projeto (Production e Preview).
2. A integração injeta automaticamente `DATABASE_URL` e `POSTGRES_URL`. No primeiro boot da API (`api/config/wsgi.py`), o Django aplica as migrações de forma idempotente.
3. Depois que o Neon estiver conectado, ative `REQUIRE_PERSISTENT_DB=true` nas variáveis de ambiente da Vercel para impedir qualquer fallback acidental para SQLite efêmero.
4. Confirme em `https://aplicativo-abbalog.vercel.app/api/v1/health/`:
   - `"database_mode": "persistent"`
5. Ative backup/branching no painel da Neon e valide uma restauração de teste antes do uso comercial diário.

## 2. Variáveis de ambiente na Vercel (`Settings → Environment Variables`)

Nunca commitar `.env` ou segredos no repositório. Configure em Production e Preview:

- `DJANGO_SECRET_KEY=<chave aleatória longa, 40+ caracteres>`
- `REQUIRE_PERSISTENT_DB=true` *(ativar assim que o Neon Postgres estiver conectado)*
- `GESTOR_BOOTSTRAP_CODE=<código secreto longo de uso único>` *(para provisionar o primeiro Gestor em `/app` de forma protegida; pode ser removido após o bootstrap concluído)*
- `NEXT_PUBLIC_WHATSAPP_PRIMARY=5519991689800` *(ou o número comercial principal desejado)*
- `NEXT_PUBLIC_WHATSAPP_SECONDARY=5519994784183` *(ou o número comercial secundário desejado)*
- `NEXT_PUBLIC_SITE_URL=https://<dominio-oficial>` *(opcional: quando apontar domínio próprio; sem ela, auto-detecta o domínio da Vercel)*
- `DJANGO_ALLOWED_HOSTS=<dominio-oficial>` *(necessário apenas quando apontar domínio próprio além de `.vercel.app`)*
- `NEXT_PUBLIC_GTM_ID=<ID_GTM>` *(quando a conta GTM estiver pronta)*
- `NEXT_PUBLIC_GA4_ID=<ID_GA4>` *(opcional se não usar GTM)*

Após alterar variáveis ou conectar o Neon, clique em **Deployments → Redeploy**.

## 3. Provisionamento seguro do Gestor inicial (somente após `database_mode: "persistent"`)

O cadastro público **não permite** escolher perfil `GESTOR`. Para ativar o primeiro Gestor com segurança:

1. Confirme em `/api/v1/health/` que `"database_mode": "persistent"` e `"gestor_bootstrap_configured": true`.
2. Acesse `https://aplicativo-abbalog.vercel.app/app` → aba **Ativar Gestor inicial**.
3. Informe seu nome, seu PIN pessoal (4–8 dígitos) e o valor de `GESTOR_BOOTSTRAP_CODE`.
4. O provisionamento é **atômico e de uso único** (`GestorBootstrapRecord` + `AuditLog`): tentativas seguintes retornam `409 Conflict` e o código pode ser removido das variáveis de ambiente depois.
5. Alternativa via linha de comando (com `DATABASE_URL` do Neon apontada):
   ```bash
   api/.venv/bin/python api/manage.py bootstrap_gestor --name "Seu Nome" --pin "<PIN>"
   ```
6. Confirme em `/api/v1/health/` que `"has_gestor": true` e `"production_ready": true`.

## 4. Como os funcionários baixam e testam no celular (Android e Apple iPhone)

O aplicativo operacional vive em **`https://aplicativo-abbalog.vercel.app/app`** como **PWA instalável** (mesmo link para Android e iPhone):

- **No Android (Google Chrome):**
  1. Abrir `https://aplicativo-abbalog.vercel.app/app`.
  2. Tocar no botão amarelo **"Instalar App Abba Log agora"** (ou menu `⋮` → *Instalar aplicativo*).
  3. O ícone oficial da Abba Log aparece na tela inicial em tela cheia.
- **No Apple iPhone / iPad (Safari):**
  1. Abrir `https://aplicativo-abbalog.vercel.app/app` no **Safari**.
  2. Tocar em **Compartilhar (`↑`)** na barra inferior.
  3. Tocar em **"Adicionar à Tela de Início"** → **Adicionar**.
- **Primeiro uso da equipe:**
  1. Cada motorista/ajudante/escritório toca em **"Primeiro acesso (Criar PIN)"**, informa nome, função operacional e PIN.
  2. O gestor entra em `/app/gestor` → aba **Equipe** e aprova o acesso com 1 clique (e pode revogar sessões ou bloquear imediatamente se necessário).
  3. **Aviso transparente de GPS:** em PWA (Android e iOS), o GPS funciona com o app/tela ativa e exibe precisão e horário da última captura; captura contínua com tela bloqueada demandaria empacotamento nativo em etapa futura.
