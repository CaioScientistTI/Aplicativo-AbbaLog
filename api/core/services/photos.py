from __future__ import annotations

import base64
import binascii
import hashlib
import re
import uuid
from dataclasses import dataclass
from pathlib import Path

from django.conf import settings
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.models import Trip, TripPhoto

DATA_URL_RE = re.compile(
    r"^data:(image/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$",
    re.IGNORECASE,
)

MIME_TO_EXT = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}


@dataclass(frozen=True)
class DecodedPhoto:
    content_type: str
    ext: str
    raw_bytes: bytes
    size_bytes: int
    sha256_hash: str


def _matches_magic_bytes(content_type: str, data: bytes) -> bool:
    if content_type in ("image/jpeg", "image/jpg"):
        return len(data) >= 3 and data[:3] == b"\xff\xd8\xff"
    if content_type == "image/png":
        return len(data) >= 8 and data[:8] == b"\x89PNG\r\n\x1a\n"
    if content_type == "image/webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


def validate_and_decode_photo(data_url: str) -> DecodedPhoto:
    """
    Valida formato, cabecalho base64, tamanho maximo e magic bytes reais da imagem.
    Impede payloads gigantes, MIME falsificado e conteudo nao-imagem.
    """
    if not isinstance(data_url, str) or not data_url.strip():
        raise ValidationError({"image_data_url": "Imagem obrigatória."})

    match = DATA_URL_RE.match(data_url.strip())
    if not match:
        raise ValidationError(
            {
                "image_data_url": "Formato inválido. Envie imagem JPEG, PNG ou WebP codificada em base64."
            }
        )

    declared_mime = match.group(1).lower()
    canonical_mime = "image/jpeg" if declared_mime == "image/jpg" else declared_mime
    b64_payload = "".join(match.group(2).split())

    max_bytes = getattr(settings, "MAX_PHOTO_BYTES", 1_500_000)
    # Limite rapido antes de decodificar
    max_b64_len = int(max_bytes * 1.4) + 64
    if len(b64_payload) > max_b64_len:
        raise ValidationError(
            {
                "image_data_url": f"Fotografia excede o limite máximo permitido ({max_bytes // 1000} KB)."
            }
        )

    try:
        raw_bytes = base64.b64decode(b64_payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValidationError({"image_data_url": "Conteúdo base64 da fotografia está corrompido."}) from exc

    size_bytes = len(raw_bytes)
    if size_bytes == 0:
        raise ValidationError({"image_data_url": "Fotografia vazia."})
    if size_bytes > max_bytes:
        raise ValidationError(
            {
                "image_data_url": f"Fotografia excede o limite máximo de {max_bytes // 1000} KB."
            }
        )

    if not _matches_magic_bytes(canonical_mime, raw_bytes):
        raise ValidationError(
            {
                "image_data_url": "O conteúdo binário não corresponde ao tipo de imagem declarado (magic bytes inválidos)."
            }
        )

    sha256_hash = hashlib.sha256(raw_bytes).hexdigest()
    return DecodedPhoto(
        content_type=canonical_mime,
        ext=MIME_TO_EXT[canonical_mime],
        raw_bytes=raw_bytes,
        size_bytes=size_bytes,
        sha256_hash=sha256_hash,
    )


def save_trip_photo(
    *,
    trip: Trip,
    kind: str,
    image_data_url: str,
    client_sync_id: str | None = None,
    caption: str = "",
    captured_at=None,
) -> TripPhoto:
    """
    Valida e persiste a fotografia em storage privado fora da tabela relacional,
    gravando no banco apenas chave/caminho, metadados, tamanho e hash SHA-256.
    """
    decoded = validate_and_decode_photo(image_data_url)
    ts = captured_at or timezone.now()
    key = f"trips/{trip.id}/{kind.lower()}-{uuid.uuid4().hex}.{decoded.ext}"

    storage_backend = TripPhoto.StorageBackend.PRIVATE_FS
    inline_fallback = ""

    private_root = Path(getattr(settings, "PRIVATE_MEDIA_ROOT"))
    target_path = (private_root / key).resolve()
    root_resolved = private_root.resolve()
    if not str(target_path).startswith(str(root_resolved)):
        raise ValidationError({"image_data_url": "Chave de armazenamento inválida."})

    try:
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(decoded.raw_bytes)
    except OSError:
        # Fallback seguro caso o disco esteja indisponivel
        storage_backend = TripPhoto.StorageBackend.INLINE_DB
        inline_fallback = image_data_url.strip()

    return TripPhoto.objects.create(
        trip=trip,
        client_sync_id=client_sync_id,
        kind=kind,
        storage_key=key,
        storage_backend=storage_backend,
        content_type=decoded.content_type,
        size_bytes=decoded.size_bytes,
        sha256_hash=decoded.sha256_hash,
        image_data_url=inline_fallback,
        caption=(caption or "").strip()[:200],
        captured_at=ts,
    )


def read_trip_photo_bytes(photo: TripPhoto) -> tuple[bytes, str] | None:
    """Lê bytes da foto do storage privado (com protecao contra path traversal)."""
    if photo.storage_backend == TripPhoto.StorageBackend.PRIVATE_FS and photo.storage_key:
        private_root = Path(getattr(settings, "PRIVATE_MEDIA_ROOT")).resolve()
        target_path = (private_root / photo.storage_key).resolve()
        if str(target_path).startswith(str(private_root)) and target_path.is_file():
            return target_path.read_bytes(), photo.content_type or "application/octet-stream"

    if photo.image_data_url:
        decoded = validate_and_decode_photo(photo.image_data_url)
        return decoded.raw_bytes, decoded.content_type

    return None
