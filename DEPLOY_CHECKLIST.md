# Checklist de Publicação e Distribuição (Site + App Android/iOS)

Roteiro atualizado para a arquitetura em produção (**Vercel Services** com `web/` Next.js + `api/` Django no mesmo domínio HTTPS + **Neon PostgreSQL**).

## 1. Banco permanente PostgreSQL (Neon na Vercel)

1. No painel do projeto na Vercel (`aplicativo-abbalog`), acesse **Storage → Create Database → Neon (Serverless Postgres — Free)** e conecte ao projeto (Production e Preview).
2. A integração injeta automaticamente `DATABASE_URL` e `POSTGRES_URL`. No primeiro boot da API (`api/config/wsgi.py`), o Django aplica as migrações de forma idempotente.
3. Confirme em `https://aplicativo-abbalog.vercel.app/api/v1/health/`:
   - `"database_mode": "persistent"` (enquanto não houver Postgres conectado, o fallback seguro em `/tmp` retorna `"ephemeral_sqlite_configure_postgres"`).
4. Ative backup/branching no painel da Neon antes do uso comercial diário.

## 2. Variáveis de ambiente na Vercel (`Settings → Environment Variables`)

Nunca commitar `.env` ou segredos no repositório. Configure em Production e Preview:

- `DJANGO_SECRET_KEY=<chave aleatória longa, 40+ caracteres>`
- `NEXT_PUBLIC_WHATSAPP_PRIMARY=5519991689800` *(override opcional; padrão oficial já aponta para `(19) 99168-9800`)*
- `NEXT_PUBLIC_WHATSAPP_SECONDARY=5519994784183` *(override opcional; padrão oficial já aponta para `(19) 99478-4183`)*
- `NEXT_PUBLIC_SITE_URL=https://<dominio-oficial>` *(opcional: quando apontar domínio próprio; sem ela, auto-detecta o domínio da Vercel)*
- `DJANGO_ALLOWED_HOSTS=<dominio-oficial>` *(necessário apenas quando apontar domínio próprio além de `.vercel.app`)*
- `NEXT_PUBLIC_GTM_ID=<ID_GTM>` *(quando a conta GTM estiver pronta)*
- `NEXT_PUBLIC_GA4_ID=<ID_GA4>` *(opcional se não usar GTM)*

Após alterar variáveis ou conectar o Neon, clique em **Deployments → Redeploy**.

## 3. Criação do Gestor inicial (somente após `database_mode: "persistent"`)

1. Acesse `https://aplicativo-abbalog.vercel.app/app`.
2. Toque em **Primeiro acesso (Criar PIN)**, informe seu nome, selecione a função **Gestor** e defina um PIN numérico seguro (4 a 8 dígitos).
3. Quando `has_gestor: false`, o backend aprova automaticamente apenas o **primeiro** Gestor; todos os cadastros seguintes nascem `PENDENTE` até aprovação manual em `/app/gestor`.
4. Verifique em `/api/v1/health/` que `"has_gestor": true` e entre em `/app/gestor` para cadastrar placas/eixos, tarifas R$/km, regiões/cercas e limites de alerta/LGPD.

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
  1. Cada motorista/ajudante/escritório toca em **"Primeiro acesso (Criar PIN)"**, informa nome, função e PIN.
  2. O gestor entra em `/app/gestor` → aba **Equipe** e aprova o acesso com 1 clique.
  3. **Aviso transparente de GPS:** em PWA (Android e iOS), o GPS funciona com o app/tela ativa e pode pausar com a tela desligada; caso a operação precise de rastreamento contínuo em segundo plano com tela bloqueada, a próxima etapa futura é empacotar nativo (Android/Expo) após validação real em campo.
