export function cleanJobTitle(rawTitle: string): string {
  return (rawTitle || '')
    .replace(/^Synthetic Fraud-Test Vacancy #\d+:\s*/i, '')
    .replace(/\s*\[Synthetic #\d+\]\s*/gi, ' ')
    .replace(/\s*\((?:UK-NMC|DE-FED|AE-DHA|AE-DOH|AE-MOHAP|AE-SHA)\)\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function cleanPersonName(rawName: string): string {
  return (rawName || '')
    .replace(/\s*\(Synthetic Demo\)\s*/gi, '')
    .replace(/\s*\(Synthetic #\d+\)\s*/gi, '')
    .replace(/\s*\(Synthetic\)\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function cleanOrganizationName(rawName: string): string {
  return (rawName || '')
    .replace(/\s*\(Synthetic Demo\)\s*/gi, '')
    .replace(/\s*\(Synthetic Unverified\)\s*/gi, '')
    .replace(/\s*\(Synthetic\)\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Remove internal synthetic markers and regulatory codes from job descriptions. */
export function cleanJobDescription(rawDesc: string): string {
  return (rawDesc || '')
    .replace(/Synthetic healthcare vacancy\s*#\d+\s+for\s+/gi, 'Sample healthcare role at ')
    .replace(/\s*\(Synthetic Demo\)\s*/gi, ' ')
    .replace(/\s*\(Synthetic Unverified\)\s*/gi, ' ')
    .replace(/\s*\(Synthetic\)\s*/gi, ' ')
    .replace(/\((UK-NMC)\)/gi, '(United Kingdom)')
    .replace(/\((DE-FED)\)/gi, '(Germany)')
    .replace(/\((AE-DHA)\)/gi, '(Dubai, UAE)')
    .replace(/\((AE-DOH)\)/gi, '(Abu Dhabi, UAE)')
    .replace(/\((AE-MOHAP)\)/gi, '(Northern Emirates, UAE)')
    .replace(/\((AE-SHA)\)/gi, '(Sharjah, UAE)')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatJurisdictionLabel(code: string | null | undefined, fallbackName?: string): string {
  const map: Record<string, string> = {
    'UK-NMC': 'United Kingdom',
    'DE-FED': 'Germany',
    'AE-DHA': 'Dubai, UAE',
    'AE-DOH': 'Abu Dhabi, UAE',
    'AE-MOHAP': 'Northern Emirates, UAE',
    'AE-SHA': 'Sharjah, UAE',
  };
  if (code && map[code]) return map[code];
  return fallbackName || code || 'International';
}

export function formatAuthorityName(code: string | null | undefined): string {
  const map: Record<string, string> = {
    'UK-NMC': 'Nursing & Midwifery Council (UK)',
    'DE-FED': 'German State Recognition Authorities',
    'AE-DHA': 'Dubai Health Authority (DHA)',
    'AE-DOH': 'Department of Health — Abu Dhabi (DoH)',
    'AE-MOHAP': 'UAE Ministry of Health & Prevention (MOHAP)',
    'AE-SHA': 'Sharjah Health Authority (SHA)',
  };
  if (code && map[code]) return map[code];
  return 'Healthcare Licensing Authority';
}

export function formatCountryName(iso: string | null | undefined): string {
  const map: Record<string, string> = {
    UK: 'United Kingdom',
    DE: 'Germany',
    AE: 'United Arab Emirates',
    IN: 'India',
    PH: 'Philippines',
    GH: 'Ghana',
    NG: 'Nigeria',
    ZW: 'Zimbabwe',
    NP: 'Nepal',
    PK: 'Pakistan',
    EG: 'Egypt',
    JO: 'Jordan',
  };
  if (!iso) return 'International';
  return map[iso.toUpperCase()] || iso;
}

export function formatEligibilityStatus(status: string): {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
  summary: string;
} {
  switch (status) {
    case 'ELIGIBLE':
      return {
        label: 'Eligible to Apply',
        tone: 'emerald',
        summary: 'Your profile meets the mandatory licensing and experience requirements tracked for this role.',
      };
    case 'PARTIALLY_ELIGIBLE_PENDING':
      return {
        label: 'Additional Requirements Needed',
        tone: 'amber',
        summary: 'You have a valid nursing foundation, but still need specific exams, language scores, or registration steps.',
      };
    case 'ASSESSMENT_UNAVAILABLE':
      return {
        label: 'Job Discovery Only',
        tone: 'slate',
        summary:
          'Personalised statutory licensing validation covers Registered Nurses only. Check authority requirements directly for this profession.',
      };
    case 'UNKNOWN':
      return {
        label: 'Needs Authority Confirmation',
        tone: 'slate',
        summary: 'Some regional rules or fees vary by local authority and require official confirmation.',
      };
    default:
      return {
        label: 'Missing Core Requirements',
        tone: 'rose',
        summary: 'Core qualification, home nursing license, or Good Standing requirements are not yet recorded.',
      };
  }
}

export function formatRecommendationTier(tier: string): string {
  if (!tier) return 'Profile Match';
  return tier
    .replace('High Semantic Fit — Pending Mandatory Licensing', 'Strong Job Match — Additional Requirements Needed')
    .replace('Eligible & Strong Fit', 'Eligible & Strong Job Match')
    .replace('Eligible — Moderate Semantic Fit', 'Eligible — Moderate Job Match')
    .replace('Pending Mandatory Requirements', 'Additional Requirements Needed')
    .replace('Regulatory Status Requires Verification', 'Needs Authority Confirmation')
    .replace('Ineligible — Missing Baseline Credentials', 'Missing Core Requirements');
}

export function formatHumanMatchReason(reason: string): string {
  if (!reason) return reason;
  if (reason.startsWith('Matched clinical skills')) {
    return reason.replace('Matched clinical skills', 'Matches your clinical skills');
  }
  if (reason.startsWith('Aligns with candidate preferred destination')) {
    return reason
      .replace('Aligns with candidate preferred destination', 'Matches your preferred destination')
      .replace('(UK)', '(United Kingdom)')
      .replace('(DE)', '(Germany)')
      .replace('(AE)', '(United Arab Emirates)');
  }
  if (reason.startsWith('Experience satisfies minimum threshold')) {
    return reason.replace('Experience satisfies minimum threshold', 'Your experience meets the requirement');
  }
  if (reason.startsWith('Mandatory eligibility gate')) {
    const countMatch = reason.match(/(\d+)\s+regulatory\/job item\(s\)/);
    const cnt = countMatch ? countMatch[1] : 'Some';
    return `${cnt} licensing or role requirement(s) are still needed. A high Job Match score does not confirm professional eligibility.`;
  }
  return reason;
}

export function formatPathwayName(routeName: string): string {
  if (!routeName) return 'Standard Career Plan';
  return routeName
    .replace(/^Via\s+/i, '')
    .replace(/English Language — IELTS Academic \(7\.0 Overall, 6\.5 Writing\)/i, 'IELTS Academic English Route')
    .replace(/English Language — OET Nursing \(Grade B, Writing C\+\)/i, 'OET Healthcare English Route')
    .replace(/Knowledge Examination \(Kenntnisprüfung\) — Deficit Closure/i, 'Knowledge Exam (Kenntnisprüfung) Route')
    .replace(/Adaptation Course \(Anpassungslehrgang\) — Deficit Closure/i, 'Supervised Adaptation Course Route')
    .replace(/Standard Regulatory Pathway/i, 'Standard Licensing Roadmap');
}

export function formatPathwayTag(tag: string): string {
  return tag
    .replace('Lowest Estimated Cost (Dijkstra)', 'Save Money')
    .replace('Shortest Preparation Time (Dijkstra)', 'Save Time')
    .replace('Balanced Pareto Recommendation', 'Balanced Plan');
}

export function formatIeltsSummary(lang: Record<string, unknown> | null | undefined): string {
  if (!lang) return 'Not recorded';
  const parts: string[] = [];
  if (lang.IELTS_overall) {
    const subs = [
      lang.IELTS_listening ? `L ${lang.IELTS_listening}` : '',
      lang.IELTS_reading ? `R ${lang.IELTS_reading}` : '',
      lang.IELTS_writing ? `W ${lang.IELTS_writing}` : '',
      lang.IELTS_speaking ? `S ${lang.IELTS_speaking}` : '',
    ].filter(Boolean);
    parts.push(`IELTS ${lang.IELTS_overall}${subs.length ? ` (${subs.join(', ')})` : ''}`);
  }
  if (lang.OET_grade) {
    parts.push(`OET Grade ${lang.OET_grade}`);
  }
  if (lang.German_CEFR && lang.German_CEFR !== 'None') {
    parts.push(`German ${lang.German_CEFR}`);
  }
  return parts.length ? parts.join(' • ') : 'Not recorded';
}

export function formatPathwayExplanation(explanation: string): string {
  return (explanation || '')
    .replace('along the non-dominated Pareto frontier.', 'across both estimated cost and preparation time.')
    .replace('in topological order.', 'in the required step-by-step order.');
}

export function formatGapCode(code: string): string {
  const map: Record<string, string> = {
    UK_RN_DEGREE: 'Recognized Nursing Degree & Home License',
    UK_NMC_ACCOUNT_EVAL: 'UK NMC Application & Document Review',
    UK_ENGLISH: 'UK English Requirement (IELTS 7.0 or OET B)',
    UK_CBT_EXAM: 'UK Nursing Computer-Based Exam (CBT)',
    UK_OSCE_EXAM: 'UK Practical Clinical Exam (OSCE)',
    UK_NMC_PIN_FINAL: 'Final UK NMC Nursing Registration (PIN)',
    DE_RN_QUALIFICATION: 'Recognized Nursing Qualification & Conduct Check',
    DE_GERMAN_B2: 'German Language B2 + Clinical German',
    DE_EQUIVALENCE_ASSESSMENT: 'German State Qualification Equivalence Review',
    DE_DEFICIT_CLOSURE: 'German Adaptation Course or Knowledge Exam',
    DE_FULL_RECOGNITION: 'Full German Nursing Recognition',
    UAE_DHA_PQR_EDU: 'Nursing Degree (BSN), Active License & Good Standing',
    UAE_DHA_DATAFLOW: 'Dubai DataFlow Document Verification',
    UAE_DHA_PROMETRIC: 'Dubai Nursing Licensing Exam (Prometric)',
    UAE_DHA_ELIGIBILITY: 'Dubai DHA Eligibility Letter & License',
  };
  return map[code] || code.replaceAll('_', ' ');
}

export const HEALTHCARE_GLOSSARY: Record<string, { term: string; explanation: string }> = {
  jobMatch: {
    term: 'Job Match Score',
    explanation:
      'Measures how closely your clinical skills, specialty, and background align with this job description. It shows profile relevance — not your chance of being hired or confirmation that you hold the required license.',
  },
  nmcPin: {
    term: 'UK NMC PIN',
    explanation:
      'The official Personal Identification Number issued by the UK Nursing and Midwifery Council after you pass English, computer-based, and practical exams. You must hold a PIN to practice independently as a Registered Nurse in the UK.',
  },
  cbtOsce: {
    term: 'NMC CBT & OSCE Exams',
    explanation:
      'The UK Test of Competence has two parts: CBT (a multiple-choice computer exam you can take abroad) and OSCE (a 10-station practical clinical exam taken in the UK).',
  },
  anerkennung: {
    term: 'Germany Anerkennung',
    explanation:
      'Germany’s formal recognition process comparing your home nursing education against German nursing standards. State authorities may require either an adaptation course (Anpassungslehrgang) or knowledge exam (Kenntnisprüfung) alongside B2 German.',
  },
  dataflow: {
    term: 'DataFlow Verification (PSV)',
    explanation:
      'Primary Source Verification required across UAE health authorities (Dubai DHA, Abu Dhabi DoH, MOHAP, Sharjah). DataFlow contacts your university and licensing council directly to confirm your documents are authentic.',
  },
  whoSafeguards: {
    term: 'WHO Safeguards List',
    explanation:
      'A World Health Organization list of countries facing critical health worker shortages (36 countries in the 2026 update; 55 in the 2023 baseline). Employers avoid active overseas recruitment drives without bilateral agreements, while individual professionals always keep their right to apply independently.',
  },
  docIntegrity: {
    term: 'Tamper-Check vs. Official Verification',
    explanation:
      'CareBridge AI records a digital fingerprint when you upload a document so we can prove the file was never altered. Official authenticity still requires human review and issuing-authority verification.',
  },
};

export type RequirementItemLike = string | { code?: string; label?: string };

export function formatRequirementLabel(item: RequirementItemLike | null | undefined): string {
  if (!item) return '';
  if (typeof item === 'string') return item;
  if (item.label && item.label.trim()) return item.label;
  if (item.code) return formatGapCode(item.code);
  return '';
}
