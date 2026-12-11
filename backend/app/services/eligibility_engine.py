from typing import Any, Dict, List, Optional


def _has_bsc_or_diploma(qualifications: List[Dict[str, Any]]) -> bool:
    for q in qualifications:
        title = (q.get("degree_title") or "").lower()
        dur = float(q.get("duration_years") or 0)
        if any(k in title for k in ["bsc", "bsn", "bachelor", "gnm", "nursing", "msn", "msc"]) and dur >= 2.5:
            return True
    return False


def _has_bsn_3yr(qualifications: List[Dict[str, Any]]) -> bool:
    for q in qualifications:
        title = (q.get("degree_title") or "").lower()
        dur = float(q.get("duration_years") or 0)
        if any(k in title for k in ["bsc", "bsn", "bachelor", "msn", "msc"]) and dur >= 3.0:
            return True
    return False


_OET_RANK = {"A": 5, "B": 4, "C+": 3, "C": 2, "D": 1, "E": 0}


def _parse_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _assess_uk_english(lang: Dict[str, Any]) -> tuple[bool, Optional[str]]:
    """
    Validate complete UK NMC English standards:
    - Academic IELTS: Listening >= 7.0, Reading >= 7.0, Speaking >= 7.0, Writing >= 6.5 (and Overall >= 7.0).
    - OET Nursing: Listening/Reading/Speaking >= Grade B, Writing >= Grade C+.
    """
    overall = _parse_float(lang.get("IELTS_overall"))
    reading = _parse_float(lang.get("IELTS_reading"))
    listening = _parse_float(lang.get("IELTS_listening"))
    speaking = _parse_float(lang.get("IELTS_speaking"))
    writing = _parse_float(lang.get("IELTS_writing"))

    has_any_ielts = any(x is not None and x > 0 for x in [overall, reading, listening, speaking, writing])
    ielts_fail_reason: Optional[str] = None
    if has_any_ielts:
        eff_overall = overall if overall is not None else min(
            x for x in [reading, listening, speaking, writing] if x is not None
        )
        eff_reading = reading if reading is not None else eff_overall
        eff_listening = listening if listening is not None else eff_overall
        eff_speaking = speaking if speaking is not None else eff_overall
        eff_writing = writing if writing is not None else eff_overall

        failures: List[str] = []
        if eff_overall < 7.0:
            failures.append(f"Overall {eff_overall:.1f} (need >= 7.0)")
        if eff_listening < 7.0:
            failures.append(f"Listening {eff_listening:.1f} (need >= 7.0)")
        if eff_reading < 7.0:
            failures.append(f"Reading {eff_reading:.1f} (need >= 7.0)")
        if eff_speaking < 7.0:
            failures.append(f"Speaking {eff_speaking:.1f} (need >= 7.0)")
        if eff_writing < 6.5:
            failures.append(f"Writing {eff_writing:.1f} (need >= 6.5)")

        if not failures:
            return True, None
        ielts_fail_reason = (
            "NMC English requirement not met — IELTS component shortfall: " + ", ".join(failures)
        )

    oet_grade = str(lang.get("OET_grade") or "").upper().strip()
    oet_listening = str(lang.get("OET_listening") or oet_grade).upper().strip()
    oet_reading = str(lang.get("OET_reading") or oet_grade).upper().strip()
    oet_speaking = str(lang.get("OET_speaking") or oet_grade).upper().strip()
    oet_writing = str(lang.get("OET_writing") or oet_grade).upper().strip()

    if any(g in _OET_RANK for g in [oet_grade, oet_listening, oet_reading, oet_speaking, oet_writing]):
        oet_failures: List[str] = []
        if _OET_RANK.get(oet_listening, -1) < _OET_RANK["B"]:
            oet_failures.append(f"Listening {oet_listening or 'missing'} (need B)")
        if _OET_RANK.get(oet_reading, -1) < _OET_RANK["B"]:
            oet_failures.append(f"Reading {oet_reading or 'missing'} (need B)")
        if _OET_RANK.get(oet_speaking, -1) < _OET_RANK["B"]:
            oet_failures.append(f"Speaking {oet_speaking or 'missing'} (need B)")
        if _OET_RANK.get(oet_writing, -1) < _OET_RANK["C+"]:
            oet_failures.append(f"Writing {oet_writing or 'missing'} (need C+)")
        if not oet_failures:
            return True, None
        return False, "NMC English requirement not met — OET component shortfall: " + ", ".join(oet_failures)

    return False, (
        ielts_fail_reason
        or "NMC English requirement not met (need IELTS >= 7.0 Listening/Reading/Speaking & >= 6.5 Writing, or OET B L/R/S & C+ Writing)"
    )


def _meets_uk_english(lang: Dict[str, Any]) -> bool:
    return _assess_uk_english(lang)[0]


