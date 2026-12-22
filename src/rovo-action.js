import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { assessRequest, flattenAdf, getApplicableControls } from './engine/assessment.mjs';
import { POLICIES } from './engine/policies.mjs';

const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,19}-\d{1,9}$/i;

function resolveIssueReference(payload) {
  // Jira context can contain a numeric issueKey plus issueId; never trust an LLM-extracted input over it.
  const jiraContext = payload?.context?.jira;
  const contextualKey = typeof jiraContext?.issueKey === 'string' && ISSUE_KEY_PATTERN.test(jiraContext.issueKey.trim())
    ? jiraContext.issueKey.trim().toUpperCase()
    : null;
  const contextualId = /^\d+$/.test(String(jiraContext?.issueId ?? '')) ? String(jiraContext.issueId) : null;
  const suppliedKey = typeof payload?.issueKey === 'string' && ISSUE_KEY_PATTERN.test(payload.issueKey.trim())
    ? payload.issueKey.trim().toUpperCase()
    : null;

  if (contextualKey) {
    if (suppliedKey && suppliedKey !== contextualKey) {
      throw new Error('The supplied issue key does not match the Jira issue currently in context. Open the correct issue and try again.');
    }
    return { identifier: contextualKey, expectedKey: contextualKey };
  }

  if (contextualId) return { identifier: contextualId, expectedKey: suppliedKey };
  if (suppliedKey) return { identifier: suppliedKey, expectedKey: suppliedKey };
  throw new Error('Open a Jira issue or provide a valid issue key such as OPS-123.');
}

async function readIssue(issueReference) {
  const response = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueReference.identifier}?fields=summary,description,issuetype`,
    { headers: { Accept: 'application/json' } }
  );
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    throw new Error('The issue is unavailable to the current user. CaseSeal cannot assess an issue the user cannot access.');
  }
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status} while loading the requested issue.`);
  const issue = await response.json();
  const actualKey = String(issue?.key || '').toUpperCase();
  if (!ISSUE_KEY_PATTERN.test(actualKey)) throw new Error('Jira did not return a valid issue key.');
  if (issueReference.expectedKey && actualKey !== issueReference.expectedKey) {
    throw new Error('The supplied issue key does not match the Jira issue currently in context.');
  }
  return issue;
}

async function readCurrentState(issueKey, requestType, generationId, controls) {
  const entries = await Promise.all(controls.map(async (control) => {
    const value = await kvs.get(`caseseal:${issueKey}:current:${generationId}:${requestType}:${control.id}`);
    return [control.id, value];
  }));
  return Object.fromEntries(entries.filter(([, value]) => value));
}

async function readSavedClassification(issueKey) {
  const saved = await kvs.get(`caseseal:${issueKey}:classification`);
  const valid = saved?.requestType === 'unknown' || saved?.requestType === 'not_covered' || Boolean(POLICIES[saved?.requestType]);
  return valid ? { requestType: saved.requestType, generationId: String(saved.generationId || 'legacy') } : undefined;
}

/**
 * Read-only Rovo action. It never transitions, edits, approves, or comments on Jira issues.
 */
export async function reviewIssue(payload) {
  const issueReference = resolveIssueReference(payload);
  const issue = await readIssue(issueReference);
  const issueKey = String(issue.key).toUpperCase();
  const summary = String(issue?.fields?.summary || '').slice(0, 500);
  const description = flattenAdf(issue?.fields?.description).slice(0, 6000);
  const savedClassification = await readSavedClassification(issueKey);
  const generationId = savedClassification?.generationId || 'auto';
  const requestTypeOverride = savedClassification?.requestType;
  const initial = assessRequest({ summary, description, requestTypeOverride });
  const controls = getApplicableControls(initial.requestType, initial.highImpact);
  const currentState = await readCurrentState(issueKey, initial.requestType, generationId, controls);
  const assessment = assessRequest({ summary, description, requestTypeOverride, currentState });

  return {
    issueKey,
    summary,
    issueType: issue?.fields?.issuetype?.name || 'Issue',
    requestType: assessment.requestTypeLabel,
    status: assessment.status,
    statusCode: assessment.statusCode,
    explanation: assessment.explanation,
    policyVersion: assessment.policyVersion,
    classificationConfidence: assessment.classificationConfidence,
    matchedSignals: assessment.signals.map((signal) => ({
      label: signal.label,
      matchedText: signal.matchedText,
      sourceField: signal.sourceField,
      excerpt: signal.excerpt,
      explanation: signal.explanation,
    })),
    controls: assessment.controls.map((control) => ({
      title: control.title,
      status: control.complete ? 'ATTESTED' : 'MISSING',
      evidenceReference: control.evidenceReference || null,
      reviewer: control.reviewerName || null,
      attestedAt: control.reviewedAt || null,
      detail: control.detail,
    })),
    completedCount: assessment.completedCount,
    requiredCount: assessment.requiredCount,
    humanDecisionRequired: true,
    readOnly: true,
    safetyBoundary: 'CaseSeal is a decision-support and evidence-recording tool. Keyword signals are context, not proof of fraud. Recorded checks are human attestations, not independent identity verification or approval. Do not execute or approve the requested action.',
  };
}
