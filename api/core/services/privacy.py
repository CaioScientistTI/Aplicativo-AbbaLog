from __future__ import annotations

import re

_PHONE_CANDIDATE = re.compile(r"(?:\+?55[\s().-]*)?(?:\(?\d{2}\)?[\s.-]*)?9?\d{4}[\s.-]?\d{4}")


def mask_phone(value: str | None) -> str:
    """Mascara telefone no servidor: só os 4 últimos dígitos sobrevivem."""
    digits = "".join(ch for ch in (value or "") if ch.isdigit())
    if len(digits) < 4:
        return "Telefone protegido"
    return f"•• •••••-{digits[-4:]}"


def redact_phone_numbers(text: str | None, known_phone: str | None = None) -> str:
    """Remove telefones de texto livre (resumo/notas) antes de sair da API.

    O resumo da cotação guiada embute o WhatsApp do lead; mascarar só o
    campo `whatsapp` vazaria o número por `summary_text`/`notes`.
    """
    result = text or ""
    if known_phone and known_phone.strip():
        result = result.replace(known_phone.strip(), mask_phone(known_phone))
    known_digits = "".join(ch for ch in (known_phone or "") if ch.isdigit())

    def _replace(match: re.Match[str]) -> str:
        digits = "".join(ch for ch in match.group(0) if ch.isdigit())
        if len(digits) < 10:
            return match.group(0)
        if known_digits and digits.endswith(known_digits[-10:]):
            return mask_phone(match.group(0))
        return mask_phone(match.group(0))

    return _PHONE_CANDIDATE.sub(_replace, result)
