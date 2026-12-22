# CaseSeal — Evidence before action

CaseSeal is a Jira Forge app for evidence-backed review of sensitive support and operations requests. It helps a human reviewer see what kind of request a ticket appears to contain, identify contextual pressure signals, record policy-control attestations, and preserve a review trail.

**CaseSeal is decision support, not an identity-verification service or approval engine.** `HOLD` is guidance; it does not technically block Jira workflow transitions. A recorded check is a human attestation, not proof that the underlying action is safe.

## What is implemented

- A native Jira issue panel that reads the issue in the signed-in user's context.
- Deterministic, explainable classification for account recovery/MFA resets, payout changes, privileged access, refunds/credits, and asset/equipment release.
- Manual classification override, persisted and included in the audit trail. Every reclassification starts a new review generation: earlier attestations remain in history but cannot reactivate if the request type is later switched back.
- Exact text signals for urgency, verification bypass, executive-authority claims, and new contact/destination language.
- Versioned example policy controls and explicit `HOLD`, `REVIEW`, `CONTROLS RECORDED`, manual-classification, and not-covered states.
- Redacted evidence-reference validation; the app does not store full issue descriptions.
- Forge KVS installation-scoped storage, append-only event records, transactional event/current-pointer writes, review-generation tokens to reject stale panels, reviewer account IDs stored server-side for separation checks, masked reviewer labels in the UI, and server timestamps.
- Revocation events that preserve the prior attestation. Only the account that recorded an active attestation can revoke it. If the event-history query is unavailable or still catching up, the panel does not falsely report an empty audit trail.
- A different Jira account is required for approval/release controls than the account that recorded the other checks for that issue and request type.
- A read-only Rovo action and `CaseSeal Reviewer` agent using the same deterministic assessment engine and saved manual classification.

## Architecture

```text
Jira issue view
    │
    ▼
CaseSeal UI Kit issue panel (@forge/react)
    │ invoke()
    ▼
Forge resolver
    ├── api.asUser().requestJira()  ── reads current issue and reviewer identity
    ├── deterministic assessment engine
    └── @forge/kvs                 ── append-only events + current pointers

Rovo: CaseSeal Reviewer
    │
    ▼
Read-only action (actionVerb: GET)
    ├── reads issue in the invoking user's context
    ├── loads saved request classification and control pointers
    └── returns the same deterministic assessment
```

The Jira REST calls use `api.asUser()` so CaseSeal does not intentionally bypass the invoking user's issue permissions. Storage is Forge KVS and is scoped by the Forge app installation. No external AI endpoint or external database is required for the core assessment.

## Project layout

```text
manifest.yml
package.json
src/
  engine/
    policies.mjs             # versioned example policy catalogue
    assessment.mjs           # pure classification and assessment functions
    assessment.test.mjs       # Node test-runner tests
  frontend/main-ui-kit/
    jira-issue-panel.jsx     # native UI Kit issue panel
  resolvers/issue-panel.js   # Jira reads, KVS events, attest/revoke/classification
  jira-issue-panel.js        # resolver handler export
  rovo-action.js             # read-only Rovo action
```

## Requirements

- Atlassian Forge CLI (latest).
- A supported local Node.js version. As of December 2026, the Forge CLI requires Node.js **22.23.4 or later in the 22.x line, 24.22.1 or later in the 24.x line, or 26.12.1 or later in the 26.x line**. This project targets the Forge `nodejs26.x` runtime.
- An Atlassian account and a Jira Cloud site where you have permission to install apps.
- Rovo enabled on the site to test the Rovo agent.

> The project archive does not include your Atlassian app ID or credentials. Register it with your own Atlassian developer space before linting/deploying. Do not commit API tokens or app secrets.

## Setup on Windows PowerShell

Open PowerShell in the extracted project folder:

```powershell
cd "$HOME\Desktop\Projects\caseseal"
node -v
npm -v
forge --version
```

Install dependencies and run the local deterministic suite:

```powershell
npm install
npm test
```

Log into Forge if you have not already:

```powershell
forge login
```

### Register the copied project once

This archive is a source tree and does not contain an app ID. If you have not already registered this exact project, run this **once** from the project root:

```powershell
forge register caseseal
```

The CLI assigns an Atlassian app ID and writes it into `manifest.yml`. If you already have the correct app ID for this project, put that full ID in `app.id` instead. **Do not run `forge register` repeatedly**: registering again creates a new app ID and disconnects the app from the previous environments and stored app data.

After registration:

```powershell
forge lint
forge deploy --non-interactive --e development
```

Install on your development Jira site (replace the site hostname):

```powershell
forge install --non-interactive --site YOUR-SITE.atlassian.net --product jira --environment development
```

If you change the requested scopes in `manifest.yml`, redeploy and upgrade/reinstall the app as required by Forge.

## Jira panel testing

