import hashlib
import uuid
from pathlib import Path
from typing import Dict, Tuple

from fastapi import HTTPException, status

from app.core.config import get_settings
from app.services.storage_backend import SupabaseStorageBackend, get_storage_backend

ALLOWED_MIME_SIGNATURES: Dict[str, Tuple[str, ...]] = {
    ".pdf": ("application/pdf",),
    ".png": ("image/png",),
    ".jpg": ("image/jpeg",),
    ".jpeg": ("image/jpeg",),
}

CREDENTIAL_STATUSES = {
    "Submitted",
    "Pending review",
    "Additional evidence requested",
    "Reviewed",
    "Externally verified",
    "Rejected",
}


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _matches_magic_bytes(ext: str, data: bytes) -> bool:
    if ext == ".pdf":
        return data.lstrip().startswith(b"%PDF-")
    if ext == ".png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if ext in {".jpg", ".jpeg"}:
        return data.startswith(b"\xff\xd8\xff")
    return False


def save_credential_file(raw_bytes: bytes, original_filename: str, content_type: str) -> Dict[str, object]:
    """
    Validate credential upload (extension, magic bytes, size), store under a UUID path
    inside upload_dir (preventing path traversal), and compute SHA-256 integrity hash.
    """
    settings = get_settings()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    safe_orig = Path(original_filename or "credential").name
    ext = Path(safe_orig).suffix.lower()

    if ext not in ALLOWED_MIME_SIGNATURES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported credential file type. Allowed formats: PDF, PNG, JPG, JPEG.",
        )
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(raw_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit.",
        )
    if not _matches_magic_bytes(ext, raw_bytes):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content signature does not match declared file extension.",
        )

    storage = get_storage_backend()
    if isinstance(storage, SupabaseStorageBackend) and ext != ".pdf":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Supabase private bucket 'carebridge-credentials' accepts PDF files only (max 10 MB).",
        )

    sha256 = compute_sha256(raw_bytes)
    unique_name = f"{uuid.uuid4().hex}{ext}"
    mime = content_type if content_type in ALLOWED_MIME_SIGNATURES[ext] else ALLOWED_MIME_SIGNATURES[ext][0]
    stored_ref = storage.put_object(unique_name, raw_bytes, mime)

    return {
        "original_filename": safe_orig,
        "stored_path": stored_ref,
        "mime_type": mime,
        "file_size_bytes": len(raw_bytes),
        "sha256_hash": sha256,
    }


def read_credential_file(stored_path: str) -> bytes:
    """Read raw credential bytes from the active storage backend."""
    return get_storage_backend().get_object(stored_path)


def delete_credential_file(stored_path: str) -> None:
    """Delete a credential object from the active storage backend."""
    get_storage_backend().delete_object(stored_path)


def verify_stored_file_integrity(stored_path: str, expected_sha256: str) -> Dict[str, object]:
    """
    Verify stored file bytes match the recorded SHA-256 hash.
    Note: SHA-256 establishes file integrity since upload ONLY, not credential authenticity.
    """
    try:
        raw_bytes = get_storage_backend().get_object(stored_path)
    except FileNotFoundError:
        return {
            "file_present": False,
            "integrity_intact": False,
            "recorded_sha256": expected_sha256,
            "current_sha256": None,
            "notice": "Stored file is missing from vault.",
        }
    current_hash = compute_sha256(raw_bytes)
    intact = current_hash == expected_sha256
    return {
        "file_present": True,
        "integrity_intact": intact,
        "recorded_sha256": expected_sha256,
        "current_sha256": current_hash,
        "notice": (
            "SHA-256 matches upload timestamp — file has not been modified. "
            "Integrity verification does NOT establish external issuing-authority authenticity."
            if intact
            else "ALERT: Current file SHA-256 differs from upload hash — possible file tampering or corruption!"
        ),
    }
