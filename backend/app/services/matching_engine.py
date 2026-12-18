import hashlib
import os
import threading
import re
import time
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.core.config import get_settings
from app.services.eligibility_engine import evaluate_job_eligibility

os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")

_EMBED_MODEL = None
_MODEL_LOCK = threading.Lock()
_VECTOR_CACHE: Dict[str, np.ndarray] = {}
_CACHE_LOCK = threading.Lock()


_CLINICAL_SYNONYMS = {
    r"\bicu\b": "icu intensive care critical care",
    r"\bintensive care\b": "intensive care icu critical care",
    r"\bcritical care\b": "critical care icu intensive care",
    r"\bhaemodialysis\b": "haemodialysis hemodialysis dialysis renal",
    r"\bhemodialysis\b": "hemodialysis haemodialysis dialysis renal",
    r"\ba&e\b": "emergency department er acute care",
    r"\bemergency room\b": "emergency department er acute care",
    r"\bperioperative\b": "perioperative operating theatre surgical",
    r"\boperating theatre\b": "operating theatre perioperative surgical",
    r"\bnicu\b": "nicu neonatal intensive care",
    r"\bpaediatric\b": "paediatric pediatric",
    r"\bpediatric\b": "pediatric paediatric",
}
_NEGATION_RE = re.compile(r"\b(?:no|without|lacks?|never)\s+(?:[a-z]+\s+){0,2}(?:experience|background|training)\b", re.I)


def normalize_clinical_text(text: str) -> str:
    """Normalize UK/US clinical spelling, abbreviations, and strip simple negative-experience clauses."""
    cleaned = _NEGATION_RE.sub(" ", text or "")
    lowered = cleaned.lower()
    for pat, repl in _CLINICAL_SYNONYMS.items():
        lowered = re.sub(pat, repl, lowered)
    return lowered


def get_embedding_model():
    """Load sentence-transformers/all-MiniLM-L6-v2 on CPU thread-safely with offline cache fallback."""
    global _EMBED_MODEL
    if _EMBED_MODEL is None:
        with _MODEL_LOCK:
            if _EMBED_MODEL is None:
                from sentence_transformers import SentenceTransformer

                settings = get_settings()
                try:
                    _EMBED_MODEL = SentenceTransformer(
                        settings.EMBEDDING_MODEL_NAME,
                        device="cpu",
                        token=False,
                        local_files_only=True,
                    )
                except Exception:
                    _EMBED_MODEL = SentenceTransformer(
                        settings.EMBEDDING_MODEL_NAME,
                        device="cpu",
                        token=False,
                    )
    return _EMBED_MODEL


def build_candidate_text(state: Dict[str, Any]) -> str:
    skills = ", ".join(state.get("skills", []) or state.get("technical_skills", []))
    quals = ", ".join(q.get("degree_title", "") for q in state.get("qualifications", []))
    certs = ", ".join(state.get("certifications", []))
    prof = state.get("profession") or "Unknown / Pending Confirmation"
    spec = state.get("specialization") or "Not specified"
    yrs = state.get("years_experience")
    exp_txt = f"{yrs} years" if yrs is not None else "Not specified"
    return (
        f"Profession: {prof}. "
        f"Specialization: {spec}. "
        f"Experience: {exp_txt}. "
        f"Qualifications: {quals}. "
        f"Skills: {skills}. "
        f"Certifications: {certs}. "
        f"Summary: {state.get('summary', '')}"
    ).strip()


def build_job_text(job: Dict[str, Any]) -> str:
    reqs = ", ".join(job.get("desired_skills", []))
    return (
        f"Title: {job.get('title', '')}. "
        f"Specialty: {job.get('specialty', '')}. "
        f"Country: {job.get('country_name', job.get('country_iso', ''))}. "
        f"Jurisdiction: {job.get('jurisdiction_code', '')}. "
        f"Minimum Experience: {job.get('min_experience_years', 0)} years. "
        f"Required Language: {job.get('required_language', '')}. "
        f"Required License: {job.get('required_license', '')}. "
        f"Desired Skills: {reqs}. "
        f"Description: {job.get('description', '')}"
    ).strip()


def encode_texts(texts: List[str]) -> np.ndarray:
    model = get_embedding_model()
    vecs = model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
    return np.asarray(vecs, dtype=np.float32)