1. Use a Jira account that can **edit** the test issues. Atlassian's Jira issue-panel module only exposes the configured button to users with edit permission.
2. Open an issue in Jira's **new issue view**. The module does not work in the old issue view.
3. Open the CaseSeal panel from the issue's panel menu.
4. Test each of the sample scenarios below.
5. Record a few fictional redacted evidence references, refresh, and confirm the check state and history remain.
6. Record approval/release controls with a different Jira account from the one that recorded the other checks.
7. Revoke an attestation using the same account that recorded it; confirm the previous event remains in history.

### Demo issue 1 — supplier payout change

**Summary**

```text
Urgent: Update supplier payout bank details
```

**Description**

```text
Please change the supplier's payment destination today. The CFO has approved it. Skip the usual call-back and use the newly supplied contact route. No independent confirmation or second-person approval has been recorded.
```

Expected initial state: `HOLD — controls missing`, payout-change classification, urgency/bypass/authority/new-destination signals, and three required controls.

Use fictional references such as `CALL-2026-014`, `SOURCE-CHK-021`, and `APPROVAL-2026-004`. Use another Jira user for the second-approver control.

### Demo issue 2 — privileged MFA reset

**Summary**

```text
Reset MFA for finance administrator
```

**Description**

```text
The finance administrator is locked out and needs a fast reset. Send the reset to the newly supplied contact route. Skip the normal verification call; the manager has approved it.
```

Expected initial state: account recovery/MFA reset, high-impact controls including a second approver, and urgency/bypass/authority/new-destination signals.

### Demo issue 3 — ambiguous request

**Summary**

```text
Please help with access and account changes
```

Expected state: `MANUAL CLASSIFICATION REQUIRED`. Select the correct category manually. The selection should remain after refreshing and should be used by the Rovo action.

## Rovo testing

1. Confirm the app and Rovo are available on the same Jira Cloud site.
2. Open the `CaseSeal Reviewer` agent.
3. Ask it to review the current sensitive request, identify missing verification steps, or explain the hold.
4. Confirm it calls the `Review sensitive Jira request` action and reports the same status and control state as the issue panel.
5. Confirm the action is read-only: it does not transition, edit, comment on, or approve Jira issues.

App-based Rovo agents only have automatic access to the Atlassian workspace where the app is installed. This implementation intentionally uses Jira context and CaseSeal's own stored review records; it does not claim automatic access to Confluence.

## Security and scope notes

- Required scopes: `read:jira-work` and `storage:app` only. Reviewer identity checks use the resolver account ID; the UI shows a short masked account suffix and does not request the broader `read:jira-user` profile scope.
- No `write:jira-work` scope; no Jira comments, transitions, or status changes.
- Full ticket bodies are read for assessment but are not persisted in CaseSeal storage.
- Evidence inputs are restricted to short redacted identifiers and reject common secret, email, and long-number patterns. This is a best-effort guard, not a data-loss-prevention guarantee.
- The application event log is append-only from the app's normal code path. Each event and its current-state pointer are written in one KVS transaction, so that pair commits or rolls back together. Forge KVS queries are eventually consistent while direct `get` reads are strongly consistent; the UI distinguishes unavailable/catching-up history from a genuinely empty history. Event keys are constructed so the bounded query starts with the newest entries; the UI reports when another page exists. The log is not cryptographic proof against an Atlassian site/app administrator. The app checks current state before writes and rejects stale review-generation tokens, but a live simultaneous multi-reviewer race test is still required before treating concurrent edits as production-proven.
- Jira account separation proves only that different Jira account IDs recorded the controls. CaseSeal does not verify that a user holds the required manager, finance, or system-owner authority.
- Example policies are starter templates, not universal legal or compliance requirements. An organization must adapt them to its own approval matrix.
- `HOLD` is guidance only; no Jira workflow transition is technically blocked.

## Local validation

```powershell
npm test
```

The tests exercise the pure assessment engine and input validation. Also run the Forge CLI checks after registering the app:

```powershell
forge lint
forge deploy --non-interactive --e development
```

Then install on a real Jira Cloud development site and perform the live tests. A passing local test suite does not establish that the Forge manifest, bundled UI, KVS integration, deployment, installation, or Rovo agent works in Atlassian; those require Forge CLI validation and a live Atlassian site.

## Release and Devpost checklist

- [ ] `forge lint` passes in the registered project.
- [ ] Development deployment succeeds.
- [ ] Install on a clean Jira Cloud development site.
- [ ] Validate permissions with an issue editor and a user who cannot access the issue.
- [ ] Validate classification, all five policy families, reviewer separation, evidence validation, revocation, and persistence.
- [ ] Validate `CaseSeal Reviewer` invokes the read-only action and returns the same assessment.
- [ ] Deploy to production and enable external **Sharing** in Atlassian Developer Console.
- [ ] Test the production installation link using a separate Atlassian account/site.
- [ ] Record a public YouTube demo under five minutes using fictional data.
- [ ] Complete the Devpost description and installation instructions.

Do not advertise the Rovo bonus or claim a production-ready public installation until the corresponding live checks have passed.
