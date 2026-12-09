import json
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.models.ethics_fraud import AuditLog


def record_audit_log(
    db: Session,
    action: str,
    resource_type: str,
    resource_id: str = "",
    user_id: Optional[int] = None,
    details: Optional[Dict[str, Any]] = None,
    ip_address: str = "local",
) -> AuditLog:
    """Persist an immutable audit log entry for security and compliance tracking."""
    entry = AuditLog(
        user_id=user_id,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id),
        details_json=json.dumps(details or {}),
        ip_address=ip_address,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry
