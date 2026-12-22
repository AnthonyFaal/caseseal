import { POLICIES, POLICY_VERSION } from './policies.mjs';

const CLASSIFIERS = [
  {
    type: 'account_recovery',
    strong: [
      /\b(?:reset|recover|restore|unlock)\b.{0,35}\b(?:mfa|2fa|two[- ]factor|password|account|authentication)\b/i,
      /\b(?:mfa|2fa|two[- ]factor)\s+(?:reset|recovery)\b/i,
      /\baccount recovery\b/i,
    ],
  },
  {
    type: 'payout_change',
    strong: [
      /\b(?:bank|payout|payee|beneficiary)\s+(?:account|details|information|change)\b/i,
      /\b(?:change|update|replace|modify)\b.{0,45}\b(?:supplier|vendor|beneficiary|payout|bank account|bank details)\b/i,
      /\bnew payee\b/i,
    ],
  },
  {
    type: 'privileged_access',
    strong: [
      /\bprivileged access\b/i,
      /\b(?:grant|revoke|elevate|upgrade)\b.{0,40}\b(?:admin|administrator|privilege|role|access)\b/i,
      /\badmin(?:istrator)? role\b/i,
    ],
  },
  {
    type: 'refund_credit',
    strong: [
      /\brefund(?:s|ed)?\b/i,
      /\bcredit request\b/i,
      /\bissue (?:a )?credit\b/i,
    ],
  },
  {
    type: 'asset_release',
    strong: [
      /\b(?:release|handover|hand over|pickup|pick up|collect)\b.{0,40}\b(?:asset|equipment|device|laptop|vehicle)\b/i,
      /\b(?:asset|equipment) release\b/i,
    ],
  },
];


const APPROVER_CONTROL_IDS = new Set(['second_approver', 'manager_approval', 'release_reviewer']);

/** Ensure an approval attestation comes from a different Jira account. */
export function validateDistinctApprover(controlId, reviewerAccountId, currentState = {}) {
  const isReviewerEvent = (event) => ['CHECK_RECORDED', 'CHECK_REVOKED'].includes(event?.eventType);
  if (!APPROVER_CONTROL_IDS.has(controlId) && !Object.values(currentState).some(
    (event) => APPROVER_CONTROL_IDS.has(event?.controlId) && isReviewerEvent(event)
  )) {
    return { valid: true };
  }

  // A revoked attestation remains part of the reviewer's role history for separation
  // purposes. Revocation must not let the same account switch sides and self-approve.
  const conflictingEvent = Object.values(currentState).find((event) => {
    if (!isReviewerEvent(event) || !event?.reviewerAccountId) return false;
    const existingIsApprover = APPROVER_CONTROL_IDS.has(event.controlId);
    const currentIsApprover = APPROVER_CONTROL_IDS.has(controlId);
    return event.reviewerAccountId === reviewerAccountId && (existingIsApprover !== currentIsApprover || (existingIsApprover && event.controlId !== controlId));
  });

  return conflictingEvent
    ? { valid: false, message: 'An approval control must be attested by a different Jira user from the reviewer who recorded the other checks. Ask another authorised reviewer.' }
    : { valid: true };
}

/** Keep revocation reasons short and free of obvious personal or secret data. */
export function validateRevocationReason(value) {
  if (typeof value !== 'string') return { valid: false, message: 'Enter a short reason for the audit trail.' };
  const reason = value.trim();
  if (reason.length < 3 || reason.length > 120) {
    return { valid: false, message: 'Enter a short reason between 3 and 120 characters.' };
  }
  if (/@|\b(?:password|passcode|secret|token|api[-_ ]?key|cvv|security code)\b/i.test(reason) || /(?:\+?\d[\d\s().-]{7,}\d)|\b\d{13,19}\b/.test(reason)) {
    return { valid: false, message: 'Do not include personal information, account numbers, credentials, or secrets in the reason.' };
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9.,'’() _:/-]*$/.test(reason)) {
    return { valid: false, message: 'Use a brief redacted explanation with simple punctuation only.' };
  }
  return { valid: true, value: reason };
}

