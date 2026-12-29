# Trilha de rota e BI Abba Log
Cada jornada gera trilha: motorista, caminhão, cliente, destino/cidades, GPS consentido, distância, custo calculado, eventos e despesas.
## Modelo
Trip 1-N TripGpsPoint, TripEvent (saída/checkpoint/cidade/chegada/ocorrência), TripExpense (pedágio/combustível/alimentação/manutenção/outro; ida/volta; cidade; valor; horário).
## MVP
- Registrar despesa/evento manual, sem inventar pedágio automático.
- Dashboard gestor agregações dia/mês/ano: viagens, km, custo calculado, despesas por categoria/direção/cidade/caminhão.
- Export CSV/XLSX Power BI: uma linha por viagem/despesa, datas ISO, valores decimais.
## Privacidade
GPS só jornada consentida; acesso motorista próprio, gestor operação; retenção GPS bruto configurável e minimização; auditoria criação/exclusão; sem PIN/CPF em relatório.
## Roadmap
Geocodificação cidade, praças pedágio oficiais com confirmação, OCR recibo, Power BI gateway, alertas custo/km, previsão manutenção.
