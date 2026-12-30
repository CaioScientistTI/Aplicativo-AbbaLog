# Segurança — Abba Log

- Telefone de lead mascarado no servidor; revelar só Gestor, via POST
  auditado (`LEAD_CONTACT_REVEALED`, sem o número no log).
- PIN com hash, sessões revogáveis, cadastro público nunca cria Gestor.
- GPS só durante jornada com consentimento explícito; fotos privadas
  com entrega autenticada.
- CI ativo hoje: testes/lint/typecheck/build + Dependabot semanal.
  Varredura de segredos, SBOM CycloneDX, SCA (pip-audit/npm audit) e CodeQL
  estão **preparados mas inativos** (`docs/ci-security-job.snippet.yml`,
  `docs/ci-templates/supply-chain.yml`): ativação pendente da permissão
  `workflows` do app GitHub. Não afirmar que rodam até o job aparecer no CI.
- Achou vulnerabilidade? Reporte de forma privada ao mantenedor (GitHub
  Security Advisories/contato do perfil); nunca em issue pública com dado sensível.
- Segredos só em variáveis de ambiente/cofre; código com IA passa por revisão
  humana, testes e CI antes de produção.
