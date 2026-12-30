# Segurança — Abba Log

- Telefone de lead mascarado no servidor; revelar só Gestor, via POST
  auditado (`LEAD_CONTACT_REVEALED`, sem o número no log).
- PIN com hash, sessões revogáveis, cadastro público nunca cria Gestor.
- GPS só durante jornada com consentimento explícito; fotos privadas
  com entrega autenticada.
- CI: varredura de segredos, SBOM CycloneDX e SCA (pip-audit/npm audit).
- Achou vulnerabilidade? Avise a operação pelos canais oficiais do site;
  não publique dado de cliente/lead. [PREENCHER e-mail de segurança]
