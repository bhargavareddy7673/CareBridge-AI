from typing import Any, Dict, List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models import (
    Country,
    EthicalRecruitmentRule,
    FraudRiskIndicator,
    Jurisdiction,
    RegulatoryAuthority,
    Skill,
)

router = APIRouter(prefix="/reference", tags=["Reference Data"])


@router.get("/countries")
def list_countries(safeguard_only: bool = False, db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    q = db.query(Country)
    if safeguard_only:
        q = q.filter(Country.who_safeguard_listed.is_(True))
    countries = q.order_by(Country.name.asc()).all()
    return [
        {
            "id": c.id,
            "iso_code": c.iso_code,
            "name": c.name,
            "who_safeguard_listed": c.who_safeguard_listed,
            "who_region": c.who_region,
            "workforce_density_per_10k": c.workforce_density_per_10k,
            "uhc_index": c.uhc_index,
            "data_source_url": c.data_source_url,
            "review_date": c.review_date,
        }
        for c in countries
    ]


@router.get("/jurisdictions")
def list_jurisdictions(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    items = db.query(Jurisdiction).order_by(Jurisdiction.id.asc()).all()
    result = []
    for j in items:
        authorities = db.query(RegulatoryAuthority).filter(RegulatoryAuthority.jurisdiction_id == j.id).all()
        result.append(
            {
                "id": j.id,
                "code": j.code,
                "name": j.name,
                "country_iso": j.country.iso_code if j.country else "",
                "country_name": j.country.name if j.country else "",
                "authorities": [
                    {"code": a.code, "name": a.name, "official_url": a.official_url}
                    for a in authorities
                ],
            }
        )
    return result


@router.get("/skills")
def list_skills(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    skills = db.query(Skill).order_by(Skill.category.asc(), Skill.name.asc()).all()
    return [{"id": s.id, "name": s.name, "category": s.category} for s in skills]


@router.get("/ethical-rules")
def list_ethical_rules(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rules = db.query(EthicalRecruitmentRule).all()
    return [
        {
            "id": r.id,
            "country_code": r.country_code,
            "rule_type": r.rule_type,
            "severity": r.severity,
            "title": r.title,
            "guidance_text": r.guidance_text,
            "source_url": r.source_url,
            "review_date": r.review_date,
        }
        for r in rules
    ]


@router.get("/fraud-indicators")
def list_fraud_indicators(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    items = db.query(FraudRiskIndicator).all()
    return [
        {
            "code": f.code,
            "title": f.title,
            "description": f.description,
            "weight": f.weight,
        }
        for f in items
    ]
