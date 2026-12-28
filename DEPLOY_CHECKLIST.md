# Checklist de Publicação e Distribuição (Site + App Android/iOS)

Nada foi publicado automaticamente — siga este roteiro somente após a aprovação final de Caio e Marcelo.

## 1. Backend Django (`api/`) — PostgreSQL + HTTPS

1. Provisione o servidor do Django + banco **PostgreSQL** (`[PREENCHER: host do Django]`, ex.: Railway, Render, Fly.io ou VPS com HTTPS).
2. Configure as variáveis de ambiente (nunca commitar `.env`):
   - `DJANGO_SECRET_KEY=<chave aleatória longa>`
   - `DJANGO_DEBUG=false`
   - `DJANGO_ALLOWED_HOSTS=<host-da-api>`
   - `DJANGO_CORS_ALLOWED_ORIGINS=https://<dominio-oficial>`
   - `DATABASE_URL=postgres://...`
   - `SESSION_TTL_HOURS=12`
3. Execute migrações e crie o primeiro Gestor aprovado (PIN com hash):
   ```bash
   python api/manage.py migrate
   python api/manage.py bootstrap_gestor --name "Marcelo" --pin "<PIN_SEGURO>"
   ```
4. Ative backup automático do PostgreSQL e teste uma restauração antes do uso real.

## 2. Frontend Next.js (`web/`) — Vercel (Site S1 + PWA `/app`)

1. Conecte o repositório na **Vercel** apontando o *Root Directory* para `web`.
2. Configure as variáveis de ambiente na Vercel:
   - `NEXT_PUBLIC_SITE_URL=https://<dominio-oficial>` *(trava canonical, sitemap e schema)*
   - `NEXT_PUBLIC_API_BASE_URL=https://<host-da-api>/api/v1`
   - `NEXT_PUBLIC_WHATSAPP_PRIMARY=5519991689800`
   - `NEXT_PUBLIC_WHATSAPP_SECONDARY=5519994784183`
   - `NEXT_PUBLIC_GTM_ID=<ID_GTM>` *(quando conta estiver pronta)*
   - `NEXT_PUBLIC_GA4_ID=<ID_GA4>` *(opcional se não usar GTM)*
3. Valide no **Preview URL** da Vercel antes de apontar o domínio oficial.
4. Após confirmar titularidade e apontar o domínio oficial: verifique no **Google Search Console** e envie `https://<dominio-oficial>/sitemap.xml`.

## 3. Como os funcionários baixam e testam no celular (Android e Apple iPhone)

O aplicativo operacional vive em **`https://<dominio-oficial>/app`** como **PWA instalável** (mesmo link para Android e iPhone, sem precisar pagar loja nem gerar APK que não instala):

- **No Android (Google Chrome):**
  1. Abrir `https://<dominio-oficial>/app`.
  2. Tocar no botão amarelo **"Instalar App Abba Log agora"** (ou menu `⋮` → *Instalar aplicativo*).
  3. O ícone oficial da Abba Log aparece na tela inicial em tela cheia.
- **No Apple iPhone / iPad (Safari):**
  1. Abrir `https://<dominio-oficial>/app` no **Safari**.
  2. Tocar em **Compartilhar (`↑`)** na barra inferior.
  3. Tocar em **"Adicionar à Tela de Início"** → **Adicionar**.
- **Primeiro uso da equipe:**
  1. Cada motorista/ajudante/escritório toca em **"Primeiro acesso (Criar PIN)"**, informa nome, função e PIN.
  2. O gestor entra em `/app/gestor` → aba **Equipe** e aprova o acesso com 1 clique.
  3. O gestor cadastra **placas/eixos**, **tarifas por eixo**, **regiões/cercas** e **limites de alerta/LGPD** na aba **Cadastros & Limites**.
  4. **Aviso transparente de GPS:** em PWA (Android e iOS), o GPS funciona com o app/tela ativa e pode pausar com a tela desligada; caso a operação precise de rastreamento contínuo em segundo plano com tela bloqueada, a próxima etapa futura é empacotar nativo (Android/Expo) após este teste real com a equipe.
