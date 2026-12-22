import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessRequest,
  classifyRequest,
  detectRiskSignals,
  validateEvidenceReference,
  validateDistinctApprover,
  validateRevocationReason,
} from './assessment.mjs';

test('classifies payout changes from strong phrases', () => {
  const result = classifyRequest('Urgent: Update supplier payout bank details');
  assert.equal(result.requestType, 'payout_change');
});

test('classifies MFA resets without confusing the administrator context', () => {
  const result = classifyRequest('Reset MFA for finance administrator');
  assert.equal(result.requestType, 'account_recovery');
});

test('classifies all supported policies', () => {
  assert.equal(classifyRequest('Grant admin access to the production system').requestType, 'privileged_access');
  assert.equal(classifyRequest('Customer refund for order 123').requestType, 'refund_credit');
  assert.equal(classifyRequest('Release laptop equipment to the contractor').requestType, 'asset_release');
});

test('ambiguous and unsupported requests require manual classification', () => {
  assert.equal(classifyRequest('Please help with this request').requestType, 'unknown');
  assert.equal(classifyRequest('Refund and reset MFA').requestType, 'unknown');
});

test('detects exact urgency, bypass, authority and new destination signals', () => {
  const signals = detectRiskSignals(
    'Urgent: Change supplier bank details',
    'The CEO approved it. Please skip the usual call-back and send the reset to my new email.'
  );
  assert.deepEqual(signals.map((signal) => signal.code), [
    'urgency', 'verification_bypass', 'authority_pressure', 'new_destination',
  ]);
  assert.equal(signals[0].matchedText.toLowerCase(), 'urgent');
  assert.equal(signals[1].matchedText.toLowerCase(), 'skip the usual call-back');
  assert.equal(signals[1].sourceField, 'description');
  assert.equal(signals[2].matchedText.toLowerCase(), 'ceo approved');
});

test('payout request with no checks is held', () => {
  const assessment = assessRequest({ summary: 'Update supplier payout bank details' });
  assert.equal(assessment.statusCode, 'HOLD');
  assert.equal(assessment.requiredCount, 3);
});

test('partially attested controls require review', () => {
  const assessment = assessRequest({
    summary: 'Update supplier payout bank details',
    currentState: { trusted_channel: { eventType: 'CHECK_RECORDED', evidenceReference: 'CALL-2026-01' } },
  });
  assert.equal(assessment.statusCode, 'REVIEW');
  assert.equal(assessment.completedCount, 1);
});

test('revoked attestations no longer satisfy a verification control', () => {
  const assessment = assessRequest({
    summary: 'Update supplier payout bank details',
    currentState: { trusted_channel: { eventType: 'CHECK_REVOKED', reason: 'Wrong reference' } },
  });
  assert.equal(assessment.completedCount, 0);
  assert.equal(assessment.statusCode, 'HOLD');
});

test('all attested controls still require a human decision', () => {
  const state = Object.fromEntries(['trusted_channel', 'independent_validation', 'second_approver'].map((id) => [
    id, { eventType: 'CHECK_RECORDED', evidenceReference: `REF-${id}` },
  ]));
  const assessment = assessRequest({ summary: 'Update supplier payout bank details', currentState: state });
  assert.equal(assessment.statusCode, 'CONTROLS_RECORDED');
  assert.match(assessment.status, /human decision required/);
});

test('second approval is added for high-impact MFA resets only', () => {
  const ordinary = assessRequest({ summary: 'Reset MFA for a user' });
  const privileged = assessRequest({ summary: 'Reset MFA for finance administrator' });
  assert.equal(ordinary.requiredCount, 2);
  assert.equal(privileged.requiredCount, 3);
});

test('evidence references reject emails, tokens and long numeric data', () => {
  assert.equal(validateEvidenceReference('CALL-2026-014').valid, true);
  assert.equal(validateEvidenceReference('person@example.com').valid, false);
  assert.equal(validateEvidenceReference('sk-secret-token').valid, false);
  assert.equal(validateEvidenceReference('1234567890123456').valid, false);
});


test('manual classification can explicitly keep an otherwise detectable request in manual review', () => {
  const assessment = assessRequest({
    summary: 'Update supplier payout bank details',
    requestTypeOverride: 'unknown',
  });
  assert.equal(assessment.statusCode, 'MANUAL_CLASSIFICATION_REQUIRED');
  assert.equal(assessment.requestType, 'unknown');
});

test('second approver must be a different Jira reviewer', () => {
  const existing = {
    trusted_channel: { eventType: 'CHECK_RECORDED', controlId: 'trusted_channel', reviewerAccountId: 'user-a' },
    independent_validation: { eventType: 'CHECK_RECORDED', controlId: 'independent_validation', reviewerAccountId: 'user-a' },
  };
  assert.equal(validateDistinctApprover('second_approver', 'user-a', existing).valid, false);
  assert.equal(validateDistinctApprover('second_approver', 'user-b', existing).valid, true);
  assert.equal(validateDistinctApprover('manager_approval', 'user-a', existing).valid, false);
});

test('a second approver cannot complete another control under the same Jira account', () => {
  const existing = {
    second_approver: { eventType: 'CHECK_RECORDED', controlId: 'second_approver', reviewerAccountId: 'user-b' },
  };
  assert.equal(validateDistinctApprover('trusted_channel', 'user-b', existing).valid, false);
  assert.equal(validateDistinctApprover('trusted_channel', 'user-c', existing).valid, true);
});


test('revoking a check does not let the same reviewer switch roles and approve it', () => {
  const existing = {
    trusted_channel: { eventType: 'CHECK_REVOKED', controlId: 'trusted_channel', reviewerAccountId: 'user-a' },
  };
  assert.equal(validateDistinctApprover('second_approver', 'user-a', existing).valid, false);
  assert.equal(validateDistinctApprover('second_approver', 'user-b', existing).valid, true);
});

test('revocation reasons reject sensitive data and accept short redacted explanations', () => {
  assert.equal(validateRevocationReason('Evidence reference was incorrect').valid, true);
  assert.equal(validateRevocationReason('Use account 1234567890123456').valid, false);
  assert.equal(validateRevocationReason('Password token included').valid, false);
});


test('risk signals include fast handling and newly supplied contact routes', () => {
  const signals = detectRiskSignals('Fast MFA reset', 'Send it to my newly supplied contact route.');
  assert.deepEqual(signals.map((signal) => signal.code), ['urgency', 'new_destination']);
});


test('an explicit manual override is labelled manual rather than rule-matched', () => {
  const assessment = assessRequest({
    summary: 'Update supplier payout bank details',
    requestTypeOverride: 'unknown',
  });
  assert.equal(assessment.classificationConfidence, 'manual');
});
