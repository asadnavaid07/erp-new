"""Private Buying files, separate from the employee cash attachment directory."""
import hashlib
import os
import re
import tempfile
from pathlib import Path
from uuid import uuid4

from app.services.file_storage import FILE_TYPES, InvoiceStorageError, safe_original_filename

STORAGE_ROOT = Path(os.getenv("BUYING_ATTACHMENT_DIR", str(Path(__file__).resolve().parents[2] / "private_buying_uploads"))).expanduser().resolve()
MAX_BYTES = 10 * 1024 * 1024


async def store(chunks, filename, content_type):
    content_type = content_type.split(";", 1)[0].strip().lower()
    if content_type not in FILE_TYPES:
        raise InvoiceStorageError(415, "Supporting files must be PDF, JPEG, or PNG")
    filename = safe_original_filename(filename)
    extension, signature = FILE_TYPES[content_type]
    if Path(filename).suffix.lower() not in ([".jpg", ".jpeg"] if extension == ".jpg" else [extension]):
        raise InvoiceStorageError(415, "Filename extension does not match the file type")
    STORAGE_ROOT.mkdir(parents=True, exist_ok=True)
    temp_path = None
    total, prefix, digest = 0, bytearray(), hashlib.sha256()
    try:
        with tempfile.NamedTemporaryFile(dir=STORAGE_ROOT, prefix=".upload-", delete=False) as out:
            temp_path = Path(out.name)
            async for chunk in chunks:
                total += len(chunk)
                if total > MAX_BYTES:
                    raise InvoiceStorageError(413, "Supporting files must be 10 MiB or smaller")
                if len(prefix) < len(signature):
                    prefix.extend(chunk[:len(signature)-len(prefix)])
                digest.update(chunk)
                out.write(chunk)
        if not total or not bytes(prefix).startswith(signature):
            raise InvoiceStorageError(415, "File content does not match its declared type")
        key = uuid4().hex + extension
        os.replace(temp_path, STORAGE_ROOT / key)
        temp_path = None
        return dict(filename=filename, storage_key=key, content_type=content_type, size=total, sha256=digest.hexdigest())
    finally:
        if temp_path:
            temp_path.unlink(missing_ok=True)


def resolve(key):
    if not re.fullmatch(r"[a-f0-9]{32}\.(pdf|jpg|png)", key):
        raise FileNotFoundError()
    path = (STORAGE_ROOT / key).resolve()
    if STORAGE_ROOT not in path.parents or not path.is_file():
        raise FileNotFoundError()
    return path


def discard(key):
    try:
        resolve(key).unlink(missing_ok=True)
    except FileNotFoundError:
        pass
