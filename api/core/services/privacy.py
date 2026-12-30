from __future__ import annotations

import re

# Telefone BR completo (com DDI/DDD opcional) OU celular solto de 9 dígitos
# começando com 9 (ex.: "98765-4321", "9 8765 4321", "987654321").
# Fronteiras (?<!\d)/(?!\d) evitam fatiar IDs/documentos mais longos.
_PHONE_CANDIDATE = re.compile(
    r"(?<!\d)(?:"
    r"(?:\+?55[\s().-]*)?(?:\(?\d{2}\)?[\s.-]*)9\d{4}[\s.-]?\d{4}"
    r"|(?:\+?55[\s().-]*)?\(?\d{2}\)?[\s.-]*[2-8]\d{3}[\s.-]?\d{4}"
    r"|9[\s.\-–—]?\d{4}[\s.\-–—]?\d{4}"
    r")(?!\d)"
)

# Chaves que nunca devem ir para auditoria/tela: segredo ou PII derivada.
_SENSITIVE_KEYS = {
    "hashed_phone_sha256",
    "hashed_phone",
    "phone_hash",
    "whatsapp",
    "phone",
    "telefone",
    "pin",
    "pin_hash",
    "password",
    "token",
    "bootstrap_code",
    "access_token",
    "refresh_token",
    "phone_sha256",
    "cpf",
    "rg",
}


def mask_phone(value: str | None) -> str:
    """Mascara telefone no servidor: só os 4 últimos dígitos sobrevivem."""
    digits = "".join(ch for ch in (value or "") if ch.isdigit())
    if len(digits) < 4:
        return "Telefone protegido"
    return f"•• •••••-{digits[-4:]}"


def redact_phone_numbers(text: str | None, known_phone: str | None = None) -> str:
    """Remove telefones de texto livre (resumo/notas) antes de sair da API.

    Cobre número completo, com DDD e celular solto de 9 dígitos sem DDD —
    mascarar só o campo `whatsapp` vazaria o número por `summary_text`/`notes`.
    """
    result = text or ""
    if known_phone and known_phone.strip():
        result = result.replace(known_phone.strip(), mask_phone(known_phone))

    def _replace(match: re.Match[str]) -> str:
        return mask_phone(match.group(0))

    return _PHONE_CANDIDATE.sub(_replace, result)


def sanitize_audit_changes(value):
    """Limpa recursivamente o payload de auditoria.

    Remove chaves sensíveis (hash de telefone, PIN, token) e redige
    telefones em qualquer string — auditoria geral nunca vira depósito de PII.
    `whatsapp_masked` é permitido (já mascarado).
    """
    if isinstance(value, dict):
        return {
            key: sanitize_audit_changes(item)
            for key, item in value.items()
            if str(key).lower() not in _SENSITIVE_KEYS
        }
    if isinstance(value, (list, tuple)):
        return [sanitize_audit_changes(item) for item in value]
    if isinstance(value, str):
        return redact_phone_numbers(value)
    return value


def sanitize_spreadsheet_cell(value):
    """Neutraliza CSV/formula injection em exportações CSV/XLSX.

    Célula de texto começando com =, +, -, @, tab/CR ou |/% pode virar
    fórmula ao abrir no Excel/Sheets; prefixo `'` força texto.
    """
    if isinstance(value, str) and value:
        stripped = value.lstrip(" \t\r\n")
        if stripped[:1] in {"=", "+", "-", "@", "|", "%"}:
            return "'" + value
    return value


def sanitize_spreadsheet_row(row):
    return [sanitize_spreadsheet_cell(cell) for cell in row]