const SIGNAL_RULES = [
  {
    code: 'urgency',
    label: 'Urgency language',
    explanation: 'Urgency can pressure an agent to shorten normal review steps.',
    patterns: [/\burgent\b/i, /\bimmediately\b/i, /\bright away\b/i, /\basap\b/i, /\btoday\b/i, /\bemergency\b/i, /\bfast(?:er)?\b/i, /\bas soon as possible\b/i],
  },
  {
    code: 'verification_bypass',
    label: 'Request to bypass a normal check',
    explanation: 'The request explicitly asks for an established verification step to be skipped or overridden.',
    patterns: [/\bskip (?:the )?(?:usual|normal|standard) (?:check|verification|call(?:-back|back)?)\b/i, /\bdo not call\b/i, /\bdon't call\b/i, /\bno callback\b/i, /\boverride (?:the )?(?:usual|normal|standard)\b/i, /\bbypass (?:the )?(?:usual|normal|standard)\b/i],
  },
  {
    code: 'authority_pressure',
    label: 'Executive-approval claim',
    explanation: 'The ticket invokes senior authority; the claim still needs to be checked through the approved process.',
    patterns: [/\b(?:ceo|cfo|director|executive)(?:\s+\w+){0,2}\s+(?:has\s+)?approved\b/i, /\bapproved by (?:the )?(?:ceo|cfo|director|executive)\b/i, /\bthe boss approved\b/i],
  },
  {
    code: 'new_destination',
    label: 'New or changed contact/destination',
    explanation: 'A newly supplied contact route or destination should not be treated as independent proof.',
    patterns: [/\bnew (?:phone|mobile|number|email|contact|bank account|account details|payment destination)\b/i, /\bnewly supplied (?:phone|mobile|number|email|contact|bank account|payment destination)\b/i, /\bnew contact (?:number|details|route)\b/i, /\bsend (?:it|the code|the reset) to my new\b/i, /\bdifferent bank account\b/i, /\bupdated bank details\b/i],
  },
];

function getMatch(text, pattern) {
  const match = pattern.exec(text);
  if (!match) return null;
  return { phrase: match[0], index: match.index };
}

function makeExcerpt(text, index, phraseLength) {
  const start = Math.max(0, index - 48);
  const end = Math.min(text.length, index + phraseLength + 48);
  const excerpt = text.slice(start, end).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${excerpt}${end < text.length ? '…' : ''}`;
}

/** Flatten Jira's Atlassian Document Format without persisting the source text. */
export function flattenAdf(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(flattenAdf).filter(Boolean).join(' ');
  if (typeof value !== 'object') return '';
  if (value.type === 'text' && typeof value.text === 'string') return value.text;
  if (value.type === 'hardBreak') return '\n';
  const ownText = typeof value.attrs?.text === 'string' ? value.attrs.text : '';
  const children = Array.isArray(value.content) ? value.content.map(flattenAdf).filter(Boolean).join(' ') : '';
  return [ownText, children].filter(Boolean).join(' ');
}

export function classifyRequest(text) {
  const hits = CLASSIFIERS.map((entry) => ({
    type: entry.type,
    matches: entry.strong.map((pattern) => getMatch(text, pattern)).filter(Boolean),
  })).filter((entry) => entry.matches.length > 0);

  // Multiple distinct sensitive categories are ambiguous and must be human-classified.
  if (hits.length !== 1) {
    return { requestType: 'unknown', confidence: 'low', candidates: hits.map((hit) => hit.type) };
  }

  return { requestType: hits[0].type, confidence: 'rule-match', candidates: [hits[0].type] };
}

export function detectRiskSignals(summary = '', description = '') {
  const fields = [
    { name: 'summary', value: summary },
    { name: 'description', value: description },
  ];
  const signals = [];

  for (const rule of SIGNAL_RULES) {
    let best = null;
    for (const field of fields) {
      if (!field.value) continue;
      for (const pattern of rule.patterns) {
        const match = getMatch(field.value, pattern);
        if (match && (!best || match.index < best.index)) {
          best = { ...match, field: field.name, sourceText: field.value };
        }
      }
      if (best) break;
    }
    if (best) {
      signals.push({
        code: rule.code,
        label: rule.label,
        explanation: rule.explanation,
        matchedText: best.phrase,
        sourceField: best.field,
        excerpt: makeExcerpt(best.sourceText, best.index, best.phrase.length),
      });
    }
  }
  return signals;
}

export function isHighImpactRequest(text = '') {
  return /\b(?:admin(?:istrator)?|privileged|finance|payroll|production|root access|superuser)\b/i.test(text);
}

export function getApplicableControls(requestType, highImpact = false) {
  const policy = POLICIES[requestType];
  if (!policy) return [];
  return policy.controls.filter((control) => !control.conditional || (control.conditional === 'highImpact' && highImpact));
}

export function assessRequest({ summary = '', description = '', requestTypeOverride, currentState = {}, now = new Date() }) {
  const fullText = `${summary}\n${description}`.trim();
  const detected = classifyRequest(fullText);
  const requestType = requestTypeOverride === 'unknown'
    ? 'unknown'
    : requestTypeOverride && (requestTypeOverride === 'not_covered' || POLICIES[requestTypeOverride])
      ? requestTypeOverride
      : detected.requestType;
  const signals = detectRiskSignals(summary, description);
  const highImpact = isHighImpactRequest(fullText);

  if (requestType === 'unknown') {
    return {
      requestType,
      requestTypeLabel: 'Manual classification required',
      classificationConfidence: requestTypeOverride === 'unknown' ? 'manual' : detected.confidence,
      classificationCandidates: detected.candidates,
      policyVersion: POLICY_VERSION,
      status: 'MANUAL CLASSIFICATION REQUIRED',
      statusCode: 'MANUAL_CLASSIFICATION_REQUIRED',
      explanation: 'CaseSeal could not confidently match this ticket to one supported request type. Choose the correct type or leave it for manual handling.',
      signals,
      controls: [],
      completedCount: 0,
      requiredCount: 0,
      lastAssessedAt: now.toISOString(),
    };
  }

  if (requestType === 'not_covered' || !POLICIES[requestType]) {
    return {
      requestType: 'not_covered',
      requestTypeLabel: 'Not covered by current policy',
      classificationConfidence: detected.confidence,
      classificationCandidates: detected.candidates,
      policyVersion: POLICY_VERSION,
      status: 'NOT COVERED BY CURRENT POLICY',
      statusCode: 'NOT_COVERED',
      explanation: 'No CaseSeal example policy applies. Follow your organisation’s approved process.',
      signals,
      controls: [],
      completedCount: 0,
      requiredCount: 0,
      lastAssessedAt: now.toISOString(),
    };
  }

  const policy = POLICIES[requestType];
  const controls = getApplicableControls(requestType, highImpact).map((control) => {
    const latest = currentState[control.id];
    const complete = latest?.eventType === 'CHECK_RECORDED';
    return {
      id: control.id,
      title: control.title,
      detail: control.detail,
      critical: control.critical,
      complete,
      evidenceReference: complete ? latest.evidenceReference : '',
      reviewerName: complete ? latest.reviewerName : '',
      reviewedAt: complete ? latest.timestamp : '',
      reviewerAccountId: complete ? latest.reviewerAccountId : '',
      revokedReason: latest?.eventType === 'CHECK_REVOKED' ? latest.reason : '',
    };
  });

  const completedCount = controls.filter((control) => control.complete).length;
  const missingCount = controls.length - completedCount;
  let statusCode = 'HOLD';
  let status = 'HOLD — controls missing';
  let explanation = 'One or more required controls have no current human attestation with an evidence reference.';

  if (completedCount > 0 && missingCount > 0) {
    statusCode = 'REVIEW';
    status = 'REVIEW — evidence incomplete';
    explanation = 'Some controls have been attested, but at least one required control remains incomplete.';
  } else if (missingCount === 0 && controls.length > 0) {
    statusCode = 'CONTROLS_RECORDED';
    status = 'CONTROLS RECORDED — human decision required';
    explanation = 'All example controls have a human attestation and evidence reference. This is not an approval or a guarantee that the action is safe.';
  }

  return {
    requestType,
    requestTypeLabel: policy.label,
    classificationConfidence: requestTypeOverride ? 'human-selected' : detected.confidence,
    classificationCandidates: detected.candidates,
    policyVersion: POLICY_VERSION,
    status,
    statusCode,
    explanation,
    signals,
    highImpact,
    controls,
    completedCount,
    requiredCount: controls.length,
    lastAssessedAt: now.toISOString(),
  };
}

/**
 * Evidence references are deliberately identifiers, not free-form notes.
 * This reduces the chance that users paste credentials or personal data.
 */
export function validateEvidenceReference(value) {
  if (typeof value !== 'string') return { valid: false, message: 'Enter a short reference from your approved verification process.' };
  const reference = value.trim();
  if (reference.length < 3 || reference.length > 80) {
    return { valid: false, message: 'Use a reference between 3 and 80 characters.' };
  }
  if (/@|\b(?:password|passcode|secret|token|api[-_ ]?key|cvv|security code)\b/i.test(reference)) {
    return { valid: false, message: 'Do not enter emails, credentials, tokens, or security codes. Use a redacted record ID instead.' };
  }
  if (/(?:\+?\d[\d\s().-]{7,}\d)/.test(reference) || /\b\d{13,19}\b/.test(reference)) {
    return { valid: false, message: 'This looks like a phone, account, or payment number. Use a redacted reference ID instead.' };
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/ -]*$/.test(reference)) {
    return { valid: false, message: 'Use letters, numbers, spaces, and simple reference separators only.' };
  }
  return { valid: true, value: reference };
}
