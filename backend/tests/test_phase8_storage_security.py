"""Targeted security and persistent private document storage tests."""

from unittest.mock import MagicMock, patch

from app.services.storage_backend import (
    SupabaseStorageBackend,
    is_persistent_storage_configured,
)


def _register_and_token(client, email: str, name: str) -> str:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "full_name": name,
            "role": "candidate",
            "country_iso": "IN",
        },
    )
    assert res.status_code == 201
    return res.json()["access_token"]


def test_local_storage_upload_download_cross_account_block_and_delete(client):
    tok1 = _register_and_token(client, "storage_owner@example.com", "Owner One")
    tok2 = _register_and_token(client, "storage_other@example.com", "Other User")

    pdf_bytes = b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF"
    up = client.post(
        "/api/v1/trust/credentials/upload",
        headers={"Authorization": f"Bearer {tok1}"},
        data={"title": "RN License", "credential_type": "License"},
        files={"file": ("license.pdf", pdf_bytes, "application/pdf")},
    )
    assert up.status_code == 201
    cred_id = up.json()["id"]

    # Owner can download and verify integrity
    dl_ok = client.get(
        f"/api/v1/trust/credentials/{cred_id}/download",
        headers={"Authorization": f"Bearer {tok1}"},
    )
    assert dl_ok.status_code == 200
    assert dl_ok.content == pdf_bytes

    # Cross-account download, integrity check, and delete are blocked (403)
    assert (
        client.get(
            f"/api/v1/trust/credentials/{cred_id}/download",
            headers={"Authorization": f"Bearer {tok2}"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/trust/credentials/{cred_id}/integrity",
            headers={"Authorization": f"Bearer {tok2}"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/v1/trust/credentials/{cred_id}",
            headers={"Authorization": f"Bearer {tok2}"},
        ).status_code
        == 403
    )

    # Owner can delete cleanly
    del_res = client.delete(
        f"/api/v1/trust/credentials/{cred_id}",
        headers={"Authorization": f"Bearer {tok1}"},
    )
    assert del_res.status_code == 200
    assert (
        client.get(
            f"/api/v1/trust/credentials/{cred_id}/download",
            headers={"Authorization": f"Bearer {tok1}"},
        ).status_code
        == 404
    )

    client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok1}"})
    client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok2}"})


def test_production_fail_closed_when_supabase_storage_unconfigured(client, monkeypatch):
    from app.core.config import get_settings

    tok = _register_and_token(client, "prod_storage_gate@example.com", "Gate Tester")
    s = get_settings()
    monkeypatch.setattr(s, "APP_ENV", "production")
    monkeypatch.setattr(s, "SUPABASE_URL", "")
    monkeypatch.setattr(s, "SUPABASE_SERVICE_ROLE_KEY", "")

    assert is_persistent_storage_configured() is False
    up = client.post(
        "/api/v1/trust/credentials/upload",
        headers={"Authorization": f"Bearer {tok}"},
        data={"title": "RN License", "credential_type": "License"},
        files={"file": ("license.pdf", b"%PDF-1.4\n%%EOF", "application/pdf")},
    )
    assert up.status_code == 503
    assert "persistent private storage" in up.json()["detail"].lower()

    monkeypatch.setattr(s, "APP_ENV", "development")
    client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok}"})


def test_supabase_storage_backend_mocked_operations():
    backend = SupabaseStorageBackend(
        supabase_url="https://xyz.supabase.co",
        service_role_key="sb_secret_mock_key",
        bucket="carebridge-credentials",
    )
    mock_post = MagicMock(status_code=200)
    mock_get = MagicMock(status_code=200, content=b"%PDF-1.4\n%%EOF")
    mock_del = MagicMock(status_code=200)

    with patch("app.services.storage_backend.httpx.Client") as mock_client_cls:
        inst = mock_client_cls.return_value.__enter__.return_value
        inst.post.return_value = mock_post
        inst.get.return_value = mock_get
        inst.delete.return_value = mock_del

        ref = backend.put_object("abc.pdf", b"%PDF-1.4\n%%EOF", "application/pdf")
        assert ref == "supabase://carebridge-credentials/abc.pdf"
        assert inst.post.call_args.kwargs["headers"]["Authorization"] == "Bearer sb_secret_mock_key"

        data = backend.get_object(ref)
        assert data == b"%PDF-1.4\n%%EOF"

        backend.delete_object(ref)
        assert inst.delete.called


def test_supabase_bucket_enforces_pdf_only(client, monkeypatch):
    from app.core.config import get_settings

    tok = _register_and_token(client, "pdf_only_sb@example.com", "PDF Tester")
    s = get_settings()
    monkeypatch.setattr(s, "STORAGE_BACKEND", "supabase")
    monkeypatch.setattr(s, "SUPABASE_URL", "https://xyz.supabase.co")
    monkeypatch.setattr(s, "SUPABASE_SERVICE_ROLE_KEY", "sb_secret_mock_key")
    monkeypatch.setattr(s, "SUPABASE_STORAGE_BUCKET", "carebridge-credentials")

    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
    res = client.post(
        "/api/v1/trust/credentials/upload",
        headers={"Authorization": f"Bearer {tok}"},
        data={"title": "PNG Image", "credential_type": "License"},
        files={"file": ("scan.png", png_bytes, "image/png")},
    )
    assert res.status_code == 400
    assert "carebridge-credentials" in res.json()["detail"]

    monkeypatch.setattr(s, "STORAGE_BACKEND", "auto")
    monkeypatch.setattr(s, "SUPABASE_URL", "")
    monkeypatch.setattr(s, "SUPABASE_SERVICE_ROLE_KEY", "")
    client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok}"})