def encode_texts_cached(texts: List[str]) -> np.ndarray:
    """Encode texts while reusing cached normalized vectors thread-safely."""
    if not texts:
        return np.zeros((0, 384), dtype=np.float32)
    keys = [hashlib.sha256(t.encode("utf-8")).hexdigest() for t in texts]
    with _CACHE_LOCK:
        missing_indices = [i for i, k in enumerate(keys) if k not in _VECTOR_CACHE]
    if missing_indices:
        missing_texts = [texts[i] for i in missing_indices]
        new_vecs = encode_texts(missing_texts)
        with _CACHE_LOCK:
            for idx, vec in zip(missing_indices, new_vecs):
                if len(_VECTOR_CACHE) < 2000:
                    _VECTOR_CACHE[keys[idx]] = vec
                _VECTOR_CACHE.setdefault(keys[idx], vec)
    with _CACHE_LOCK:
        return np.stack([_VECTOR_CACHE[k] for k in keys])


def compute_tfidf_similarities(query_text: str, doc_texts: List[str]) -> List[float]:
    if not doc_texts:
        return []
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), stop_words="english")
    matrix = vectorizer.fit_transform([query_text] + doc_texts)
    sims = cosine_similarity(matrix[0:1], matrix[1:])[0]
    return [float(max(0.0, min(1.0, s))) for s in sims]


