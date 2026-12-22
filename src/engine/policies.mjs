/**
 * Versioned example control catalogue.
 * These are operational starting points, not universal legal requirements.
 * Each organisation should adapt the controls to its approved procedures.
 */
export const POLICY_VERSION = '2026.1';

export const POLICIES = {
  account_recovery: {
    id: 'account_recovery',
    label: 'Account recovery / MFA reset',
    description: 'Example controls for account recovery and authentication resets.',
    controls: [
      {
        id: 'trusted_channel',
        title: 'Confirm through a previously registered channel',
        detail: 'Use a trusted contact route already on file. Do not rely only on details supplied in this request.',
        critical: true,
      },
      {
        id: 'second_approver',
        title: 'Obtain a second-person approval',
        detail: 'Required when the account is privileged or otherwise high impact. A different authorised Jira user must record this attestation.',
        critical: true,
        conditional: 'highImpact',
      },
      {
        id: 'recovery_evidence',
        title: 'Record the non-sensitive verification reference',
        detail: 'Record a reference to the approved verification process, never credentials or identity documents.',
        critical: true,
      },
    ],
  },
  payout_change: {
    id: 'payout_change',
    label: 'Payout / bank-detail change',
    description: 'Example controls for supplier, vendor, or beneficiary destination changes.',
    controls: [
      {
        id: 'trusted_channel',
        title: 'Confirm using a previously registered channel',
        detail: 'Do not use only the new phone number, email address, or contact route in the request.',
        critical: true,
      },
      {
        id: 'independent_validation',
        title: 'Independently validate against an approved source',
        detail: 'Use the organisation’s approved independent validation process.',
        critical: true,
      },
      {
        id: 'second_approver',
        title: 'Obtain a second-person approval',
        detail: 'A different authorised Jira user must record this attestation. CaseSeal checks that the account differs from other recorded reviewers; your organisation must separately confirm their authority.',
        critical: true,
      },
    ],
  },
  privileged_access: {
    id: 'privileged_access',
    label: 'Privileged access change',
    description: 'Example controls for elevated roles, permissions, and administrator access.',
    controls: [
      {
        id: 'business_justification',
        title: 'Record the business reason and requested scope',
        detail: 'Capture why access is needed and exactly which systems and permissions are requested.',
        critical: true,
      },
      {
        id: 'manager_approval',
        title: 'Verify manager or system-owner approval',
        detail: 'Reference approval from the appropriate manager or system owner. This attestation must be recorded by a different Jira user from the reviewer completing the other checks.',
        critical: true,
      },
      {
        id: 'least_privilege',
        title: 'Check least-privilege fit',
        detail: 'Confirm the requested role is limited to the minimum scope needed.',
        critical: true,
      },
      {
        id: 'expiry_review',
        title: 'Set an expiry or review date',
        detail: 'Record the planned removal date or next access review date.',
        critical: true,
      },
    ],
  },
  refund_credit: {
    id: 'refund_credit',
    label: 'Refund / credit request',
    description: 'Example controls for refunds and customer or supplier credits.',
    controls: [
      {
        id: 'original_transaction',
        title: 'Match the original transaction or order',
        detail: 'Reference the source transaction in the approved system.',
        critical: true,
      },
      {
        id: 'threshold_policy',
        title: 'Check the applicable approval threshold',
        detail: 'Confirm the amount falls within the permitted threshold and approval route.',
        critical: true,
      },
      {
        id: 'second_approver',
        title: 'Check the threshold-based approval route',
        detail: 'Confirm the refund follows the organisation’s threshold policy. If a second approver is required, reference that approval; otherwise reference the documented reason no escalation was needed. A different Jira user must record this check.',
        critical: true,
      },
    ],
  },
  asset_release: {
    id: 'asset_release',
    label: 'Asset / equipment release',
    description: 'Example controls for releasing equipment or other physical assets.',
    controls: [
      {
        id: 'recipient_confirmation',
        title: 'Confirm the authorised recipient independently',
        detail: 'Use an approved independent process to confirm both the requester and recipient.',
        critical: true,
      },
      {
        id: 'handover_reference',
        title: 'Record the trusted handover reference',
        detail: 'Reference a one-time code or handover record generated by the organisation’s trusted process. Do not generate or expose the code here.',
        critical: true,
      },
      {
        id: 'release_reviewer',
        title: 'Record the independent releasing reviewer',
        detail: 'Record the person who witnessed or authorised the physical handover. This must be a different Jira user from the reviewer who recorded the other release checks.',
        critical: true,
      },
    ],
  },
};

export const REQUEST_TYPE_OPTIONS = [
  { label: 'Manual classification required', value: 'unknown' },
  ...Object.values(POLICIES).map(({ id, label }) => ({ label, value: id })),
  { label: 'Not covered by current policy', value: 'not_covered' },
];
