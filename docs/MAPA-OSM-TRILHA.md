# Mapa OSM da trilha Abba Log
- Leaflet + tiles OpenStreetMap, sem chave/custo Google; atribuição visível. Tiles revelam área aproximada/IP ao provedor OSM; uso em escala deve migrar para provedor/cache próprio.
- GPS somente jornada ativa e consentimento; pausa impede captura em despesa/ping. Retenção é configuração operacional existente do gestor.
- Marcadores início/último/mock suspeito, cidades/eventos, pedágios/despesas com coordenadas consentidas.
- Sem GPS/offline: lista de marcadores e aviso; tiles podem não carregar offline. Despesa exige conexão nesta versão e usa idempotência contra toque duplo.
- Performance: Leaflet sob demanda, trilha amostrada para desenho.