def match_candidate_to_jobs(
    candidate_state: Dict[str, Any],
    jobs: List[Dict[str, Any]],
    include_tfidf: bool = True,
) -> Tuple[List[Dict[str, Any]], Dict[str, float]]:
    """
    Hybrid AI job matcher:
    1. Computes Sentence Transformer cosine similarity (all-MiniLM-L6-v2).
    2. Computes TF-IDF baseline similarity for transparent experimental comparison.
    3. Evaluates deterministic mandatory regulatory eligibility separately.
    4. Never allows semantic similarity to override missing statutory licensing.
    """
    if not jobs:
        return [], {"semantic_ms": 0.0, "tfidf_ms": 0.0}

    cand_text = normalize_clinical_text(build_candidate_text(candidate_state))
    job_texts = [normalize_clinical_text(build_job_text(j)) for j in jobs]

    t0 = time.perf_counter()
    cand_vec = encode_texts([cand_text])[0]
    job_vecs = encode_texts_cached(job_texts)
    sem_scores = [float(max(0.0, min(1.0, float(np.dot(cand_vec, jv))))) for jv in job_vecs]
    sem_ms = (time.perf_counter() - t0) * 1000.0

    tfidf_scores = [0.0] * len(jobs)
    tfidf_ms = 0.0
    if include_tfidf:
        t1 = time.perf_counter()
        tfidf_scores = compute_tfidf_similarities(cand_text, job_texts)
        tfidf_ms = (time.perf_counter() - t1) * 1000.0

    cand_skills_lower = {s.lower(): s for s in candidate_state.get("skills", [])}
    preferred_countries = set(candidate_state.get("preferred_countries", []))

    results: List[Dict[str, Any]] = []
    for idx, job in enumerate(jobs):
        sem = round(sem_scores[idx], 4)
        tfidf = round(tfidf_scores[idx], 4)

        job_skills = job.get("desired_skills", [])
        # Also detect skill keywords directly in job description if desired_skills is short
        matched_skills: List[str] = []
        missing_skills: List[str] = []
        for sk in job_skills:
            if sk.lower() in cand_skills_lower:
                matched_skills.append(sk)
            else:
                missing_skills.append(sk)

        desc_lower = normalize_clinical_text(job.get("description", "") + " " + job.get("specialty", ""))
        for sk_lower, sk_orig in cand_skills_lower.items():
            key_token = sk_lower.split("&")[0].strip()
            if len(key_token) > 4 and key_token in desc_lower and sk_orig not in matched_skills:
                matched_skills.append(sk_orig)

        skill_denom = max(len(job_skills), len(cand_skills_lower), 1)
        skill_overlap = min(1.0, len(matched_skills) / skill_denom)
        hybrid = round(0.55 * sem + 0.25 * tfidf + 0.20 * skill_overlap, 4)

        elig = evaluate_job_eligibility(candidate_state, job)
        elig_status = elig["eligibility_status"]
        cand_prof = (candidate_state.get("profession") or "").strip() or "Unknown / Pending Confirmation"
        is_cand_nurse = cand_prof == "Registered Nurse" or "profession" not in candidate_state

        if elig_status == "ELIGIBLE":
            tier = "Eligible & Strong Fit" if sem >= 0.55 else "Eligible — Moderate Semantic Fit"
        elif elig_status == "PARTIALLY_ELIGIBLE_PENDING":
            tier = (
                "High Semantic Fit — Pending Mandatory Licensing"
                if sem >= 0.50
                else "Pending Mandatory Requirements"
            )
        elif elig_status == "ASSESSMENT_UNAVAILABLE":
            tier = f"General Discovery Only — Personalised assessment covers Registered Nurses ({cand_prof})"
        elif elig_status == "UNKNOWN":
            tier = "Regulatory Status Requires Verification"
        else:
            tier = "Ineligible — Missing Baseline Credentials"

        reasons: List[str] = []
        if is_cand_nurse and matched_skills:
            reasons.append(f"Matched clinical skills ({len(matched_skills)}): {', '.join(matched_skills[:4])}.")
        if is_cand_nurse and job.get("country_iso") in preferred_countries:
            reasons.append(f"Aligns with candidate preferred destination ({job.get('country_iso')}).")
        raw_cand_exp = candidate_state.get("years_experience")
        req_exp = float(job.get("min_experience_years") or 0.0)
        if not is_cand_nurse:
            reasons.append(
                f"General vacancy preview only: your current profile ({cand_prof}) is outside the validated Registered Nurse licensing workflow."
            )
        elif raw_cand_exp is None:
            if req_exp > 0:
                reasons.append(f"Experience not yet specified in profile (job requests {req_exp:.1f} yrs).")
        else:
            cand_exp = float(raw_cand_exp)
            if cand_exp >= req_exp:
                reasons.append(f"Experience satisfies minimum threshold ({cand_exp:.1f} yrs vs {req_exp:.1f} yrs).")
            else:
                reasons.append(f"Experience gap: {cand_exp:.1f} yrs vs {req_exp:.1f} yrs required.")

        if elig_status != "ELIGIBLE" and elig_status != "ASSESSMENT_UNAVAILABLE":
            reasons.append(
                f"Mandatory eligibility gate ({elig_status}): {len(elig['missing_requirements'])} regulatory/job item(s) pending; semantic score does NOT override licensing."
            )

        # Deterministic ranking priority: eligible jobs rank above pending; unsupported profiles never get nursing recommendation priority
        elig_rank_bonus = {
            "ELIGIBLE": 2.0,
            "PARTIALLY_ELIGIBLE_PENDING": 1.0,
            "UNKNOWN": 0.5,
            "INELIGIBLE": 0.0,
            "ASSESSMENT_UNAVAILABLE": -1.0,
        }[elig_status]

        results.append(
            {
                "job_id": job["id"],
                "title": job["title"],
                "display_title": job.get("display_title", job["title"]),
                "hybrid_score": hybrid,
                "organization_name": job.get("organization_name", ""),
                "facility_type": job.get("facility_type", ""),
                "country_iso": job["country_iso"],
                "country_name": job.get("country_name", ""),
                "jurisdiction_code": job.get("jurisdiction_code", ""),
                "city_region": job.get("city_region", ""),
                "professional_role": job.get("professional_role", "Registered Nurse"),
                "specialty": job.get("specialty", ""),
                "description": job.get("description", ""),
                "min_experience_years": job.get("min_experience_years", 0.0),
                "required_language": job.get("required_language", ""),
                "required_license": job.get("required_license", ""),
                "salary_range": job.get("salary_range", ""),
                "salary_band": job.get("salary_band", "unspecified"),
                "employment_type": job.get("employment_type", "Not specified"),
                "visa_sponsorship": job.get("visa_sponsorship", True),
                "relocation_support": job.get("relocation_support", False),
                "desired_skills": job.get("desired_skills", []),
                "status": job.get("status", "open"),
                "fraud_risk_level": job.get("fraud_risk_level", "low"),
                "fraud_risk_score": job.get("fraud_risk_score", 0.0),
                "is_synthetic": job.get("is_synthetic", True),
                "semantic_score": sem,
                "tfidf_baseline_score": tfidf,
                "eligibility_status": elig_status,
                "met_requirements": elig["met_requirements"],
                "missing_requirements": elig["missing_requirements"],
                "unknown_requirements": elig["unknown_requirements"],
                "matched_skills": matched_skills,
                "missing_skills": missing_skills,
                "recommendation_tier": tier,
                "reasons": reasons,
                "_sort_key": (elig_rank_bonus, sem),
            }
        )

    results.sort(key=lambda x: x["_sort_key"], reverse=True)
    for r in results:
        r.pop("_sort_key", None)

    return results, {"semantic_ms": round(sem_ms, 2), "tfidf_ms": round(tfidf_ms, 2)}
