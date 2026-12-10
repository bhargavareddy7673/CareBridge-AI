import difflib
import re
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from app.services.matching_engine import build_job_text, encode_texts, encode_texts_cached

_INTERNAL_BOILERPLATE_RE = re.compile(
    r"Synthetic healthcare vacancy\s*#\d+\s+for\s+|"
    r"Synthetic Fraud-Test Vacancy\s*#\d+:\s*|"
    r"\[Synthetic\s*#\d+\]|"
    r"\((?:Synthetic Demo|Synthetic Unverified|Synthetic)\)|"
    r"\((?:UK-NMC|DE-FED|AE-DHA|AE-DOH|AE-MOHAP|AE-SHA)\)",
    re.IGNORECASE,
)

_STOP_WORDS = {
    "a",
    "an",
    "and",
    "at",
    "care",
    "for",
    "in",
    "job",
    "jobs",
    "of",
    "on",
    "opening",
    "openings",
    "or",
    "position",
    "positions",
    "role",
    "roles",
    "the",
    "vacancies",
    "vacancy",
    "with",
}

_NURSING_ANCHORS = {
    "nurse",
    "nurses",
    "nursing",
    "rn",
    "pflegefachkraft",
    "icu",
    "itu",
    "nicu",
    "picu",
    "telemetry",
    "perioperative",
    "med-surg",
    "medsurg",
}

_UNSUPPORTED_ROLE_TERMS: Dict[str, str] = {
    "doctor": "Doctor",
    "doctors": "Doctor",
    "physician": "Doctor",
    "physicians": "Doctor",
    "surgeon": "Doctor",
    "surgeons": "Doctor",
    "cardiologist": "Doctor",
    "pediatrician": "Doctor",
    "paediatrician": "Doctor",
    "neurologist": "Doctor",
    "dermatologist": "Doctor",
    "psychiatrist": "Doctor",
    "anesthesiologist": "Doctor",
    "anaesthetist": "Doctor",
    "obstetrician": "Doctor",
    "gynecologist": "Doctor",
    "gynaecologist": "Doctor",
    "mbbs": "Doctor",
    "md": "Doctor",
    "pharmacist": "Pharmacist",
    "pharmacists": "Pharmacist",
    "pharmacy": "Pharmacist",
    "pharmd": "Pharmacist",
    "physiotherapist": "Physiotherapist",
    "physiotherapists": "Physiotherapist",
    "physiotherapy": "Physiotherapist",
    "physio": "Physiotherapist",
    "physical therapist": "Physiotherapist",
    "lab technician": "Laboratory Technician",
    "laboratory technician": "Laboratory Technician",
    "biomedical scientist": "Laboratory Technician",
    "phlebotomist": "Laboratory Technician",
    "radiologist": "Radiology Technician",
    "radiographer": "Radiology Technician",
    "radiology technician": "Radiology Technician",
    "sonographer": "Radiology Technician",
    "dentist": "Other Allied Healthcare Professionals",
    "dental": "Other Allied Healthcare Professionals",
    "optometrist": "Other Allied Healthcare Professionals",
    "paramedic": "Other Allied Healthcare Professionals",
    "midwife": "Other Allied Healthcare Professionals",
    "midwifery": "Other Allied Healthcare Professionals",
}

_SPELLING_NORMALIZATIONS: Dict[str, str] = {
    "paediatric": "pediatric",
    "paediatrics": "pediatrics",
    "paediatrician": "pediatrician",
    "anaesthetic": "anesthetic",
    "haematology": "hematology",
    "tumour": "tumor",
    "centre": "center",
    "laboratories": "laboratory",
}