def _meets_german_b2(lang: Dict[str, Any]) -> bool:
    cefr = str(lang.get("German_CEFR") or "").upper().strip()
    return cefr in {"B2", "C1", "C2"}


def evaluate_jurisdiction_eligibility(
    candidate_state: Dict[str, Any],
    country_code: str,
    jurisdiction_code: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Deterministic statutory eligibility evaluator.
    Strictly separates mandatory regulatory status from semantic job similarity.
    """
    country_code = country_code.upper()
    if not jurisdiction_code:
        jurisdiction_code = {
            "UK": "UK-NMC",
            "DE": "DE-FED",
            "AE": "AE-DHA",
        }.get(country_code, f"{country_code}-GEN")

    raw_prof = candidate_state.get("profession")
    if raw_prof is not None and str(raw_prof).strip() != "Registered Nurse":
        prof_label = str(raw_prof).strip() or "Unknown / Pending Confirmation"
        return {
            "country_code": country_code,
            "jurisdiction_code": jurisdiction_code,
            "eligibility_status": "ASSESSMENT_UNAVAILABLE",
            "assessment_supported": False,
            "profession_checked": prof_label,
            "met_requirements": [],
            "missing_requirements": [],
            "unknown_requirements": [
                {
                    "code": "PROFESSION_OUT_OF_SCOPE",
                    "label": (
                        f"Personalised healthcare licensing assessment currently supports Registered Nurses only "
                        f"(current profile: {prof_label})."
                    ),
                }
            ],
            "completed_codes": [],
            "years_experience": candidate_state.get("years_experience"),
        }

    qualifications = candidate_state.get("qualifications", [])
    lang = candidate_state.get("language_proficiency", {})
    exams = candidate_state.get("exam_status", {})
    regs = candidate_state.get("registration_status", {})
    years_exp = float(candidate_state.get("years_experience") or 0.0)

    met: List[Dict[str, str]] = []
    missing: List[Dict[str, str]] = []
    unknown: List[Dict[str, str]] = []
    completed_codes: List[str] = []

    home_license = bool(regs.get("home_active_license"))
    good_standing = bool(regs.get("good_standing"))

    if country_code == "UK":
        if _has_bsc_or_diploma(qualifications) and home_license:
            met.append({"code": "UK_RN_DEGREE", "label": "Recognized nursing qualification & home license"})
            completed_codes.append("UK_RN_DEGREE")
        else:
            missing.append({
                "code": "UK_RN_DEGREE",
                "label": "Recognized nursing qualification + active home nursing registration required",
            })

        if regs.get("NMC_eval") or exams.get("UK_CBT") or regs.get("NMC"):
            met.append({"code": "UK_NMC_ACCOUNT_EVAL", "label": "NMC portal eligibility evaluation"})
            completed_codes.append("UK_NMC_ACCOUNT_EVAL")
        else:
            missing.append({
                "code": "UK_NMC_ACCOUNT_EVAL",
                "label": "NMC Online Qualification Evaluation (£167) pending",
            })

        english_ok, english_fail_reason = _assess_uk_english(lang)
        if english_ok or regs.get("NMC"):
            met.append({"code": "UK_ENGLISH", "label": "NMC English Language Standard (IELTS 7.0 L/R/S, 6.5 W or OET B L/R/S, C+ W)"})
            completed_codes.extend(["UK_ENGLISH_IELTS", "UK_ENGLISH_OET"])
        else:
            missing.append({
                "code": "UK_ENGLISH",
                "label": english_fail_reason or "NMC English requirement not met (need IELTS >= 7.0 L/R/S, >= 6.5 Writing OR OET B L/R/S, C+ Writing)",
            })

        if exams.get("UK_CBT") or regs.get("NMC"):
            met.append({"code": "UK_CBT_EXAM", "label": "NMC Test of Competence Part 1 (CBT) passed"})
            completed_codes.append("UK_CBT_EXAM")
        else:
            missing.append({"code": "UK_CBT_EXAM", "label": "NMC CBT (Pearson VUE) not yet passed"})

        if exams.get("UK_OSCE") or regs.get("NMC"):
            met.append({"code": "UK_OSCE_EXAM", "label": "NMC Test of Competence Part 2 (OSCE) passed"})
            completed_codes.append("UK_OSCE_EXAM")
        else:
            missing.append({"code": "UK_OSCE_EXAM", "label": "NMC OSCE (in-UK 10-station exam) not yet passed"})

        if regs.get("NMC"):
            met.append({"code": "UK_NMC_PIN_FINAL", "label": "Active UK NMC PIN registration"})
            completed_codes.append("UK_NMC_PIN_FINAL")
        else:
            missing.append({"code": "UK_NMC_PIN_FINAL", "label": "Active UK NMC PIN not yet issued"})

    elif country_code == "DE":
        if _has_bsc_or_diploma(qualifications) and home_license:
            met.append({"code": "DE_RN_QUALIFICATION", "label": "Foreign nursing qualification & conduct baseline"})
            completed_codes.append("DE_RN_QUALIFICATION")
        else:
            missing.append({"code": "DE_RN_QUALIFICATION", "label": "Recognized nursing qualification & home clearance required"})

        if _meets_german_b2(lang) or regs.get("DE_ANERKENNUNG"):
            met.append({"code": "DE_GERMAN_B2", "label": "German CEFR B2 (+ state FSP) satisfied"})
            completed_codes.append("DE_GERMAN_B2")
        else:
            current_de = lang.get("German_CEFR", "None")
            missing.append({
                "code": "DE_GERMAN_B2",
                "label": f"German CEFR B2 (+ Pflege FSP) required (current level: {current_de})",
            })

        if regs.get("DE_EQUIVALENCE") or regs.get("DE_ANERKENNUNG"):
            met.append({"code": "DE_EQUIVALENCE_ASSESSMENT", "label": "State Equivalence Review (Anerkennungsverfahren)"})
            completed_codes.append("DE_EQUIVALENCE_ASSESSMENT")
        else:
            missing.append({"code": "DE_EQUIVALENCE_ASSESSMENT", "label": "State Equivalence Review (Defizitbescheid) pending"})
            unknown.append({
                "code": "DE_STATE_VARIANCE",
                "label": "Exact fee & whether Anpassungslehrgang vs. Kenntnisprüfung is required varies by Bundesland & Defizitbescheid",
            })

        if exams.get("DE_KENNTNISPRUEFUNG") or regs.get("DE_ANERKENNUNG"):
            met.append({"code": "DE_DEFICIT_CLOSURE", "label": "Equivalence deficit closure (Kenntnisprüfung / Anpassungslehrgang)"})
            completed_codes.extend(["DE_KENNTNISPRUEFUNG", "DE_ADAPTATION_COURSE"])
        else:
            missing.append({"code": "DE_DEFICIT_CLOSURE", "label": "Kenntnisprüfung or Anpassungslehrgang not yet completed"})

        if regs.get("DE_ANERKENNUNG"):
            met.append({"code": "DE_FULL_RECOGNITION", "label": "Full German Pflegefachkraft state recognition"})
            completed_codes.append("DE_FULL_RECOGNITION")
        else:
            missing.append({"code": "DE_FULL_RECOGNITION", "label": "Full German state nursing recognition not yet issued"})

    elif country_code == "AE":
        auth = jurisdiction_code.replace("AE-", "") if jurisdiction_code.startswith("AE-") else "DHA"
        if auth == "SHA":
            unknown.append({
                "code": "UAE_SHA_SCHEDULE",
                "label": "Sharjah Health Authority (SHA) standalone fee & procedural schedule is marked unknown_awaiting_review; Unified PQR v3 baseline applied.",
            })

        edu_code = f"UAE_{auth}_PQR_EDU" if auth in {"DHA", "DOH", "MOHAP"} else "UAE_MOHAP_PQR_EDU"
        df_code = f"UAE_{auth}_DATAFLOW" if auth in {"DHA", "DOH", "MOHAP"} else "UAE_MOHAP_DATAFLOW"
        ex_code = {"DHA": "UAE_DHA_PROMETRIC", "DOH": "UAE_DOH_EXAM", "MOHAP": "UAE_MOHAP_EXAM"}.get(auth, "UAE_MOHAP_EXAM")
        lic_code = {"DHA": "UAE_DHA_ELIGIBILITY", "DOH": "UAE_DOH_LICENSE", "MOHAP": "UAE_MOHAP_LICENSE", "SHA": "UAE_SHA_LICENSE"}.get(auth, "UAE_DHA_ELIGIBILITY")

        if _has_bsn_3yr(qualifications) and home_license and good_standing:
            met.append({"code": edu_code, "label": f"Unified PQR v3 BSN (>=3 yrs), active license & Good Standing ({auth})"})
            completed_codes.append(edu_code)
        else:
            missing.append({
                "code": edu_code,
                "label": f"Unified PQR v3 requires BSN (>=3 yrs full-time), active home license, and Certificate of Good Standing ({auth})",
            })

        if regs.get("DATAFLOW_PSV") or regs.get(auth):
            met.append({"code": df_code, "label": f"{auth} DataFlow Primary Source Verification (PSV)"})
            completed_codes.append(df_code)
        else:
            missing.append({"code": df_code, "label": f"DataFlow Primary Source Verification (PSV) pending for {auth}"})

        if exams.get("UAE_PROMETRIC") or regs.get(auth):
            met.append({"code": ex_code, "label": f"{auth} Licensing Assessment / Prometric CBT passed"})
            completed_codes.append(ex_code)
        else:
            missing.append({"code": ex_code, "label": f"{auth} Prometric CBT exam not yet passed"})

        if regs.get(auth):
            met.append({"code": lic_code, "label": f"Active {auth} Eligibility / RN License"})
            completed_codes.append(lic_code)
        else:
            missing.append({"code": lic_code, "label": f"Active {auth} RN license / Eligibility Letter not yet issued"})
    else:
        unknown.append({"code": "UNSUPPORTED_COUNTRY", "label": f"Regulatory rules for {country_code} are outside current regional coverage."})

    # Determine deterministic status
    if unknown and not met and not missing:
        status = "UNKNOWN"
    elif len(missing) == 0 and len(unknown) == 0:
        status = "ELIGIBLE"
    elif len(missing) == 0 and len(unknown) > 0:
        status = "UNKNOWN"
    elif len(met) >= 1 and len(missing) <= 4:
        # Check if core qualification/license baseline is missing -> INELIGIBLE vs PARTIALLY_ELIGIBLE_PENDING
        baseline_missing = any(
            m["code"] in {"UK_RN_DEGREE", "DE_RN_QUALIFICATION", "UAE_DHA_PQR_EDU", "UAE_DOH_PQR_EDU", "UAE_MOHAP_PQR_EDU"}
            for m in missing
        )
        status = "INELIGIBLE" if baseline_missing else "PARTIALLY_ELIGIBLE_PENDING"
    else:
        status = "INELIGIBLE"

    return {
        "country_code": country_code,
        "jurisdiction_code": jurisdiction_code,
        "eligibility_status": status,
        "met_requirements": met,
        "missing_requirements": missing,
        "unknown_requirements": unknown,
        "completed_codes": sorted(set(completed_codes)),
        "years_experience": years_exp,
    }


def evaluate_job_eligibility(candidate_state: Dict[str, Any], job_dict: Dict[str, Any]) -> Dict[str, Any]:
    """Combine jurisdiction statutory checks with job-specific minimum experience & mandatory constraints."""
    country_iso = job_dict["country_iso"]
    jurisdiction_code = job_dict.get("jurisdiction_code")
    base = evaluate_jurisdiction_eligibility(candidate_state, country_iso, jurisdiction_code)

    if base.get("eligibility_status") == "ASSESSMENT_UNAVAILABLE" or (
        job_dict.get("professional_role") and job_dict.get("professional_role") != "Registered Nurse"
    ):
        role_note = job_dict.get("professional_role") or base.get("profession_checked") or "Current role"
        return {
            **base,
            "assessment_supported": False,
            "eligibility_status": "ASSESSMENT_UNAVAILABLE",
            "met_requirements": [],
            "missing_requirements": [],
            "unknown_requirements": base.get("unknown_requirements") or [
                {
                    "code": "ASSESSMENT_UNAVAILABLE",
                    "label": f"Personalised statutory licensing validation covers Registered Nurses only ({role_note}).",
                }
            ],
            "is_fully_eligible": False,
        }

    raw_years = candidate_state.get("years_experience")
    years_exp = float(raw_years) if raw_years is not None else 0.0
    min_exp = float(job_dict.get("min_experience_years") or 0.0)
    missing = list(base["missing_requirements"])
    met = list(base["met_requirements"])

    if min_exp > 0:
        if raw_years is None:
            missing.append({
                "code": "JOB_MIN_EXPERIENCE",
                "label": f"Job requires {min_exp:.1f} yrs clinical experience (experience not yet specified in profile)",
            })
        elif years_exp >= min_exp:
            met.append({"code": "JOB_MIN_EXPERIENCE", "label": f"Experience meets job minimum ({years_exp:.1f} >= {min_exp:.1f} yrs)"})
        else:
            missing.append({
                "code": "JOB_MIN_EXPERIENCE",
                "label": f"Job requires {min_exp:.1f} yrs clinical experience (profile has {years_exp:.1f} yrs)",
            })

    # Recompute status cleanly after job-specific rules
    if len(missing) == 0 and len(base["unknown_requirements"]) == 0:
        status = "ELIGIBLE"
    elif len(missing) == 0:
        status = "UNKNOWN"
    elif any(m["code"] in {"UK_RN_DEGREE", "DE_RN_QUALIFICATION", "UAE_DHA_PQR_EDU", "UAE_DOH_PQR_EDU", "UAE_MOHAP_PQR_EDU"} for m in missing):
        status = "INELIGIBLE"
    else:
        status = "PARTIALLY_ELIGIBLE_PENDING"

    return {
        **base,
        "assessment_supported": True,
        "eligibility_status": status,
        "met_requirements": met,
        "missing_requirements": missing,
        "is_fully_eligible": status == "ELIGIBLE",
    }
