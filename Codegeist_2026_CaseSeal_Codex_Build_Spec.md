# Codegeist 2026 — CaseSeal: Codex Build Spec and Submission Runbook

## 0. Mission and deadline

Build and submit **CaseSeal**, a real Atlassian Forge app, for **Codegeist 2026 — Apps for Business Teams**. The target users are customer-support, IT-service-desk, and finance-operations teams handling sensitive service requests.

**Competition deadline:** Tuesday, December 22, 2026 at 12:00 PM Pacific Time = **Tuesday, December 22, 2026 at 8:00 PM Ghana time (GMT)**. Do not leave the Devpost submission, production deployment, sharing settings, or public demo video until the final minutes.

This is a time-constrained build. Prioritize a dependable, judge-installable end-to-end workflow over feature count. Never claim a feature works unless it has been implemented and tested.

## 1. Product concept

### Name
**CaseSeal** (working product name). Tagline: **Evidence before action.**

### One-sentence pitch
CaseSeal adds context-aware verification guardrails to Jira support tickets, helping teams catch missing evidence and approval steps before they carry out high-risk account, payment, access, refund, or asset-release requests.

### The problem
Support teams receive requests that can cause costly or irreversible outcomes: reset MFA, change a supplier's payout account, grant privileged access, issue a refund, or release an asset. The request may look like an ordinary ticket, while the required identity checks, independent confirmation, and second-person approvals are scattered across policy documents and people's memory. Urgency and social-engineering language can pressure an agent to skip safeguards.

### The solution
When an agent opens a Jira or Jira Service Management issue, CaseSeal:
1. Reads the current Jira issue in the user's authorized context.
2. Classifies it into a small set of sensitive request types, while allowing a human to correct the classification.
3. Shows the relevant verification policy and required controls.
4. Highlights explicit risk signals found in the ticket, with the exact text or field that triggered each signal.
5. Shows which required checks are still missing.
6. Lets an authorized human record a verification attestation with a non-sensitive evidence reference, reviewer identity, and timestamp.
7. Keeps a tamper-evident-in-practice append-only review history in Forge storage (do not describe ordinary storage as cryptographically tamper-proof).
8. Provides a read-only Rovo agent that can explain the assessment and missing controls for a Jira issue.

**CaseSeal is a decision-support and evidence-recording layer, not an identity-verification provider, fraud detector, legal/compliance certification, or automatic approval system.** It must never state that a person is genuine or that a payment/change is safe. A human remains responsible for the decision.

## 2. Category and prize strategy

- **Primary category:** Apps for Business Teams.
- **Primary bonus target:** Best Agents — Rovo/Assignable agents, by including a functioning `rovo:agent` module connected to a useful read-only Forge action.
- Do not attempt Teamwork Graph, Atlassian MCP, or Marketplace publication unless the core app is deployed, installable, and tested well before the deadline. The bonus is optional; the core submission is the priority.

Why this positioning: it targets a clear support/IT/finance operations problem, has a concrete end-to-end demo, makes real use of Jira context, and uses the Rovo agent for a specific task rather than adding a generic chatbot.

## 3. Non-negotiable official competition requirements

The submission must:
- Be built on **Atlassian Forge** and integrate with at least one Atlassian product/capability. Use Jira (the issue panel works in Jira and Jira Service Management).
- Fit one of the three categories. Select **Apps for Business Teams**.
- Be original work owned by the entrant. Do not copy another entrant's project or submit an unchanged pre-existing application. This is a new Forge implementation for this hackathon.
- Install successfully in a judge's test environment through a shareable Forge installation link.
- Run consistently and match what the video and description claim.
- Include detailed install/configuration/testing instructions for judges.
- Include a public YouTube demo video **under five minutes** (judges are not required to watch beyond five minutes).
- Explain how the app meets the Forge + Atlassian integration requirement.
- Identify the category and bonus prize(s) being targeted in the Devpost form.
- Submit the complete Devpost form before the deadline.
- Keep all submitted materials in English. Do not include copyrighted music, third-party images, or third-party material without permission. Use a clean screen recording and original narration.

Official rules also say stage one is a pass/fail viability check: the concept must reasonably fit the theme and reasonably use the required Atlassian platform/API. Only submissions that pass move to weighted judging. The five stage-two criteria are equal at 20% each: technical implementation, design, potential impact, innovation/idea, and presentation.