_PHRASE_SYNONYMS: List[Tuple[str, Tuple[str, ...]]] = [
    ("operating theatre", ("perioperative", "surgical")),
    ("operating theater", ("perioperative", "surgical")),
    ("operating room", ("perioperative", "surgical")),
    ("emergency department", ("emergency", "trauma")),
    ("emergency room", ("emergency", "trauma")),
    ("a&e", ("emergency", "trauma")),
    ("a & e", ("emergency", "trauma")),
    ("intensive care", ("critical care", "icu", "intensivmedizin")),
    ("critical care", ("critical care", "icu", "intensive care", "intensivmedizin")),
    ("registered nurse", ("registered nurse", "pflegefachkraft")),
    ("staff nurse", ("registered nurse", "pflegefachkraft")),
    ("general nursing", ("general medical-surgical", "medical-surgical")),
    ("med surg", ("medical-surgical", "general medical-surgical")),
    ("med-surg", ("medical-surgical", "general medical-surgical")),
    ("aged care", ("geriatric", "long-term care")),
    ("elderly care", ("geriatric", "long-term care")),
    ("united kingdom", ("united kingdom", "uk", "nhs", "london")),
    ("united arab emirates", ("united arab emirates", "dubai", "abu dhabi", "sharjah", "northern emirates")),
    ("abu dhabi", ("abu dhabi", "doh", "ae-doh")),
    ("northern emirates", ("northern emirates", "mohap", "ae-mohap")),
]

_TOKEN_EXPANSIONS: Dict[str, Tuple[str, ...]] = {
    "icu": ("critical care", "icu", "intensive care", "intensivmedizin", "mechanical ventilation"),
    "itu": ("critical care", "icu", "intensive care"),
    "intensive": ("critical care", "icu", "intensivmedizin"),
    "critical": ("critical care", "icu"),
    "er": ("emergency", "trauma", "triage"),
    "ed": ("emergency", "trauma"),
    "casualty": ("emergency", "trauma"),
    "emergency": ("emergency", "trauma", "triage"),
    "trauma": ("emergency", "trauma"),
    "rn": ("registered nurse", "pflegefachkraft"),
    "nurse": ("registered nurse", "nurse", "nursing", "pflegefachkraft"),
    "nurses": ("registered nurse", "nurse", "nursing", "pflegefachkraft"),
    "nursing": ("registered nurse", "nurse", "nursing"),
    "pflegefachkraft": ("registered nurse", "pflegefachkraft", "germany"),
    "pediatric": ("pediatric", "neonatal", "pals"),
    "pediatrics": ("pediatric", "neonatal", "pals"),
    "peds": ("pediatric", "neonatal", "pals"),
    "paeds": ("pediatric", "neonatal", "pals"),
    "nicu": ("pediatric", "neonatal"),
    "picu": ("pediatric", "neonatal", "critical care"),
    "neonatal": ("pediatric", "neonatal"),
    "child": ("pediatric", "neonatal"),
    "children": ("pediatric", "neonatal"),
    "ot": ("perioperative", "operating theatre", "operating room", "perioperative & surgical"),
    "theatre": ("perioperative", "surgical"),
    "theater": ("perioperative", "surgical"),
    "surgery": ("perioperative", "surgical"),
    "surgical": ("perioperative", "surgical"),
    "perioperative": ("perioperative", "surgical"),
    "medsurg": ("general medical-surgical", "medical-surgical"),
    "general": ("general medical-surgical", "general hospital"),
    "ward": ("general medical-surgical", "inpatient"),
    "cardiac": ("cardiac", "telemetry", "acls", "ecg"),
    "cardiology": ("cardiac", "telemetry", "acls", "ecg"),
    "telemetry": ("cardiac", "telemetry", "ecg"),
    "ccu": ("cardiac", "telemetry", "critical care"),
    "heart": ("cardiac", "telemetry", "acls"),
    "ecg": ("cardiac", "telemetry", "ecg"),
    "geriatric": ("geriatric", "long-term care"),
    "geriatrics": ("geriatric", "long-term care"),
    "elderly": ("geriatric", "long-term care"),
    "aged": ("geriatric", "long-term care"),
    "oncology": ("oncology", "infusion"),
    "cancer": ("oncology", "infusion"),
    "chemo": ("oncology", "infusion"),
    "chemotherapy": ("oncology", "infusion"),
    "infusion": ("oncology", "infusion"),
    "uk": ("united kingdom", "nhs", "london"),
    "britain": ("united kingdom", "nhs"),
    "england": ("united kingdom", "nhs"),
    "nhs": ("united kingdom", "nhs", "royal nightingale"),
    "nmc": ("united kingdom", "nmc"),
    "london": ("london", "united kingdom"),
    "de": ("germany", "berlin", "anerkennung"),
    "germany": ("germany", "berlin", "universitätsklinikum", "charite"),
    "deutschland": ("germany", "berlin"),
    "berlin": ("berlin", "germany"),
    "anerkennung": ("germany", "anerkennung"),
    "uae": ("united arab emirates", "dubai", "abu dhabi", "sharjah", "northern emirates"),
    "emirates": ("united arab emirates", "dubai", "abu dhabi", "sharjah", "northern emirates"),
    "dubai": ("dubai", "united arab emirates", "dha"),
    "dha": ("dubai", "dha"),
    "doh": ("abu dhabi", "doh"),
    "mohap": ("northern emirates", "mohap"),
    "sha": ("sharjah", "sha"),
    "sharjah": ("sharjah", "united arab emirates"),
    "bls": ("basic life support", "bls"),
    "acls": ("advanced cardiac life support", "acls"),
    "pals": ("pediatric advanced life support", "pals"),
    "abg": ("arterial blood gas", "abg"),
    "sbar": ("clinical documentation", "sbar"),
    "ehr": ("electronic health records", "ehr"),
    "iv": ("iv therapy", "medication administration"),
}

