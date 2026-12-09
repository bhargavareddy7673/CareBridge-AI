from typing import Any, Dict, List

import numpy as np
from sqlalchemy.orm import Session

from app.models import EthicalRecruitmentRule, RegulatoryRequirement
from app.services.matching_engine import encode_texts


SIMILARITY_THRESHOLD = 0.32

CURATED_FACTS: List[Dict[str, str]] = [
    {
        "id": "FACT_UK_FEES",
        "title": "NMC UK Registration Fees & Test of Competence",
        "authority": "Nursing and Midwifery Council (UK)",
        "jurisdiction": "UK-NMC",
        "source_url": "https://www.nmc.org.uk/registration/joining-the-register/register-nurse-midwife/trained-outside-uk/fees/",
        "review_date": "2026-12-08",
        "text": (
            "UK NMC overseas nurse registration involves four primary fees: £167 initial qualification evaluation fee, "
            "£83 for CBT Part 1 (Pearson VUE), £794 for OSCE Part 2 (10-station practical exam in the UK), and £182 final registration fee "
            "(total £1,226 excluding resits, English tests, and visas). English requirements are IELTS Academic 7.0 overall (7.0 R/L/S, 6.5 W) "
            "or OET Nursing Grade B in R/L/S and C+ in Writing."
        ),
    },
    {
        "id": "FACT_DE_ANERKENNUNG",
        "title": "Germany Nurse Recognition (Anerkennung) & B2 Language",
        "authority": "Federal/State Recognition Authorities (Anerkennung in Deutschland)",
        "jurisdiction": "DE-FED",
        "source_url": "https://www.anerkennung-in-deutschland.de/html/en/2688.php",
        "review_date": "2026-12-08",
        "text": (
            "In Germany, full nursing recognition (Pflegefachfrau / Pflegefachmann) requires professional equivalence review by the "
            "relevant state authority (Regierungspräsidium or Landesamt), CEFR B2 German proficiency (and state-specific Fachsprachenprüfung), "
            "clean conduct certificate, and medical fitness. If a deficit notice (Defizitbescheid) is issued, applicants complete either an "
            "Anpassungslehrgang (adaptation course) or Kenntnisprüfung (knowledge exam). Exact administrative fees vary by federal state (Bundesland)."
        ),
    },
    {
        "id": "FACT_UAE_PQR",
        "title": "UAE Nursing Licensing Jurisdictions (DHA, DoH, MOHAP, SHA) & DataFlow",
        "authority": "UAE Health Authorities (Unified PQR v3)",
        "jurisdiction": "AE-DHA / AE-DOH / AE-MOHAP / AE-SHA",
        "source_url": "https://www.dha.gov.ae/en",
        "review_date": "2026-12-08",
        "text": (
            "UAE nursing regulation is split by emirate jurisdiction under the Unified PQR v3 framework: DHA governs Dubai (Sheryan), "
            "DoH governs Abu Dhabi & Al Ain (TAMM), MOHAP governs Northern Emirates, and SHA governs Sharjah. Registered Nurses require a "
            "recognized BSN (>=3 years full-time), valid home-country license, Certificate of Good Standing, DataFlow Primary Source Verification (PSV), "
            "and Prometric CBT (or exemption). Unified PQR v3 waived mandatory 2-year post-grad experience for eligible fresh BSN graduates, "
            "though practice gaps over 2-3 years require remediation."
        ),
    },
    {
        "id": "FACT_WHO_SAFEGUARDS",
        "title": "WHO Health Workforce Support and Safeguards List (2023)",
        "authority": "World Health Organization (WHO)",
        "jurisdiction": "Global Ethical Safeguards",
        "source_url": "https://www.who.int/publications/i/item/9789240069787",
        "review_date": "2026-12-08",
        "text": (
            "The WHO Health Workforce Support and Safeguards List 2023 identifies 55 countries facing acute workforce shortages "
            "(<49 doctors/nurses/midwives per 10,000 and UHC index <55). Active international recruitment targeting these countries is "
            "discouraged unless backed by government-to-government agreements, but this NEVER restricts an individual healthcare worker's "
            "independent right to apply or migrate."
        ),
    },
    {
        "id": "FACT_CREDENTIAL_INTEGRITY",
        "title": "CareBridge AI Credential Integrity vs. External Verification",
        "authority": "CareBridge AI Security Architecture",
        "jurisdiction": "Platform Governance",
        "source_url": "https://www.dataflowgroup.com/verification-services/healthcare/",
        "review_date": "2026-12-08",
        "text": (
            "Uploading a credential document with SHA-256 hashing establishes file integrity (proving the document was not altered after upload), "
            "NOT official credential authenticity. External verification requires primary-source verification (such as DataFlow PSV or NMC checks) "
            "and human reviewer sign-off."
        ),
    },
]