The same submission can win up to one grand prize and one bonus prize. Do not assume a participation swag prize is guaranteed; it is first-come, first-served for the first 300 eligible submissions while supplies last.

## 4. Required technical shape

Use the current Forge CLI and current Forge APIs. Do not follow stale tutorials blindly. Inspect the scaffold and current package versions before editing.

### Forge modules
Minimum intended modules:
- `jira:issuePanel` — displays CaseSeal inside each Jira/JSM issue.
- `rovo:agent` — a named CaseSeal Reviewer agent.
- `action` — a read-only action invoked by the Rovo agent to assess a Jira issue.
- A hosted Forge function/resolver for the issue panel.

A global Jira page is optional only if the issue-panel MVP is fully working. Do not add a dashboard just to increase module count.

### Runtime and developer environment
- The current Forge CLI requires Node.js **22.23.4, 24.22.1, or 26.12.1 and newer compatible patch versions**. Since this machine is on Node 26, verify the exact patch using `node -v`; do not assume every Node 26 release is supported.
- Install/update CLI: `npm install -g @forge/cli@latest`
- Verify: `forge --version`
- Use `nodejs26.x` in `manifest.yml` if supported by the generated current scaffold.
- Use latest compatible Forge dependencies (`@forge/api`, `@forge/resolver`, `@forge/react`, `@forge/bridge`, `@forge/kvs`, as actually needed). Prefer the current UI Kit/React pattern generated by the current CLI.
- Do not use deprecated APIs or old storage patterns when the current docs recommend `@forge/kvs`.

### Permissions and privacy
Request the minimum scopes needed. Expected initial scopes:
- `read:jira-work` for the current Jira issue.
- `storage:app` for Forge KVS/audit records.
- Add `write:jira-work` only if a core implemented feature truly needs Jira write access; the preferred MVP does not need to write Jira comments or transition issues.

The panel and agent must respect the signed-in user's Jira issue permissions. Prefer `api.asUser()`/user-context requests where supported and appropriate. Never use elevated app access to bypass a user's Jira permissions. Validate issue keys and identifiers server-side. Handle missing permissions, deleted issues, restricted issues, rate limits, and malformed inputs gracefully.

Never store passwords, tokens, full bank details, government IDs, identity-document images, payment credentials, or unnecessary personal data. Store only the request issue identifier, selected request class, policy version, control statuses, brief redacted evidence references, reviewer account identifier, timestamps, and assessment signals. Do not copy full ticket descriptions into long-lived storage unless absolutely required; re-read the issue for each review.

### Important Rovo limitation
An app-based Rovo agent only has automatic access to data in the Atlassian workspace/app where it is installed. Do not claim that the agent can automatically search Confluence or another product unless multi-app compatibility and the required access are explicitly implemented and tested. The MVP should use Jira issue context plus CaseSeal's own policy catalogue and stored review records.

## 5. User experience and required workflows

### A. Jira issue panel
A user opens a Jira/JSM ticket and sees a polished, native-feeling panel titled **CaseSeal — Evidence before action**.

The panel should include:
- Current issue key and short summary.
- A request-type selector (auto-suggested but editable).
- Primary status: `HOLD — controls missing`, `REVIEW — evidence incomplete`, `CONTROLS RECORDED — human decision required`, or `NOT COVERED BY CURRENT POLICY`.
- A clear explanation that this is not a fraud probability or identity guarantee.
- Matched risk signals with a short evidence excerpt/source field.
- Required controls as a checklist, grouped by policy.
- Evidence reference field for each completed control. Keep it short and warn users not to paste secrets or personal data.
- `Record check` / `Save review` action. Each record must include the current signed-in reviewer and server timestamp.
- Review history showing who attested to which control and when.
- Last-assessed timestamp and policy version.
- Loading, empty, permission-denied, and error states.

A control must not be marked complete without a brief evidence reference. A saved check must be clearly an attestation by a human reviewer, not independent verification by CaseSeal.

### B. Policy catalogue
Implement a small, transparent, versioned policy catalogue in code or Forge storage. At minimum:

1. **Account recovery / MFA reset**
   - Verify identity through a previously registered/trusted channel.
   - Do not treat contact details supplied in the same request as independent proof.
   - Require a second approver for privileged/high-impact accounts.
   - Record a non-sensitive evidence reference.

