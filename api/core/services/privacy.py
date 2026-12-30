from __future__ import annotations

import re
import unicodedata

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

_EMAIL = re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b")
_CPF = re.compile(r"(?<!\d)\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}(?!\d)")
_CNPJ = re.compile(r"(?<!\d)\d{2}[.\s]?\d{3}[.\s]?\d{3}[/\s]?\d{4}[-\s]?\d{2}(?!\d)")
# gclid/identificador de clique longo em texto livre (ex.: gclid=AbC...).
_GCLID_LABELED = re.compile(r"(?i)\bgclid\s*[:=]\s*[A-Za-z0-9_\-]{8,}")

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
    "gclid",
    "contact_name",
    "customer_name",
    "email",
    "e_mail",
    "lat",
    "lng",
    "latitude",
    "longitude",
    "start_lat",
    "start_lng",
    "end_lat",
    "end_lng",
    "gps_lat",
    "gps_lng",
    "coordinates",
    "coordenadas",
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


def mask_person_name(value: str | None) -> str:
    """Nome na lista do Gestor: primeiro nome + inicial do sobrenome."""
    parts = [p for p in (value or "").strip().split() if p]
    if not parts:
        return "Contato protegido"
    if len(parts) == 1:
        return parts[0]
    return f"{parts[0]} {parts[-1][0].upper()}."


def mask_click_id(value: str | None) -> str:
    """gclid na tela: só prefixo curto; completo só na exportação Ads."""
    v = (value or "").strip()
    if not v:
        return ""
    return f"{v[:6]}…" if len(v) > 6 else "…"


def redact_pii(text: str | None, known_phone: str | None = None, known_name: str | None = None) -> str:
    """Redação central: telefone, e-mail, CPF, CNPJ e gclid rotulado.

    Nome conhecido do lead também sai do texto livre (resumo/notas):
    a lista mostra só primeiro nome + inicial.
    """
    result = redact_phone_numbers(text, known_phone)
    if known_name and known_name.strip() and len(known_name.strip()) > 2:
        masked = mask_person_name(known_name)
        parts = re.findall(r"[A-Za-zÀ-ÿ]+", known_name)

        def _fold(token: str) -> str:
            return "".join(
                c for c in unicodedata.normalize("NFKD", token.lower())
                if not unicodedata.combining(c)
            )

        known_tokens = {_fold(part) for part in parts if part}
        if len(known_tokens) >= 2:
            # Varredura de tokens: qualquer sequência de >=2 tokens do nome
            # conhecido, em qualquer ordem/subconjunto, separada por espaço
            # ou separador simples, vira a máscara (sem enumeração combinatória).
            matches = list(re.finditer(r"[A-Za-zÀ-ÿ]+", result))
            spans = []
            i = 0
            while i < len(matches):
                if _fold(matches[i].group(0)) not in known_tokens:
                    i += 1
                    continue
                j = i
                while j + 1 < len(matches):
                    sep = result[matches[j].end():matches[j + 1].start()]
                    if not re.fullmatch(r"[\s\-_,+/.]+", sep):
                        break
                    if _fold(matches[j + 1].group(0)) not in known_tokens:
                        break
                    j += 1
                if j > i:
                    spans.append((matches[i].start(), matches[j].end()))
                    i = j + 1
                else:
                    i += 1
            for start, end in reversed(spans):
                result = result[:start] + masked + result[end:]
    # Nome rotulado em texto livre de auditoria/notas (sem known_name).
    result = re.sub(
        r"(?i)\b(nome|contato|cliente)\s*[:=]\s*[A-ZÀ-Ý][\wÀ-ÿ]+(?:\s+[A-ZÀ-Ý][\wÀ-ÿ]+){1,3}",
        r"\1: nome protegido",
        result,
    )
    result = _EMAIL.sub("e-mail protegido", result)
    result = _CNPJ.sub("CNPJ protegido", result)
    result = _CPF.sub("CPF protegido", result)
    result = _GCLID_LABELED.sub("gclid protegido", result)
    return result


def sanitize_audit_changes(value):
    """Limpa recursivamente o payload de auditoria.

    Remove chaves sensíveis (hash de telefone, PIN, token) e redige
    telefone/e-mail/CPF/CNPJ/gclid em qualquer string — auditoria nunca vira depósito de PII.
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
        return redact_pii(value)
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
