# Segurança — Abba Log

- Telefone de lead mascarado no servidor; revelar só Gestor, via POST
  auditado (`LEAD_CONTACT_REVEALED`, sem o número no log).
- PIN com hash, sessões revogáveis, cadastro público nunca cria Gestor.
- GPS só durante jornada com consentimento explícito; fotos privadas
  com entrega autenticada.
- CI: varredura de segredos, SBOM CycloneDX e SCA (pip-audit/npm audit).
- Achou vulnerabilidade? Reporte de forma privada ao mantenedor (GitHub
  Security Advisories/contato do perfil); nunca em issue pública com dado sensível.
- Segredos só em variáveis de ambiente/cofre; código com IA passa por revisão
  humana, testes e CI antes de produção.