2. **Payout or bank-detail change**
   - Confirm through a previously registered channel, not only the new details or email in the request.
   - Independently validate the change against an approved source/process.
   - Require second-person approval.
   - Record evidence references for the checks.

3. **Privileged access change**
   - Record the business reason and requested role/scope.
   - Verify the appropriate manager/system-owner approval.
   - Check least-privilege fit and expiry/review date where relevant.
   - Record the approver and evidence reference.

4. **Refund / credit request** (include if time allows)
   - Match the original transaction/order.
   - Check the applicable approval threshold/policy.
   - Require a second approver when the policy says so.

5. **Asset or equipment release** (include if time allows)
   - Confirm the requester and authorized recipient using an approved independent process.
   - Use a one-time handover reference generated through the organization's trusted process; never generate or expose a real access code in the app.
   - Record the handover reference and reviewer.

Do not imply that these sample controls are universal legal requirements. Label them as example policy templates that administrators should adapt to their organization.

### C. Deterministic assessment engine
Use a separate, well-tested pure module for classification and assessment. Do not send tickets to an external LLM for the core decision.

Signals may include:
- Request keywords and phrases indicating MFA reset, credential/account recovery, payment/payout/bank-detail change, new payee, privileged role, refund, or asset release.
- Urgency/bypass language such as "urgent", "skip the normal check", "do not call", "override", or "CEO approved".
- Explicitly new contact/payment destination details.

Requirements:
- Return the exact matched signal and explain why it matters.
- Do not label a ticket fraudulent based on keywords.
- Do not produce a fabricated percentage/probability score.
- Let a human correct the request category.
- If classification confidence is low, say `MANUAL CLASSIFICATION REQUIRED` rather than guessing.
- Determine whether the required controls have evidence references recorded.
- `HOLD` means one or more critical policy controls are missing; it is guidance, not a technical block on Jira workflow transitions.
- `CONTROLS RECORDED` never means the action is approved or guaranteed safe. The human decision remains outside CaseSeal.

### D. Audit history
Use Forge KVS (`@forge/kvs`) or another current supported Forge storage API. Use installation-scoped storage; never build a cross-tenant data store.

Record append-only events such as:
- assessment generated (time, issue key, policy version, status and signal codes)
- reviewer attested to a named check (reviewer account ID, time, evidence reference)
- check changed/revoked (retain the prior event; do not silently overwrite history)

Keep payloads bounded. Avoid unbounded single records; store compact event records by issue. Handle concurrent updates safely where possible. Document that the log is an application audit trail, not cryptographic proof against an Atlassian administrator.

### E. Rovo agent
Name: **CaseSeal Reviewer** (under the 30-character limit).

Purpose: answer questions about a specific Jira support request using the current issue and CaseSeal assessment. Example starters:
- "Review the current sensitive request."
- "What verification steps are still missing?"
- "Explain why this request is on hold."

The Rovo action must be **read-only** (`actionVerb: GET`). It should accept/derive an issue key, validate it, read the issue through the correct user context, run the same deterministic assessment engine, and return structured results. Reuse the same engine as the panel; do not create two inconsistent risk engines.

Agent behavior:
- Explain matched request type, policy controls, recorded evidence, missing steps and relevant source fields.
- Quote only short, necessary excerpts from the ticket.
- Distinguish observed facts from missing information and human attestations.
- Never say an identity is verified, a request is legitimate, or an action is safe based only on ticket text.
- Never approve, execute, transition, or edit the Jira issue.
- Do not invent evidence or policy requirements.

The Rovo agent should be useful when tested. Merely declaring a dormant `rovo:agent` module is not enough for the intended bonus submission.

## 6. Suggested implementation sequence

1. Inspect the generated Forge scaffold and current official module schemas.
2. Build and deploy the simplest `jira:issuePanel` first.
3. Fetch the current issue in the signed-in user's context.
4. Implement and unit-test request classification and assessment as pure functions.
5. Add the versioned policy catalogue and persistent audit records.
6. Build the evidence checklist and attestation flow.
7. Add the read-only Rovo action and `rovo:agent` module.
8. Run lint, unit tests, production build, and Forge validation/deploy.
9. Install on a real Jira Cloud development site and test with multiple issue cases and permission boundaries.
10. Prepare the judge installation instructions and public demo video.