SPECIALTY_SHORT_LABELS: Dict[str, str] = {
    "Critical Care & ICU Nursing": "ICU & Critical Care",
    "Emergency & Trauma Nursing": "Emergency Care (ER)",
    "Pediatric & Neonatal Nursing": "Pediatrics",
    "General Medical-Surgical Nursing": "General & Med-Surg",
    "Perioperative Nursing": "Operating Theatre (OT)",
    "Cardiac & Telemetry Nursing": "Cardiac & Telemetry",
    "Oncology Nursing": "Oncology",
    "Geriatric Nursing": "Geriatric Care",
}


def _strip_internal_markers(text: str) -> str:
    return re.sub(r"\s{2,}", " ", _INTERNAL_BOILERPLATE_RE.sub(" ", text or "")).strip()


def _normalize_text(text: str) -> str:
    cleaned = _strip_internal_markers(text).lower()
    cleaned = cleaned.replace("a&e", "a&e ")
    for uk_term, us_term in _SPELLING_NORMALIZATIONS.items():
        cleaned = re.sub(rf"\b{re.escape(uk_term)}\b", us_term, cleaned)
    return cleaned


def _tokenize(text: str) -> List[str]:
    norm = _normalize_text(text)
    raw_tokens = re.findall(r"[a-z0-9äöüß&+-]+", norm)
    tokens: List[str] = []
    for tok in raw_tokens:
        clean_tok = tok.strip("-+")
        if clean_tok and clean_tok not in _STOP_WORDS:
            tokens.append(clean_tok)
    return tokens


def _phrase_matches(phrase: str, text: str) -> bool:
    if not phrase or not text:
        return False
    if len(phrase) <= 3 or " " not in phrase and len(phrase) <= 4:
        return bool(re.search(rf"\b{re.escape(phrase)}\b", text))
    return phrase in text


def _damerau_levenshtein(a: str, b: str) -> int:
    la, lb = len(a), len(b)
    if abs(la - lb) > 2:
        return 3
    d = [[0] * (lb + 1) for _ in range(la + 1)]
    for i in range(la + 1):
        d[i][0] = i
    for j in range(lb + 1):
        d[0][j] = j
    for i in range(1, la + 1):
        for j in range(1, lb + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(
                d[i - 1][j] + 1,
                d[i][j - 1] + 1,
                d[i - 1][j - 1] + cost,
            )
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + cost)
    return d[la][lb]


def detect_unsupported_role(query: str) -> Optional[str]:
    """Return planned role name if the user clearly asks for an unsupported profession without nursing context."""
    raw_lower = _normalize_text(query)
    if not raw_lower:
        return None
    words = set(re.findall(r"[a-z0-9+-]+", raw_lower))
    if words & _NURSING_ANCHORS:
        return None

    for phrase, role_name in _UNSUPPORTED_ROLE_TERMS.items():
        if " " in phrase:
            if phrase in raw_lower:
                return role_name
        elif phrase in words:
            return role_name
    return None


