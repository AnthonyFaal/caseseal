import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ForgeReconciler, {
  Button,
  Heading,
  HelperMessage,
  Inline,
  Label,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  Textfield,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { REQUEST_TYPE_OPTIONS } from '../../engine/policies.mjs';

function inputValue(change) {
  if (typeof change === 'string') return change;
  return change?.target?.value ?? '';
}

function statusAppearance(statusCode) {
  if (statusCode === 'HOLD') return 'danger';
  if (statusCode === 'REVIEW' || statusCode === 'MANUAL_CLASSIFICATION_REQUIRED') return 'warning';
  if (statusCode === 'CONTROLS_RECORDED') return 'success';
  return 'neutral';
}

const App = () => {
  const productContext = useProductContext();
  const issueKey =
    productContext?.extension?.issue?.key ||
    productContext?.extension?.request?.key ||
    productContext?.request?.key;
  const [review, setReview] = useState(null);
  const [requestType, setRequestType] = useState('');
  const [evidenceInputs, setEvidenceInputs] = useState({});
  const [revokeReasons, setRevokeReasons] = useState({});
  const [busyControl, setBusyControl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedOption = useMemo(
    () => REQUEST_TYPE_OPTIONS.find((option) => option.value === requestType) || null,
    [requestType]
  );

  const refresh = useCallback(async (key) => {
    if (!key) return;
    setLoading(true);
    setError('');
    try {
      const result = await invoke('getReview', { issueKey: key });
      setReview(result);
      setRequestType(result?.assessment?.requestType || 'unknown');
    } catch (caught) {
      setError(caught?.message || 'CaseSeal could not load this issue. Refresh Jira and try again.');
      setReview(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const contextReady = Boolean(productContext);
  useEffect(() => {
    if (issueKey) refresh(issueKey);
    else if (contextReady) setLoading(false);
  }, [issueKey, contextReady, refresh]);

  const changeRequestType = useCallback(async (option) => {
    const nextType = option?.value || 'unknown';
    setRequestType(nextType);
    setEvidenceInputs({});
    setLoading(true);
    setError('');
    setNotice('Saving your classification choice to the audit trail…');
    try {
      const result = await invoke('setClassification', { issueKey, requestType: nextType });
      setReview(result);
      setRequestType(result?.assessment?.requestType || nextType);
      setNotice('Classification saved. The same selection is used by the CaseSeal Reviewer agent.');
    } catch (caught) {
      setError(caught?.message || 'The classification could not be saved.');
      await refresh(issueKey);
    } finally {
      setLoading(false);
    }
  }, [issueKey, refresh]);

  const recordCheck = useCallback(async (control) => {
    const reference = evidenceInputs[control.id] || '';
    setBusyControl(control.id);
    setError('');
    setNotice('');
    try {
      const result = await invoke('recordCheck', {
        issueKey,
        requestType,
        generationId: review?.generationId,
        controlId: control.id,
        evidenceReference: reference,
      });
      setReview(result);
      setEvidenceInputs((previous) => ({ ...previous, [control.id]: '' }));
      setNotice(`Attestation recorded for “${control.title}”. The human decision is still required.`);
    } catch (caught) {
      setError(caught?.message || 'The attestation could not be saved.');
    } finally {
      setBusyControl('');
    }
  }, [evidenceInputs, issueKey, requestType, review?.generationId]);

  const revokeCheck = useCallback(async (control) => {
    const reason = revokeReasons[control.id] || '';
    setBusyControl(control.id);
    setError('');
    setNotice('');
    try {
      const result = await invoke('revokeCheck', {
        issueKey,
        requestType,
        generationId: review?.generationId,
        controlId: control.id,
        reason,
      });
      setReview(result);
      setRevokeReasons((previous) => ({ ...previous, [control.id]: '' }));
      setNotice(`The attestation for “${control.title}” was revoked. The earlier event remains in the audit history.`);
    } catch (caught) {
      setError(caught?.message || 'The attestation could not be revoked.');
    } finally {
      setBusyControl('');
    }
  }, [issueKey, requestType, revokeReasons, review?.generationId]);

  if (!issueKey && !loading) {
    return <SectionMessage appearance="warning"><Text>CaseSeal needs an active Jira issue. Open this panel from a Jira issue view.</Text></SectionMessage>;
  }

  if (loading && !review) {
    return <Stack space="space.200"><Spinner /><Text>Loading the current Jira issue and its CaseSeal review…</Text></Stack>;
  }

  if (error && !review) {
    return (
      <Stack space="space.200">
        <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>
        <Button appearance="primary" onClick={() => refresh(issueKey)}>Try again</Button>
      </Stack>
    );
  }

  if (!review) return null;

  const assessment = review.assessment;
  return (
    <Stack space="space.300">
      <Stack space="space.050">
        <Heading as="h2" size="large">CaseSeal</Heading>
        <Text>Evidence before action · {review.issue.issueKey}</Text>
        <Text>{review.issue.summary}</Text>
      </Stack>

      <Stack space="space.100">
        <Label labelFor="case-seal-request-type">Request type</Label>
        <Select
          id="case-seal-request-type"
          options={REQUEST_TYPE_OPTIONS}
          value={selectedOption}
          onChange={changeRequestType}
          isSearchable={false}
        />
        <HelperMessage>CaseSeal suggests a type from the ticket text. You can correct it; the policy checklist updates accordingly.</HelperMessage>
      </Stack>

      <Stack space="space.100">
        <Inline alignBlock="center" space="space.100">
          <Lozenge appearance={statusAppearance(assessment.statusCode)}>{assessment.status}</Lozenge>
          <Text>Policy {assessment.policyVersion}</Text>
        </Inline>
        <Text>{assessment.explanation}</Text>
        <Text>Last assessed: {new Date(assessment.lastAssessedAt).toLocaleString()}</Text>
        {assessment.requiredCount > 0 ? (
          <Stack space="space.050">
            <Text>{assessment.completedCount} of {assessment.requiredCount} required checks attested</Text>
            <ProgressBar
              value={assessment.completedCount / assessment.requiredCount}
              appearance={assessment.completedCount === assessment.requiredCount ? 'success' : 'default'}
              ariaLabel={`${assessment.completedCount} of ${assessment.requiredCount} required checks attested`}
            />
          </Stack>
        ) : null}
      </Stack>

      {assessment.statusCode === 'MANUAL_CLASSIFICATION_REQUIRED' ? (
        <SectionMessage appearance="warning">
          <Text>Choose the correct request type manually. CaseSeal will not guess when the ticket is ambiguous or outside its supported patterns.</Text>
        </SectionMessage>
      ) : null}

      {assessment.signals.length > 0 ? (
        <Stack space="space.150">
          <Heading as="h3" size="medium">Context signals</Heading>
          <Text>These are text matches for reviewer attention, not a fraud score or proof of wrongdoing.</Text>
          {assessment.signals.map((signal) => (
            <Stack key={signal.code} space="space.050">
              <Text>{signal.label} · “{signal.matchedText}”</Text>
              <Text>{signal.explanation}</Text>
              <Text>From {signal.sourceField}: {signal.excerpt}</Text>
            </Stack>
          ))}
        </Stack>
      ) : (
        <Stack space="space.050">
          <Heading as="h3" size="medium">Context signals</Heading>
          <Text>No configured urgency, bypass, authority-pressure, or new-destination phrases were matched.</Text>
        </Stack>
      )}

      {assessment.controls.length > 0 ? (
        <Stack space="space.200">
          <Heading as="h3" size="medium">Verification controls</Heading>
          {assessment.controls.map((control) => (
            <Stack key={control.id} space="space.100">
              <Inline alignBlock="center" space="space.100">
                <Text>{control.complete ? '✓' : '○'}</Text>
                <Text>{control.title}</Text>
                <Lozenge appearance={control.complete ? 'success' : 'neutral'}>{control.complete ? 'Attested' : 'Missing'}</Lozenge>
              </Inline>
              <Text>{control.detail}</Text>
              {control.complete ? (
                <Stack space="space.050">
                  <Text>Evidence reference: {control.evidenceReference}</Text>
                  <Text>Attested by {control.reviewerName || 'Jira reviewer'} · {control.reviewedAt ? new Date(control.reviewedAt).toLocaleString() : 'timestamp unavailable'}</Text>
                  {control.canRevoke ? (
                    <Stack space="space.100">
                      <Label labelFor={`revoke-${control.id}`}>Reason to revoke (required)</Label>
                      <Textfield
                        id={`revoke-${control.id}`}
                        value={revokeReasons[control.id] || ''}
                        maxLength={120}
                        onChange={(change) => setRevokeReasons((previous) => ({ ...previous, [control.id]: inputValue(change) }))}
                        placeholder="e.g. Evidence reference was entered incorrectly"
                      />
                      <Button
                        appearance="subtle"
                        isDisabled={Boolean(busyControl) || !(revokeReasons[control.id] || '').trim()}
                        onClick={() => revokeCheck(control)}
                      >
                        {busyControl === control.id ? 'Saving…' : 'Revoke my attestation'}
                      </Button>
                    </Stack>
                  ) : (
                    <HelperMessage>Only the Jira user who recorded this attestation can revoke it.</HelperMessage>
                  )}
                </Stack>
              ) : (
                <Stack space="space.100">
                  {control.revokedReason ? <Text>Previous attestation revoked: {control.revokedReason}</Text> : null}
                  <Label labelFor={`evidence-${control.id}`}>Redacted evidence reference</Label>
                  <Textfield
                    id={`evidence-${control.id}`}
                    value={evidenceInputs[control.id] || ''}
                    maxLength={80}
                    onChange={(change) => setEvidenceInputs((previous) => ({ ...previous, [control.id]: inputValue(change) }))}
                    placeholder="e.g. CALL-2026-014"
                  />
                  <HelperMessage>Enter a short record ID only. Do not paste names, contact details, account numbers, credentials, tokens, or identity documents.</HelperMessage>
                  <Button
                    appearance="primary"
                    isDisabled={Boolean(busyControl) || (evidenceInputs[control.id] || '').trim().length < 3}
                    onClick={() => recordCheck(control)}
                  >
                    {busyControl === control.id ? 'Saving…' : 'Record human attestation'}
                  </Button>
                </Stack>
              )}
            </Stack>
          ))}
        </Stack>
      ) : null}

      {assessment.controls.length === 0 ? (
        <SectionMessage appearance="information"><Text>No checklist is available for this selection. Follow your organisation’s approved process.</Text></SectionMessage>
      ) : null}

      <Stack space="space.100">
        <Heading as="h3" size="medium">Review history</Heading>
        {review.history.length > 0 ? review.history.map((event) => (
          <Stack key={event.eventId} space="space.050">
            <Text>{event.eventType === 'CHECK_RECORDED' ? 'Check attested' : event.eventType === 'CHECK_REVOKED' ? 'Attestation revoked' : 'Classification changed'} · {event.controlTitle}</Text>
            <Text>{event.reviewerName} · {new Date(event.timestamp).toLocaleString()}</Text>
            {event.evidenceReference ? <Text>Reference: {event.evidenceReference}</Text> : null}
            {event.reason ? <Text>Reason: {event.reason}</Text> : null}
          </Stack>
        )) : review.historyAvailable === false ? (
          <SectionMessage appearance="warning"><Text>The audit-history query is temporarily unavailable. CaseSeal cannot claim that the history is empty.</Text></SectionMessage>
        ) : review.hasCurrentControlRecords ? (
          <HelperMessage>Current control state contains saved records; the event-history query may still be catching up.</HelperMessage>
        ) : (
          <Text>No human checks have been recorded for this issue.</Text>
        )}
        {review.historyAvailable === false ? <SectionMessage appearance="warning"><Text>The history query failed. The visible controls still reflect the current state, but the full event trail could not be loaded.</Text></SectionMessage> : null}
        {review.historyTruncated ? <HelperMessage>History display is limited to entries returned by the bounded query.</HelperMessage> : null}
        <HelperMessage>History is an application audit trail. It is not cryptographic proof against an Atlassian site administrator.</HelperMessage>
      </Stack>

      {notice ? <SectionMessage appearance="success"><Text>{notice}</Text></SectionMessage> : null}
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
      <SectionMessage appearance="warning">
        <Text>CaseSeal is decision support, not an identity-verification provider, fraud detector, compliance certification, or approval system. A recorded check is a human attestation; the final decision remains with your team. HOLD is guidance and does not technically block Jira workflow transitions.</Text>
      </SectionMessage>
      <Inline space="space.100">
        <Button appearance="subtle" onClick={() => refresh(issueKey)} isDisabled={loading}>Refresh assessment</Button>
        {loading ? <Spinner /> : null}
      </Inline>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
