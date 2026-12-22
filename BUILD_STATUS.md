# CaseSeal build status

Last updated: 2026-12-20

Status meanings: **PASS** = directly exercised in this workspace; **NOT TESTED** = requires Forge CLI or a live Atlassian site; **BLOCKED** = current environment cannot perform the check.

| Acceptance criterion | Status | Evidence / notes |
|---|---|---|
| Deterministic request classification for five policy families | PASS | Node test suite covers account recovery, payout, privileged access, refunds, and asset release. |
| Ambiguous classification safely returns manual review | PASS | Unit test verifies ambiguous and multi-category inputs. |
| Exact context signals with source field and excerpts | PASS | Tests cover urgency, bypass, executive authority, and newly supplied destination signals. |
| Missing/partial/complete controls map to correct states | PASS | Unit tests cover HOLD, REVIEW, and CONTROLS_RECORDED while preserving human-decision language. |
| High-impact MFA adds a second-approver control | PASS | Unit test covers ordinary and finance-administrator resets. |
| Second-person approver/release reviewer must be a different Jira account | PASS | Pure policy helper tested; live Jira account enforcement not yet tested. |
| Evidence references reject common sensitive patterns | PASS | Unit tests cover emails, secret/token labels, and long numeric strings. |
| Revocation reason validation | PASS | Unit tests cover safe explanations and sensitive numeric/secret strings. |
| Revoked reviewer role-separation history | PASS | Unit test confirms a reviewer cannot revoke a check and then use the same account for the approval role. |
| Manual classification is persisted for panel refresh and Rovo | IMPLEMENTED / NOT TESTED | Resolver and Rovo action use a classification pointer plus append-only `CLASSIFICATION_SET` events; every reclassification starts a fresh current-state generation. Requires live KVS test. |
| Attestation/revocation events and current-state pointers | IMPLEMENTED / NOT TESTED | Event and active-state pointer are committed in one KVS transaction; review-generation tokens reject stale panel actions; event keys invert timestamps so the bounded lexicographic query starts with newest events. Requires Forge lint/deploy and live persistence/concurrency tests. |
| Original reviewer only can revoke current attestation | IMPLEMENTED / NOT TESTED | Resolver checks current Jira account ID; UI hides the control for other users. Requires multi-user test. |
| Stale panel protection after reclassification | IMPLEMENTED / NOT TESTED | Resolver compares the review-generation token supplied by the panel with the strongly consistent saved classification; requires live test with two open tabs. |
| Jira issue read runs in user context | IMPLEMENTED / NOT TESTED | Uses `api.asUser().requestJira`; permission behavior requires live site test. |
| Native UI Kit issue panel | IMPLEMENTED / NOT TESTED | UI uses `@forge/react` components; JSX bundle not generated here. |
| Rovo `CaseSeal Reviewer` agent with read-only `GET` action | IMPLEMENTED / NOT TESTED | Manifest and action function exist; live Rovo invocation is unverified. |
| Forge manifest schema/lint | BLOCKED | Forge CLI is not installed in this build environment; local Node is v22.16.0, below the current supported Forge CLI floor (22.23.4 / 24.22.1 / 26.12.1). |
| Dependencies installed and lockfile generated | BLOCKED | `npm install --ignore-scripts --no-audit --no-fund --engine-strict=false` timed out in this workspace; no lockfile was generated. User must run `npm install` on supported local setup. |
| Production or development Forge deployment | NOT TESTED | Requires user's Forge app registration and authenticated Atlassian account. |
| Real Jira installation and issue-panel test | NOT TESTED | Requires a Jira Cloud site and users with edit permission on test issues. |
| Rovo live integration and bonus eligibility | NOT TESTED | Requires Rovo enabled on the same Jira site and successful live agent/action validation. |
| Public Sharing installation link | NOT TESTED | Requires successful production deployment and Developer Console distribution configuration. |
| Public demo and Devpost submission | NOT TESTED | Must be recorded and submitted by the project owner. |

## Commands run in this workspace

```text
node --version
# v22.16.0

npm --version
# 10.9.2

npm test
# 18 tests passed, 0 failed

node --check src/resolvers/issue-panel.js
node --check src/rovo-action.js
node --check src/jira-issue-panel.js
node --check src/engine/assessment.mjs
# all passed

# JSX transpilation using the workspace TypeScript parser
# passed

# YAML manifest structure and package.json assertions
# passed
```

The local Node runtime is useful for running the pure JavaScript test suite, but it is not a supported Forge CLI version for this date. The Forge CLI requirement must be satisfied on the developer machine before linting or deployment.