def _build_job_search_doc(job: Dict[str, Any]) -> Dict[str, Any]:
    title_clean = _normalize_text(job.get("display_title") or job.get("title") or "")
    specialty_clean = _normalize_text(job.get("specialty") or "")
    org_clean = _normalize_text(job.get("organization_name") or "")
    facility_clean = _normalize_text(job.get("facility_type") or "")
    location_clean = _normalize_text(
        " ".join(
            [
                job.get("country_name") or "",
                job.get("country_iso") or "",
                job.get("city_region") or "",
                job.get("jurisdiction_name") or "",
            ]
        )
    )
    skills_clean = _normalize_text(" ".join(job.get("desired_skills", [])))
    body_clean = _normalize_text(
        " ".join(
            [
                job.get("description") or "",
                job.get("required_language") or "",
                job.get("required_license") or "",
                job.get("employment_type") or "",
                "visa sponsorship" if job.get("visa_sponsorship") else "",
                "relocation support" if job.get("relocation_support") else "",
            ]
        )
    )
    all_text = " ".join([title_clean, specialty_clean, org_clean, facility_clean, location_clean, skills_clean, body_clean])
    return {
        "title": title_clean,
        "specialty": specialty_clean,
        "org": f"{org_clean} {facility_clean}".strip(),
        "location": location_clean,
        "skills": skills_clean,
        "body": body_clean,
        "all": all_text,
    }


def _collect_domain_vocab(job_dicts: List[Dict[str, Any]]) -> set[str]:
    vocab: set[str] = set(_TOKEN_EXPANSIONS.keys())
    for terms in _TOKEN_EXPANSIONS.values():
        for phrase in terms:
            vocab.update(re.findall(r"[a-z0-9]+", phrase.lower()))
    for job in job_dicts:
        doc = _build_job_search_doc(job)
        for w in re.findall(r"[a-z]{3,}", doc["all"]):
            if w not in _STOP_WORDS:
                vocab.add(w)
    return vocab


def _find_fuzzy_correction(token: str, vocab: set[str]) -> Optional[str]:
    if len(token) < 4 or token in vocab or token in _TOKEN_EXPANSIONS:
        return None
    best_word = None
    best_score = 0.0
    for cand in vocab:
        if abs(len(cand) - len(token)) > 2:
            continue
        dist = _damerau_levenshtein(token, cand)
        max_dist = 1 if len(token) <= 5 else 2
        if dist > max_dist:
            continue
        ratio = difflib.SequenceMatcher(None, token, cand).ratio()
        if ratio >= 0.78 and ratio > best_score:
            best_score = ratio
            best_word = cand
    return best_word