Do not add external model APIs, external databases, OAuth providers, or complex integrations unless the core workflow is complete and there is enough time to test them.

## 7. Demo scenarios

Use fictional, clearly labelled data only. Never use a real customer's identity, email, bank data, or private support ticket.

### Scenario 1 — payout-change social-engineering attempt
Create a Jira issue with a title like:
`Urgent: Update supplier payout bank details`

Description should say the requester wants to change the supplier's payment destination immediately, claims an executive approved it, asks the team to skip the usual call-back, and provides no independent confirmation or second-person approval.

Expected CaseSeal result:
- Request class: payout/bank-detail change.
- Status: `HOLD — controls missing`.
- Signals: urgency and request to bypass standard verification (show exact phrases).
- Required controls: previously registered channel confirmation, independent validation, second approver, evidence references.
- Marking a check requires a reviewer and evidence reference.

### Scenario 2 — privileged-account MFA reset
Create a Jira issue with a title like:
`Reset MFA for finance administrator`

Description should state that the requester is locked out, asks for a fast reset, and wants the reset sent to a newly supplied contact route. No trusted-channel verification or privileged-account second approval is recorded.

Expected CaseSeal result:
- Request class: account recovery/MFA reset.
- Status: `HOLD — controls missing`.
- Signals explain new-contact and bypass/urgency concerns where detected.
- Required controls remain visible and incomplete.

### Scenario 3 — properly documented control record
Use a fictional ticket where approved controls are attested and have redacted evidence references. Show CaseSeal update the state to `CONTROLS RECORDED — human decision required`, preserving the reviewer/time/evidence trail. Do not represent this as automated approval.

## 8. Testing and acceptance criteria

The app is not ready until all of these pass:

### Automated tests
- Request classification covers every supported policy category.
- Ambiguous text produces manual review instead of a confident guess.
- Urgency and bypass phrases are surfaced with correct source evidence.
- Missing controls correctly produce HOLD/REVIEW states.
- No missing evidence can be marked complete.
- Evidence references are length-limited and reject secrets/obvious sensitive patterns where feasible.
- Human attestations are recorded with actor and server timestamp.
- Review history retains previous events.
- Agent and panel call the same assessment engine.
- Invalid issue keys and inaccessible issue cases fail safely.
- Storage keys are issue-scoped and tenant-isolated.

### Live manual test
- Install app on a clean Jira Cloud development site.
- Open a regular Jira issue and confirm the panel loads.
- Open a Jira Service Management issue if available; confirm the same module works.
- Test both scenario tickets above.
- Refresh the issue; verify stored attestations/history persist.
- Test with a user who cannot browse the issue; CaseSeal must not reveal it.
- Open Rovo and run all three conversation starters; confirm the agent invokes the read-only action and reports the same assessment as the panel.
- Confirm the agent cannot approve or modify the ticket.
- Confirm no external LLM/secret is required for the core workflow.
- Run `forge lint`, automated tests, and the app's build command successfully.

### Product quality
- Native Atlassian look and feel; coherent hierarchy, restrained status colours, accessible labels, useful empty/loading/error states.
- No fake charts, fake metrics, dead controls, placeholder buttons, hardcoded results for one issue, or claims of unimplemented functionality.
- No console errors or unhandled promise rejections.
- No secrets in source code, manifest, Git, browser storage, or logs.
- Keep `.forge/` out of version control.

## 9. Judge installation and submission runbook

Important: a Forge app in `Not sharing` mode can only be installed by app contributors. Judges need a shareable installation link.

