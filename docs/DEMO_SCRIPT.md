# CaseSeal demo script (target 4 minutes)

Use a clean Jira Cloud site and fictional data. Do not expose real customer or employee data.

## 0:00–0:25 — The problem

"A ticket can look routine while asking an agent to change a payment destination, reset a privileged account, or release an asset. The real risk is often not the request itself; it is the missing independent verification and the pressure to skip it."

## 0:25–0:45 — The product

Open CaseSeal inside a Jira issue.

"CaseSeal brings evidence before action. It is a lightweight policy-aware review layer inside the issue where the work is already happening."

## 0:45–1:45 — Payout-change example

Open the fictional payout-change issue. Show the detected category, exact text signals, and the missing trusted-channel, independent-validation, and second-approver controls.

"These matches are context signals, not a fraud score or a verdict. The controls are starter policies that each organization must adapt."

Record one safe reference, such as `CALL-2026-014`. Show the reviewer and timestamp. Use a second Jira account to record the approval control.

"CaseSeal preserves the human attestation. It does not independently verify the call or approve the payment."

## 1:45–2:30 — Accountability

Refresh the page to show persisted state. Demonstrate that the original reviewer can revoke their attestation and the prior record remains in the audit history. If available, show the second account cannot revoke another person's attestation.

## 2:30–3:10 — Manual classification

Open an ambiguous issue. Show `MANUAL CLASSIFICATION REQUIRED`, select an appropriate category, refresh, and show that the manual selection remains.

## 3:10–3:45 — Rovo Reviewer

Ask CaseSeal Reviewer: "Why is this request on hold and what controls are missing?"

Show that the Rovo action returns the same assessment and does not edit, transition, or approve the issue.

## 3:45–4:10 — Close

"CaseSeal makes sensitive operational requests easier to review, the evidence easier to find, and the human decision easier to account for. Evidence before action."