def get_browse_specialties(open_job_dicts: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    counts: Dict[str, int] = {}
    for j in open_job_dicts:
        sp = (j.get("specialty") or "").strip()
        if sp:
            counts[sp] = counts.get(sp, 0) + 1
    preferred_order = [
        "Critical Care & ICU Nursing",
        "Emergency & Trauma Nursing",
        "Pediatric & Neonatal Nursing",
        "General Medical-Surgical Nursing",
        "Perioperative Nursing",
        "Cardiac & Telemetry Nursing",
        "Oncology Nursing",
        "Geriatric Nursing",
    ]
    ordered = [sp for sp in preferred_order if counts.get(sp, 0) > 0]
    for sp in sorted(counts):
        if sp not in ordered and counts[sp] > 0:
            ordered.append(sp)
    return [
        {
            "specialty": sp,
            "short_label": SPECIALTY_SHORT_LABELS.get(sp, sp),
            "count": counts[sp],
        }
        for sp in ordered
    ]


def _score_suggestion_item(text: str, query: str, q_tokens: List[str], corrections: Dict[str, str]) -> float:
    if not query:
        return 1.0
    norm_text = _normalize_text(text)
    norm_query = _normalize_text(query)
    if norm_text == norm_query:
        return 100.0
    if len(norm_query) >= 4 and norm_text.startswith(norm_query):
        return 85.0
    if _phrase_matches(norm_query, norm_text):
        return 75.0

    # Check phrase synonym or token expansions
    for phrase, syns in _PHRASE_SYNONYMS:
        if phrase in norm_query and any(_phrase_matches(s, norm_text) for s in syns):
            return 68.0

    score = 0.0
    matched = 0
    for tok in q_tokens:
        eff = corrections.get(tok, tok)
        variants = _TOKEN_EXPANSIONS.get(eff, (eff,))
        if any(_phrase_matches(v, norm_text) for v in variants):
            matched += 1
            score += 32.0
    if q_tokens and matched == len(q_tokens):
        return score
    return 0.0


def build_search_suggestions(
    open_job_dicts: List[Dict[str, Any]],
    *,
    query: str = "",
    country_iso: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Build real database-backed grouped autocomplete suggestions for:
    Job titles, Specialisations, Hospitals and facilities, Countries and locations, Clinical skills.
    """
    unsupported_role = detect_unsupported_role(query) if query.strip() else None
    subset = open_job_dicts
    if country_iso:
        c_up = country_iso.upper()
        subset = [j for j in subset if j.get("country_iso", "").upper() == c_up]

    vocab = _collect_domain_vocab(open_job_dicts)
    q_tokens = _tokenize(query)
    corrections: Dict[str, str] = {}
    for tok in q_tokens:
        corr = _find_fuzzy_correction(tok, vocab)
        if corr:
            corrections[tok] = corr

    # Aggregate unique database values and open counts
    title_counts: Dict[str, Dict[str, Any]] = {}
    spec_counts: Dict[str, int] = {}
    facility_counts: Dict[str, Dict[str, Any]] = {}
    location_counts: Dict[str, Dict[str, Any]] = {}
    skill_counts: Dict[str, int] = {}

    for j in subset:
        clean_t = _strip_internal_markers(j.get("display_title") or j.get("title") or "")
        if clean_t:
            entry = title_counts.setdefault(clean_t, {"value": clean_t, "specialty": j.get("specialty", ""), "count": 0})
            entry["count"] += 1

        sp = (j.get("specialty") or "").strip()
        if sp:
            spec_counts[sp] = spec_counts.get(sp, 0) + 1

        org = _strip_internal_markers(j.get("organization_name") or "")
        if org:
            f_entry = facility_counts.setdefault(
                org,
                {
                    "value": org,
                    "facility_type": j.get("facility_type", ""),
                    "country_name": j.get("country_name", ""),
                    "count": 0,
                },
            )
            f_entry["count"] += 1

        cname = j.get("country_name") or ""
        ciso = j.get("country_iso") or ""
        if cname and ciso:
            l_key = f"country:{ciso}"
            loc_e = location_counts.setdefault(
                l_key,
                {"label": cname, "country_iso": ciso, "city_region": "", "count": 0},
            )
            loc_e["count"] += 1

        city = (j.get("city_region") or "").strip()
        if city and ciso and not city.endswith("(Multiple Locations)") and not city.endswith("(All Federal States)"):
            city_key = f"city:{ciso}:{city}"
            city_e = location_counts.setdefault(
                city_key,
                {"label": city, "country_iso": ciso, "city_region": city, "count": 0},
            )
            city_e["count"] += 1

        for sk in j.get("desired_skills", []):
            skill_counts[sk] = skill_counts.get(sk, 0) + 1

    def rank_items(items: List[Dict[str, Any]], text_fn, limit: int = 5) -> List[Dict[str, Any]]:
        if unsupported_role:
            return []
        scored: List[Tuple[float, int, Dict[str, Any]]] = []
        for item in items:
            s = _score_suggestion_item(text_fn(item), query, q_tokens, corrections) if query.strip() else 1.0
            if s > 0:
                scored.append((s, int(item.get("count", 0)), item))
        scored.sort(key=lambda x: (x[0], x[1]), reverse=True)
        return [x[2] for x in scored[:limit]]

    job_titles = rank_items(
        list(title_counts.values()),
        lambda it: f"{it['value']} {it.get('specialty', '')}",
        limit=6,
    )
    specialties = rank_items(
        [
            {"value": sp, "label": SPECIALTY_SHORT_LABELS.get(sp, sp), "count": cnt}
            for sp, cnt in spec_counts.items()
        ],
        lambda it: f"{it['value']} {it['label']}",
        limit=6,
    )
    facilities = rank_items(
        list(facility_counts.values()),
        lambda it: f"{it['value']} {it.get('facility_type', '')} {it.get('country_name', '')}",
        limit=5,
    )
    locations = rank_items(
        list(location_counts.values()),
        lambda it: f"{it['label']} {it['country_iso']}",
        limit=6,
    )
    skills = rank_items(
        [{"value": sk, "count": cnt} for sk, cnt in skill_counts.items()],
        lambda it: it["value"],
        limit=6,
    )

    corrected_terms = {tok: corr.title() for tok, corr in corrections.items()}
    return {
        "query": query,
        "unsupported_role_detected": unsupported_role,
        "corrected_terms": corrected_terms,
        "supported_roles": [
            {"value": "Registered Nurse", "label": "Registered Nurse", "open_count": len(subset)}
        ],
        "groups": {
            "job_titles": job_titles,
            "specialties": specialties,
            "facilities": facilities,
            "locations": locations,
            "skills": skills,
        },
    }


def search_jobs_ranked(
    job_dicts: List[Dict[str, Any]],
    query: str,
    *,
    all_open_job_dicts: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Hybrid flexible job search combining:
    - Exact / substring phrase matching
    - UK/US spelling normalization & medical abbreviation/synonym mapping
    - Bounded Damerau-Levenshtein spelling tolerance
    - MiniLM semantic retrieval with precision threshold (without returning unrelated jobs)
    """
    raw_query = (query or "").strip()
    if not raw_query:
        return job_dicts, {
            "query": "",
            "interpreted_terms": [],
            "corrected_terms": {},
            "unsupported_role_detected": None,
            "match_mode": "browse",
            "did_you_mean": [],
            "related_specialties": [],
        }

    unsupported = detect_unsupported_role(raw_query)
    if unsupported:
        return [], {
            "query": raw_query,
            "interpreted_terms": [],
            "corrected_terms": {},
            "unsupported_role_detected": unsupported,
            "match_mode": "unsupported_role",
            "did_you_mean": [],
            "related_specialties": [],
        }

    norm_query = _normalize_text(raw_query)
    q_tokens = _tokenize(raw_query)
    vocab = _collect_domain_vocab(all_open_job_dicts or job_dicts)

    corrections: Dict[str, str] = {}
    expanded_labels: List[str] = []
    for tok in q_tokens:
        if tok not in vocab and tok not in _TOKEN_EXPANSIONS:
            corr = _find_fuzzy_correction(tok, vocab)
            if corr:
                corrections[tok] = corr
                expanded_labels.append(corr.title())
        elif tok in _TOKEN_EXPANSIONS:
            lead = _TOKEN_EXPANSIONS[tok][0]
            if lead.lower() != tok:
                expanded_labels.append(lead.title())

    phrase_expansions: List[str] = []
    for phrase, syns in _PHRASE_SYNONYMS:
        if phrase in norm_query:
            phrase_expansions.extend(syns)

    lexical_hits: List[Tuple[float, Dict[str, Any]]] = []
    for job in job_dicts:
        doc = _build_job_search_doc(job)
        score = 0.0

        # Tier 1: Direct phrase match in clean primary fields (boundary-safe for short terms)
        if _phrase_matches(norm_query, doc["title"]) or _phrase_matches(norm_query, doc["specialty"]):
            score += 120.0
        elif (
            _phrase_matches(norm_query, doc["location"])
            or _phrase_matches(norm_query, doc["org"])
            or _phrase_matches(norm_query, doc["skills"])
        ):
            score += 95.0
        elif _phrase_matches(norm_query, doc["body"]):
            score += 60.0

        # Phrase-level synonym boost (e.g. "operating theatre", "emergency department")
        if phrase_expansions and any(
            _phrase_matches(pe, doc["title"])
            or _phrase_matches(pe, doc["specialty"])
            or _phrase_matches(pe, doc["skills"])
            or _phrase_matches(pe, doc["location"])
            for pe in phrase_expansions
        ):
            score += 85.0

        # Token-level coverage (AND across meaningful tokens)
        if q_tokens:
            matched_tokens = 0
            token_score = 0.0
            primary_surface = f"{doc['title']} {doc['specialty']} {doc['skills']} {doc['location']}"
            for tok in q_tokens:
                eff = corrections.get(tok, tok)
                variants = _TOKEN_EXPANSIONS.get(eff, (eff,))

                if _phrase_matches(eff, doc["title"]) or _phrase_matches(eff, doc["specialty"]):
                    matched_tokens += 1
                    token_score += 48.0 if tok not in corrections else 26.0
                elif (
                    _phrase_matches(eff, doc["location"])
                    or _phrase_matches(eff, doc["org"])
                    or _phrase_matches(eff, doc["skills"])
                ):
                    matched_tokens += 1
                    token_score += 38.0 if tok not in corrections else 24.0
                elif any(_phrase_matches(v, primary_surface) for v in variants):
                    matched_tokens += 1
                    token_score += 30.0
                elif any(_phrase_matches(v, doc["body"]) for v in variants):
                    matched_tokens += 1
                    token_score += 16.0

            if matched_tokens == len(q_tokens):
                score += token_score
            elif score < 60.0:
                score = 0.0

        if score > 0:
            lexical_hits.append((score, job))

    if lexical_hits:
        lexical_hits.sort(key=lambda pair: pair[0], reverse=True)
        for sc, j in lexical_hits:
            j["_search_score"] = round(sc, 2)
        return [j for _, j in lexical_hits], {
            "query": raw_query,
            "interpreted_terms": list(dict.fromkeys(expanded_labels)),
            "corrected_terms": {k: v.title() for k, v in corrections.items()},
            "unsupported_role_detected": None,
            "match_mode": "corrected" if corrections else "exact_or_synonym",
            "did_you_mean": [],
            "related_specialties": [],
        }

    # Tier 4: MiniLM semantic fallback for conceptual clinical phrases (e.g. "breathing machine", "heart monitor")
    # Guard against short nonsense tokens that MiniLM shouldn't stretch into unrelated hits
    has_meaningful_alpha = any(len(t) >= 4 for t in q_tokens) and len(job_dicts) > 0
    if has_meaningful_alpha:
        job_texts = [build_job_text(j) for j in job_dicts]
        q_vec = encode_texts([norm_query])[0]
        j_vecs = encode_texts_cached(job_texts)
        sims = j_vecs @ q_vec
        max_sim = float(np.max(sims)) if len(sims) else 0.0
        # Calibrated threshold: clinical paraphrases ("heart monitor", "breathing machine", "elderly care")
        # score >= 0.32 while unrelated queries ("astronaut", "software engineer", "pizza") score < 0.25.
        if max_sim >= 0.32:
            cutoff = max(0.32, max_sim - 0.07)
            sem_hits = [
                (float(sims[i]), job_dicts[i])
                for i in range(len(job_dicts))
                if float(sims[i]) >= cutoff
            ]
            if sem_hits:
                sem_hits.sort(key=lambda x: x[0], reverse=True)
                for s_val, j in sem_hits:
                    j["_search_score"] = round(s_val * 100.0, 2)
                return [j for _, j in sem_hits], {
                    "query": raw_query,
                    "interpreted_terms": [],
                    "corrected_terms": {},
                    "unsupported_role_detected": None,
                    "match_mode": "semantic",
                    "did_you_mean": [],
                    "related_specialties": [],
                }

    # Empty state recovery helpers: "Did you mean" + related specialties + unfiltered check
    did_you_mean = _compute_did_you_mean(raw_query, q_tokens, all_open_job_dicts or job_dicts)
    related_specs = get_browse_specialties(all_open_job_dicts or job_dicts)[:5]
    return [], {
        "query": raw_query,
        "interpreted_terms": [],
        "corrected_terms": {k: v.title() for k, v in corrections.items()},
        "unsupported_role_detected": None,
        "match_mode": "no_match",
        "did_you_mean": did_you_mean,
        "related_specialties": related_specs,
    }


def _compute_did_you_mean(
    raw_query: str,
    q_tokens: List[str],
    reference_jobs: List[Dict[str, Any]],
) -> List[str]:
    candidates: set[str] = {
        "Critical Care & ICU Nursing",
        "Emergency & Trauma Nursing",
        "Pediatric & Neonatal Nursing",
        "General Medical-Surgical Nursing",
        "Perioperative Nursing",
        "Cardiac & Telemetry Nursing",
        "Oncology Nursing",
        "Geriatric Nursing",
        "United Kingdom",
        "Germany",
        "United Arab Emirates",
    }
    for j in reference_jobs:
        if j.get("country_name"):
            candidates.add(j["country_name"])
        for sk in j.get("desired_skills", []):
            candidates.add(sk)

    q_norm = _normalize_text(raw_query)
    scored: List[Tuple[float, str]] = []
    for cand in candidates:
        cand_norm = cand.lower()
        ratio = difflib.SequenceMatcher(None, q_norm, cand_norm).ratio()
        tok_max = max(
            (difflib.SequenceMatcher(None, t, w).ratio() for t in q_tokens for w in re.findall(r"[a-z]+", cand_norm)),
            default=0.0,
        )
        best = max(ratio, tok_max)
        if best >= 0.62:
            scored.append((best, cand))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [c for _, c in scored[:4]]
