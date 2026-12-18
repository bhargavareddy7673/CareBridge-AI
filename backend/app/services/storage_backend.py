from abc import ABC, abstractmethod
from pathlib import Path
import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings


class StorageBackend(ABC):
    """Abstract private object storage backend for credential documents."""

    @abstractmethod
    def put_object(self, object_key: str, data: bytes, content_type: str) -> str:
        """Persist bytes under object_key and return a backend storage reference."""

    @abstractmethod
    def get_object(self, stored_ref: str) -> bytes:
        """Retrieve raw bytes for a stored reference, raising FileNotFoundError if absent."""

    @abstractmethod
    def delete_object(self, stored_ref: str) -> None:
        """Delete a stored object if present."""


class LocalStorageBackend(StorageBackend):
    """Local filesystem storage for development environments."""

    def __init__(self, base_dir: Path):
        self.base_dir = base_dir.resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _resolve_safe(self, object_key: str) -> Path:
        safe_name = Path(object_key).name
        target = (self.base_dir / safe_name).resolve()
        if not str(target).startswith(str(self.base_dir)):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid storage path.")
        return target

    def put_object(self, object_key: str, data: bytes, content_type: str) -> str:
        target = self._resolve_safe(object_key)
        target.write_bytes(data)
        return str(target)

    def get_object(self, stored_ref: str) -> bytes:
        p = Path(stored_ref)
        if not p.is_absolute():
            p = self._resolve_safe(stored_ref)
        else:
            p = p.resolve()
            if not str(p).startswith(str(self.base_dir)):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid storage path.")
        if not p.exists() or not p.is_file():
            raise FileNotFoundError("Stored file is missing from vault.")
        return p.read_bytes()

    def delete_object(self, stored_ref: str) -> None:
        p = Path(stored_ref)
        if p.exists() and p.is_file():
            p.unlink(missing_ok=True)


class SupabaseStorageBackend(StorageBackend):
    """Supabase Private Storage REST backend using service-role credentials strictly server-side."""

    def __init__(self, supabase_url: str, service_role_key: str, bucket: str, timeout: float = 15.0):
        self.base_url = supabase_url.rstrip("/")
        self.service_role_key = service_role_key
        self.bucket = bucket.strip("/")
        self.timeout = timeout

    def _headers(self, content_type: str | None = None) -> dict[str, str]:
        h = {
            "Authorization": f"Bearer {self.service_role_key}",
            "apikey": self.service_role_key,
        }
        if content_type:
            h["Content-Type"] = content_type
        return h

    def _object_url(self, object_key: str) -> str:
        clean_key = object_key.lstrip("/")
        if clean_key.startswith("supabase://"):
            _, _, rest = clean_key.partition("supabase://")
            _, _, clean_key = rest.partition("/")
        return f"{self.base_url}/storage/v1/object/{self.bucket}/{clean_key}"

    def put_object(self, object_key: str, data: bytes, content_type: str) -> str:
        clean_key = object_key.lstrip("/")
        url = self._object_url(clean_key)
        with httpx.Client(timeout=self.timeout) as client:
            resp = client.post(url, content=data, headers={**self._headers(content_type), "x-upsert": "true"})
        if resp.status_code not in (200, 201):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unable to persist document to private cloud storage.",
            )
        return f"supabase://{self.bucket}/{clean_key}"

    def get_object(self, stored_ref: str) -> bytes:
        url = self._object_url(stored_ref)
        with httpx.Client(timeout=self.timeout) as client:
            resp = client.get(url, headers=self._headers())
        if resp.status_code == 404:
            raise FileNotFoundError("Stored file is missing from cloud vault.")
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unable to retrieve document from private cloud storage.",
            )
        return resp.content

    def delete_object(self, stored_ref: str) -> None:
        url = self._object_url(stored_ref)
        with httpx.Client(timeout=self.timeout) as client:
            client.delete(url, headers=self._headers())


def is_persistent_storage_configured() -> bool:
    """Fail-closed check: production requires configured Supabase private storage."""
    settings = get_settings()
    has_supabase = bool(settings.SUPABASE_URL.strip() and settings.effective_supabase_key)
    if settings.is_production:
        return settings.STORAGE_BACKEND.strip().lower() in {"auto", "supabase"} and has_supabase
    if settings.STORAGE_BACKEND.strip().lower() == "supabase":
        return has_supabase
    return True


def get_storage_backend() -> StorageBackend:
    """Return the active StorageBackend based on environment and fail-closed production rules."""
    settings = get_settings()
    mode = settings.STORAGE_BACKEND.strip().lower()
    has_supabase = bool(settings.SUPABASE_URL.strip() and settings.effective_supabase_key)

    if settings.is_production:
        if mode in {"auto", "supabase"} and has_supabase:
            return SupabaseStorageBackend(
                settings.SUPABASE_URL,
                settings.effective_supabase_key,
                settings.SUPABASE_STORAGE_BUCKET,
            )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Private document uploads are disabled until persistent private storage is configured.",
        )

    if mode == "supabase" and has_supabase:
        return SupabaseStorageBackend(
            settings.SUPABASE_URL,
            settings.effective_supabase_key,
            settings.SUPABASE_STORAGE_BUCKET,
        )
    return LocalStorageBackend(settings.upload_path)
