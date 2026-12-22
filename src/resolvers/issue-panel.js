import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import { randomUUID } from 'crypto';
import {
  assessRequest,
  flattenAdf,
  getApplicableControls,
  validateEvidenceReference,
  validateDistinctApprover,
  validateRevocationReason,
} from '../engine/assessment.mjs';
import { POLICIES, POLICY_VERSION } from '../engine/policies.mjs';

const resolver = new Resolver();
const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,19}-\d{1,9}$/i;
const MAX_AUDIT_EVENTS = 100;
const MAX_HISTORY_DISPLAY = 12;

function validateIssueKey(issueKey) {
  if (typeof issueKey !== 'string' || !ISSUE_KEY_PATTERN.test(issueKey.trim())) {
    throw new Error('A valid Jira issue key is required, for example OPS-123.');
  }
  return issueKey.trim().toUpperCase();
}

function toPlainIssue(issue) {
  const summary = String(issue?.fields?.summary || '').slice(0, 500);
  const description = flattenAdf(issue?.fields?.description).slice(0, 6000);
  return {
    issueKey: issue.key,
    summary,
    description,
    issueType: issue?.fields?.issuetype?.name || 'Issue',
  };
}

async function fetchIssueAsUser(issueKey) {
  const response = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,issuetype`,
    { headers: { Accept: 'application/json' } }
  );

  if (response.status === 401 || response.status === 403) {
    throw new Error('You do not have permission to view this Jira issue. CaseSeal has not stored any ticket data.');
  }
  if (response.status === 404) {
    throw new Error('The Jira issue could not be found or is not visible to your account.');
  }
  if (!response.ok) {
    throw new Error(`Jira could not load this issue (HTTP ${response.status}). Try again or contact your Jira administrator.`);
  }
  return response.json();
}

function getReviewerName(accountId) {
  // Avoid a broader profile-read scope. A short account-ID suffix distinguishes
  // reviewers in the audit UI without exposing full Jira account IDs to clients.
  return `Jira reviewer · ${String(accountId || '').slice(-6) || 'unknown'}`;
}

function issueStoragePrefix(issueKey) {
  return `caseseal:${issueKey}:`;
}

function currentControlKey(issueKey, requestType, generationId, controlId) {
  // Every classification change starts a fresh review generation. Historical checks
  // remain in the event log but cannot silently reactivate if the type changes back.
  return `${issueStoragePrefix(issueKey)}current:${generationId}:${requestType}:${controlId}`;
}

function eventKey(issueKey, timestamp, eventId) {
  // Forge KVS key queries are lexicographically ascending. Invert the fixed-width
  // millisecond timestamp so the first page contains the newest audit events.
  const parsedTimestamp = Date.parse(timestamp);
  if (!Number.isFinite(parsedTimestamp)) throw new Error('A valid event timestamp is required.');
  const reverseTimestamp = String(9_999_999_999_999 - parsedTimestamp).padStart(13, '0');
  return `${issueStoragePrefix(issueKey)}event:${reverseTimestamp}:${eventId}`;
}

function classificationKey(issueKey) {
  return `${issueStoragePrefix(issueKey)}classification`;
}

function isValidRequestType(value) {
  return value === 'unknown' || value === 'not_covered' || Boolean(POLICIES[value]);
}

async function readSavedClassification(issueKey) {
  const saved = await kvs.get(classificationKey(issueKey));
  if (!isValidRequestType(saved?.requestType)) return undefined;
  return { requestType: saved.requestType, generationId: String(saved.generationId || 'legacy') };
}

async function assertSelectedRequestType(issue, issueKey, requestedType, expectedGenerationId) {
  const saved = await readSavedClassification(issueKey);
  if (saved && saved.requestType !== requestedType) {
    throw new Error('The selected request type has changed. Refresh the panel before recording or revoking a check.');
  }

  const currentGeneration = saved?.generationId || 'auto';
  if (expectedGenerationId !== currentGeneration) {
    throw new Error('This panel is showing an older review generation. Refresh CaseSeal before recording or revoking a check.');
  }

  if (!saved) {
    const plainIssue = toPlainIssue(issue);
    const detected = assessRequest({ summary: plainIssue.summary, description: plainIssue.description });
    if (detected.requestType !== requestedType) {
      throw new Error('Save your manual request-type selection before recording a check.');
    }
  }

  // Return the exact generation validated above. A subsequent reclassification makes
  // this generation historical, so writes made from this snapshot cannot reactivate.
  return { requestType: requestedType, generationId: currentGeneration };
}

async function persistEventAndPointer(issueKey, timestamp, eventId, event, pointerKey) {
  // Keep the immutable audit event and its current-state pointer in one transaction.
  // A failed write cannot leave a pointer without its matching event (or vice versa).
  await kvs.transact()
    .set(eventKey(issueKey, timestamp, eventId), event)
    .set(pointerKey, event)
    .execute();
}

async function readAuditEvents(issueKey) {
  const prefix = `${issueStoragePrefix(issueKey)}event:`;
  try {
    const response = await kvs.query()
      .where('key', WhereConditions.beginsWith(prefix))
      .limit(MAX_AUDIT_EVENTS)
      .getMany();
    const results = response?.results || [];
    return {
      events: results
        .map((entry) => entry.value)
        .filter((event) => event && typeof event === 'object' && event.issueKey === issueKey)
        .sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))),
      available: true,
      truncated: Boolean(response?.nextCursor),
    };
  } catch (error) {
    // Do not misreport an unavailable history query as an empty audit trail.
    console.error('CaseSeal audit history query failed:', error?.message || error);
    return { events: [], available: false, truncated: false };
  }
}

async function readCurrentState(issueKey, requestType, generationId, controls) {
  const entries = await Promise.all(controls.map(async (control) => [
    control.id,
    await kvs.get(currentControlKey(issueKey, requestType, generationId, control.id)),
  ]));
  return Object.fromEntries(entries.filter(([, value]) => value));
}

async function buildReview(issue, requestTypeOverride, accountId, extraEvent) {
  const plainIssue = toPlainIssue(issue);
  const savedClassification = await readSavedClassification(plainIssue.issueKey);
  const effectiveOverride = requestTypeOverride || savedClassification?.requestType;
  const generationId = savedClassification?.generationId || 'auto';
  const initialAssessment = assessRequest({
    summary: plainIssue.summary,
    description: plainIssue.description,
    requestTypeOverride: effectiveOverride,
  });
  const applicableControls = getApplicableControls(
    initialAssessment.requestType,
    initialAssessment.highImpact
  );
  const currentState = await readCurrentState(plainIssue.issueKey, initialAssessment.requestType, generationId, applicableControls);
  if (extraEvent?.controlId) currentState[extraEvent.controlId] = extraEvent;

  const assessment = assessRequest({
    summary: plainIssue.summary,
    description: plainIssue.description,
    requestTypeOverride: effectiveOverride,
    currentState,
  });

  const audit = await readAuditEvents(plainIssue.issueKey);
  let history = audit.events;
  if (extraEvent && !history.some((entry) => entry.eventId === extraEvent.eventId)) {
    history.push(extraEvent);
  }
  history = history.sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
  const hasCurrentControlRecords = Object.values(currentState).some((event) => event?.eventType === 'CHECK_RECORDED' || event?.eventType === 'CHECK_REVOKED');
  const presentationAssessment = {
    ...assessment,
    controls: assessment.controls.map(({ reviewerAccountId, ...control }) => ({
      ...control,
      canRevoke: Boolean(accountId && reviewerAccountId && reviewerAccountId === accountId),
    })),
  };

  return {
    generationId,
    issue: {
      issueKey: plainIssue.issueKey,
      summary: plainIssue.summary,
      issueType: plainIssue.issueType,
    },
    assessment: presentationAssessment,
    historyAvailable: audit.available,
    historyTruncated: audit.truncated,
    hasCurrentControlRecords,
    history: history.slice(-MAX_HISTORY_DISPLAY).reverse().map((event) => ({
      eventId: event.eventId,
      eventType: event.eventType,
      requestType: event.requestType,
      controlTitle: event.controlTitle,
      evidenceReference: event.evidenceReference || '',
      reason: event.reason || '',
      reviewerName: event.reviewerName || 'Jira reviewer',
      timestamp: event.timestamp,
    })),
  };
}

async function requireIssueContext(payload, context) {
  const contextualKey = context?.extension?.issue?.key || context?.issueKey;
  const suppliedKey = payload?.issueKey;
  if (contextualKey && suppliedKey && String(contextualKey).toUpperCase() !== String(suppliedKey).toUpperCase()) {
    throw new Error('The requested issue does not match the Jira issue currently open. Refresh the panel and try again.');
  }
  const issueKey = validateIssueKey(contextualKey || suppliedKey);
  const issue = await fetchIssueAsUser(issueKey);
  return { issue, issueKey, accountId: context?.accountId || null };
}

resolver.define('getReview', async ({ payload, context }) => {
  const { issue } = await requireIssueContext(payload, context);
  return buildReview(issue, undefined, context?.accountId);
});

resolver.define('setClassification', async ({ payload, context }) => {
  const { issue, issueKey, accountId } = await requireIssueContext(payload, context);
  if (!accountId) throw new Error('CaseSeal could not identify the signed-in reviewer. Refresh Jira and try again.');

  const requestType = payload?.requestType;
  if (!isValidRequestType(requestType)) throw new Error('Choose a valid CaseSeal request type.');

  const timestamp = new Date().toISOString();
  const eventId = randomUUID();
  const generationId = randomUUID();
  const event = {
    eventId,
    eventType: 'CLASSIFICATION_SET',
    issueKey,
    requestType,
    generationId,
    policyVersion: POLICY_VERSION,
    controlTitle: `Request type set to ${requestType === 'unknown' ? 'manual classification' : requestType === 'not_covered' ? 'not covered' : POLICIES[requestType].label}`,
    reviewerAccountId: accountId,
    reviewerName: getReviewerName(accountId),
    timestamp,
  };

  await kvs.transact()
    .set(eventKey(issueKey, timestamp, eventId), event)
    .set(classificationKey(issueKey), { requestType, generationId, eventId, reviewerAccountId: accountId, timestamp })
    .execute();

  return buildReview(issue, requestType, accountId, event);
});

resolver.define('recordCheck', async ({ payload, context }) => {
  const { issue, issueKey, accountId } = await requireIssueContext(payload, context);
  if (!accountId) throw new Error('CaseSeal could not identify the signed-in reviewer. Refresh Jira and try again.');

  const requestType = payload?.requestType;
  if (!POLICIES[requestType]) throw new Error('Choose a supported request type before recording a check.');
  const classification = await assertSelectedRequestType(issue, issueKey, requestType, payload?.generationId);

  const plainIssue = toPlainIssue(issue);
  const baseAssessment = assessRequest({
    summary: plainIssue.summary,
    description: plainIssue.description,
    requestTypeOverride: requestType,
  });
  const controls = getApplicableControls(requestType, baseAssessment.highImpact);
  const control = controls.find((item) => item.id === payload?.controlId);
  if (!control) throw new Error('This control is not part of the selected policy for this issue. Refresh the panel and try again.');

  const generationId = classification.generationId;
  const currentState = await readCurrentState(issueKey, requestType, generationId, controls);
  if (currentState[control.id]?.eventType === 'CHECK_RECORDED') {
    throw new Error('This control already has an active attestation. Revoke it before recording a replacement.');
  }
  const reviewerSeparation = validateDistinctApprover(control.id, accountId, currentState);
  if (!reviewerSeparation.valid) throw new Error(reviewerSeparation.message);

  const validation = validateEvidenceReference(payload?.evidenceReference);
  if (!validation.valid) throw new Error(validation.message);

  const timestamp = new Date().toISOString();
  const eventId = randomUUID();
  const event = {
    eventId,
    eventType: 'CHECK_RECORDED',
    issueKey,
    requestType,
    generationId,
    policyVersion: baseAssessment.policyVersion,
    controlId: control.id,
    controlTitle: control.title,
    evidenceReference: validation.value,
    reviewerAccountId: accountId,
    reviewerName: getReviewerName(accountId),
    timestamp,
  };

  // UUID event IDs provide a unique history key. The transaction commits the event
  // and current checklist pointer together; the pointer remains strongly consistent.
  await persistEventAndPointer(
    issueKey, timestamp, eventId, event,
    currentControlKey(issueKey, requestType, generationId, control.id)
  );

  return buildReview(issue, requestType, accountId, event);
});

resolver.define('revokeCheck', async ({ payload, context }) => {
  const { issue, issueKey, accountId } = await requireIssueContext(payload, context);
  if (!accountId) throw new Error('CaseSeal could not identify the signed-in reviewer. Refresh Jira and try again.');

  const requestType = payload?.requestType;
  if (!POLICIES[requestType]) throw new Error('Choose a supported request type before revoking a check.');
  const classification = await assertSelectedRequestType(issue, issueKey, requestType, payload?.generationId);

  const plainIssue = toPlainIssue(issue);
  const baseAssessment = assessRequest({
    summary: plainIssue.summary,
    description: plainIssue.description,
    requestTypeOverride: requestType,
  });
  const controls = getApplicableControls(requestType, baseAssessment.highImpact);
  const control = controls.find((item) => item.id === payload?.controlId);
  if (!control) throw new Error('This control is not part of the selected policy for this issue.');

  const generationId = classification.generationId;
  const currentState = await readCurrentState(issueKey, requestType, generationId, controls);
  const currentAttestation = currentState[control.id];
  if (currentAttestation?.eventType !== 'CHECK_RECORDED') {
    throw new Error('There is no active attestation to revoke. Refresh the panel and try again.');
  }
  if (currentAttestation.reviewerAccountId !== accountId) {
    throw new Error('Only the Jira user who recorded this attestation can revoke it.');
  }

  const reasonValidation = validateRevocationReason(payload?.reason);
  if (!reasonValidation.valid) throw new Error(reasonValidation.message);
  const reason = reasonValidation.value;

  const timestamp = new Date().toISOString();
  const eventId = randomUUID();
  const event = {
    eventId,
    eventType: 'CHECK_REVOKED',
    issueKey,
    requestType,
    generationId,
    policyVersion: baseAssessment.policyVersion,
    controlId: control.id,
    controlTitle: control.title,
    reason,
    reviewerAccountId: accountId,
    reviewerName: getReviewerName(accountId),
    timestamp,
  };

  await persistEventAndPointer(
    issueKey, timestamp, eventId, event,
    currentControlKey(issueKey, requestType, generationId, control.id)
  );

  return buildReview(issue, requestType, accountId, event);
});

export const handler = resolver.getDefinitions();
