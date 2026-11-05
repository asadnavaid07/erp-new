"""Private local invoice storage; files are never mounted as static content."""

import hashlib
import os
import re
import tempfile
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import AsyncIterable


STORAGE_ROOT = Path(os.getenv(
    "CASH_ATTACHMENT_DIR",
    str(Path(__file__).resolve().parents[2] / "private_cash_uploads"),
)).expanduser().resolve()
MAX_ATTACHMENT_BYTES = int(os.getenv("CASH_ATTACHMENT_MAX_BYTES", str(10 * 1024 * 1024)))
if not 1 <= MAX_ATTACHMENT_BYTES <= 50 * 1024 * 1024:
    raise RuntimeError("CASH_ATTACHMENT_MAX_BYTES must be between 1 and 52428800")

FILE_TYPES = {
    "application/pdf": (".pdf", b"%PDF-"),
    "image/jpeg": (".jpg", b"\xff\xd8\xff"),
    "image/png": (".png", b"\x89PNG\r\n\x1a\n"),
}


class InvoiceStorageError(ValueError):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code


@dataclass(frozen=True)
class StoredInvoice:
    original_name: str
    storage_key: str
    content_type: str
    size: int
    sha256: str


def safe_original_filename(value: str) -> str:
    basename = Path(value.replace("\\", "/")).name
    cleaned = re.sub(r"[^A-Za-z0-9._ -]", "_", basename).strip(" .")
    if not cleaned or len(cleaned) > 255:
        raise InvoiceStorageError(400, "Invalid invoice filename")
    return cleaned


async def store_invoice(chunks: AsyncIterable[bytes], *, filename: str,
                        content_type: str) -> StoredInvoice:
    content_type = content_type.split(";", 1)[0].strip().lower()
    if content_type not in FILE_TYPES:
        raise InvoiceStorageError(415, "Invoices must be PDF, JPEG, or PNG files")
    safe_name = safe_original_filename(filename)
    extension, signature = FILE_TYPES[content_type]
    allowed_extension = extension == Path(safe_name).suffix.lower() or (
        extension == ".jpg" and Path(safe_name).suffix.lower() == ".jpeg"
    )
    if not allowed_extension:
        raise InvoiceStorageError(415, "Filename extension does not match the declared file type")

    STORAGE_ROOT.mkdir(parents=True, exist_ok=True)
    temp_path: Path | None = None
    total = 0
    digest = hashlib.sha256()
    prefix = bytearray()
    try:
        with tempfile.NamedTemporaryFile(mode="wb", dir=STORAGE_ROOT, prefix=".upload-", delete=False) as temp:
            temp_path = Path(temp.name)
            async for chunk in chunks:
                if not chunk:
                    continue
                total += len(chunk)
                if total > MAX_ATTACHMENT_BYTES:
                    raise InvoiceStorageError(413, "Invoice exceeds the upload size limit")
                if len(prefix) < len(signature):
                    prefix.extend(chunk[:len(signature) - len(prefix)])
                digest.update(chunk)
                temp.write(chunk)
        if total == 0 or not bytes(prefix).startswith(signature):
            raise InvoiceStorageError(415, "Invoice content does not match PDF, JPEG, or PNG")
        key = f"{uuid.uuid4().hex}{extension}"
        os.replace(temp_path, STORAGE_ROOT / key)
        temp_path = None
        return StoredInvoice(safe_name, key, content_type, total, digest.hexdigest())
    except Exception:
        if temp_path and temp_path.exists():
            temp_path.unlink()
        raise


def resolve_invoice_path(storage_key: str) -> Path:
    if not re.fullmatch(r"[a-f0-9]{32}\.(pdf|jpg|png)", storage_key):
        raise FileNotFoundError("Invoice not found")
    path = (STORAGE_ROOT / storage_key).resolve()
    if STORAGE_ROOT not in path.parents or not path.is_file():
        raise FileNotFoundError("Invoice not found")
    return path


def delete_invoice(storage_key: str) -> None:
    try:
        resolve_invoice_path(storage_key).unlink(missing_ok=True)
    except FileNotFoundError:
        pass