def _build_corpus(db: Session) -> List[Dict[str, str]]:
    docs = list(CURATED_FACTS)
    for req in db.query(RegulatoryRequirement).all():
        auth_name = req.authority.name if req.authority else "Regulatory Authority"
        jur_code = req.authority.jurisdiction.code if req.authority and req.authority.jurisdiction else ""
        docs.append(
            {
                "id": f"REQ_{req.code}",
                "title": req.title,
                "authority": auth_name,
                "jurisdiction": jur_code,
                "source_url": req.source_url,
                "review_date": req.review_date,
                "text": (
                    f"{req.title} ({jur_code} — {auth_name}): {req.description} "
                    f"Official fee: {req.official_fee_display}. Status: {req.status}. {req.uncertainty_notes}"
                ),
            }
        )
    for rule in db.query(EthicalRecruitmentRule).all():
        docs.append(
            {
                "id": f"ETH_{rule.id}",
                "title": rule.title,
                "authority": "WHO / Ethical Policy",
                "jurisdiction": rule.country_code,
                "source_url": rule.source_url,
                "review_date": rule.review_date,
                "text": f"{rule.title}: {rule.guidance_text}",
            }
        )
    return docs


def answer_career_question(db: Session, question: str, top_k: int = 3) -> Dict[str, Any]:
    """
    Evidence-Grounded Career Assistant using local Sentence Transformer semantic retrieval.
    Strictly cites official sources and explicitly abstains when query falls outside verified evidence.
    """
    q_lower = question.lower()

    # Guardrail against hallucinated salary promises, visa guarantees, or unsupported countries
    unverifiable_topics = [
        ("salary", "guaranteed salary", "exact salary"),
        ("visa approval", "guarantee visa", "immigration guarantee"),
    ]
    if any(t in q_lower for t in ["guarantee", "predict", "salary", "canada", "australia", "united states", "nclex", "japan", "tokyo"]):
        return {
            "grounded": False,
            "abstained": True,
            "mode": "local_semantic_rag_abstention",
            "answer": (
                "I cannot verify that request from the CareBridge AI regulatory knowledge base. "
                "CareBridge AI currently holds verified regulatory guidance only for Registered Nurses targeting "
                "the United Kingdom (NMC), Germany (Anerkennung), and the United Arab Emirates (DHA, DoH, MOHAP, SHA), "
                "plus WHO 2023 ethical recruitment safeguards. CareBridge AI does not predict salaries or guarantee visa/employment outcomes."
            ),
            "citations": [],
            "retrieved_chunks": [],
        }

    corpus = _build_corpus(db)
    texts = [d["text"] for d in corpus]
    vecs = encode_texts([question] + texts)
    q_vec = vecs[0]
    doc_vecs = vecs[1:]

    scored = []
    for idx, doc in enumerate(corpus):
        sim = float(np.dot(q_vec, doc_vecs[idx]))
        scored.append((sim, doc))
    scored.sort(key=lambda x: x[0], reverse=True)

    relevant = [(sim, d) for sim, d in scored[: max(top_k, 4)] if sim >= SIMILARITY_THRESHOLD]

    if not relevant:
        return {
            "grounded": False,
            "abstained": True,
            "mode": "local_semantic_rag_abstention",
            "answer": (
                "Sufficient verified regulatory evidence could not be found in the CareBridge AI knowledge base to answer this question reliably. "
                "Please consult the official licensing authority portals directly (NMC UK, Anerkennung in Deutschland, DHA, DoH, or MOHAP)."
            ),
            "citations": [],
            "retrieved_chunks": [],
        }

    # Extractive synthesis directly grounded in retrieved official statements
    answer_parts = [d["text"] for _, d in relevant[:top_k]]
    citations = []
    seen_keys = set()
    for sim, d in relevant:
        key = (d["title"], d["source_url"])
        if key in seen_keys:
            continue
        seen_keys.add(key)
        citations.append(
            {
                "title": d["title"],
                "authority": d["authority"],
                "jurisdiction": d["jurisdiction"],
                "source_url": d["source_url"],
                "review_date": d["review_date"],
                "retrieval_similarity": round(sim, 4),
            }
        )

    return {
        "grounded": True,
        "abstained": False,
        "mode": "local_semantic_rag_extractive",
        "answer": " ".join(answer_parts),
        "citations": citations,
        "retrieved_chunks": [
            {"id": d["id"], "title": d["title"], "similarity": round(sim, 4), "excerpt": d["text"]}
            for sim, d in relevant
        ],
    }