After the app is complete:
1. Deploy the app to the **production** environment using the current Forge CLI.
2. Open the app in Atlassian Developer Console.
3. Go to **Distribution** → **Distribution controls** → **Edit**.
4. Set distribution status to **Sharing** (not merely Sharing within organization, because judges may be outside the developer's organization).
5. Select Jira as the Atlassian app for installation.
6. Save and copy the installation link.
7. Test that link in a separate browser profile or clean Atlassian account/site. Installation requires the target site administrator.
8. Include concise judge instructions: install app on Jira; create/open a Jira issue containing one of the fictional sample requests; open the CaseSeal issue panel; run assessment; record a check with a redacted evidence reference; open Rovo and ask CaseSeal Reviewer to explain the missing controls.

Do not confuse a local development install with a public judge installation link. The installation link is generated through the Developer Console distribution settings after production deployment and enabling Sharing.

### Devpost submission text must cover
- What problem it solves and for whom.
- Why the workflow matters.
- The exact Forge modules and Atlassian integration used.
- What the deterministic engine does and what it deliberately does not claim to do.
- How the app's audit trail works.
- How the Rovo agent uses the read-only action.
- How a judge can install and test the project.
- The **Apps for Business Teams** category.
- The **Best Agents — Rovo/Assignable agents** bonus only if the deployed Rovo agent actually works.

## 10. Demo video plan (target 3:30–4:30)

0:00–0:25 — Problem: a support ticket can look routine while a dangerous request is missing identity checks and independent approval.

0:25–0:45 — Introduce CaseSeal: "Evidence before action." Show it inside Jira, not as a disconnected website.

0:45–1:50 — Open the payout-change ticket. Run review. Show classification, exact urgency/bypass signals, missing policy controls and HOLD status.

1:50–2:35 — Record one human attestation with a fictional evidence reference. Show reviewer and timestamp in the audit trail. Explain that CaseSeal records an attestation; it does not independently verify identity or authorize payment changes.

2:35–3:20 — Open the MFA reset ticket and show a separate policy checklist and missing controls.

3:20–4:05 — Ask the CaseSeal Rovo Reviewer: "Why is this request on hold and what is missing?" Show the agent using the read-only assessment action and giving the same findings.

4:05–4:25 — Close with the impact: fewer dangerous handoffs, clearer control evidence, and accountable human decisions.

Record the actual working app at normal browser resolution. Use original narration, no copyrighted music, and show enough detail that a judge can see each feature is real. Keep the final video below five minutes and make it public on YouTube.

## 11. Codex operating instructions

You are implementing this project in the current local workspace. Act as a senior Atlassian Forge engineer and product designer.

- Begin by inspecting the folder, Node/npm versions, Forge CLI, scaffold files, package versions, manifest, and git status. Do not overwrite unrelated files or delete a working scaffold.
- If no Forge scaffold exists, create one using the current Forge CLI's Jira global-page/issue-panel preset or a blank app plus `forge module add`; choose the simplest working path and explain what you selected.
- Read current official Atlassian docs for every module and API you use. Do not invent manifest keys, Forge APIs, UI Kit components, scopes, or CLI flags.
- Use the current Forge runtime and API packages. Do not pin old tutorial versions without checking.
- Implement the product end-to-end. Do not stop after generating a UI mockup or a manifest.
- Make the panel genuinely read the currently open Jira issue. Do not hardcode the demo ticket or assessment result.
- Reuse the same deterministic assessment service from the UI and Rovo action.
- Implement real Forge storage for human attestation records.
- Implement a functioning Rovo agent and a real read-only action. Verify the Rovo module is valid through Forge lint/deploy and test it in the target Atlassian site if the site supports Rovo.
- If Rovo access is not available on the development site, do not fake the agent interaction. Keep the valid module/action implementation, report the environmental blocker, and make the main app fully functional without it.
- Every visible action must work. No decorative buttons.
- Include clear setup, configuration, demo-data, and troubleshooting instructions in README.
- Include unit tests and run them. Fix failures rather than suppressing them.
- Run `forge lint` and the current Forge build/deploy validation. Inspect logs and fix errors.
- Verify the deployment by installing the app on a real development site; do not state successful installation unless it actually happened.
- Keep permissions least-privilege, ensure tenant isolation, and never store secrets or full sensitive data.
- Maintain a checklist in `BUILD_STATUS.md` with PASS/FAIL/NOT TESTED and evidence for each acceptance criterion. Never mark an item PASS without actual evidence.
- At completion, report exact commands run, files changed, test results, deployment state, remaining blockers, and the next required manual steps. Be honest about anything that still needs the developer's Atlassian login or site-admin action.

**The priority order is:** (1) a working Jira issue panel; (2) accurate policy/control assessment; (3) persistent human review history; (4) functioning Rovo read-only agent; (5) installation link and judge instructions; (6) polished public demo and complete Devpost submission.
