# Lumora recovery and security review

Reviewed 2026-12-30, starting at 3100be77083c76e26afbc70cb9c8f13fd284f9e8. Vercel production deployment dpl_F8CgJwTJocKe31wtMD7USXDQwmt7 reports that same commit. This change is source-only until merged and deployed, including Firebase Functions. No production credentials, accounts, passwords, keys, data or settings were changed. No destructive or load testing was performed.

## Recovery change

Removed recovery questions, answer entry, answer-based reset, question configuration, admin recovery status and client feature flag. Forgot-password uses Firebase sendPasswordResetEmail with a generic success response for unknown accounts. Google/Apple sign-in remain available; accounts without a usable email require support or an existing linked provider. Three old callable names remain deployed-compatible but throw failed-precondition without reading request data or touching Auth/Firestore. This prevents older clients from using answers after Functions deployment. Historical accountRecovery data remains server-only pending separately approved retention cleanup; account deletion still erases it.

## Twenty-item checklist

Source: https://www.murphmaxxing.com/vault/20-pen-test-attacks-vibecoded-app

| Item | Evidence and disposition |
| --- | --- |
| 1 HTTP/2 Rapid Reset | Managed Vercel/Firebase, no self-hosted HTTP/2 listener found. Public web endpoint negotiates HTTP/2. Provider patch state cannot be certified by application tests; remains provider-owned. |
| 2 bcrypt truncation | No custom bcrypt in application runtime; Firebase handles password auth. Not applicable to application implementation. |
| 3 SAML | No SAML provider/parser identified. Not applicable. |
| 4 Microsoft nOAuth | Google/Apple providers and Firebase UIDs; no Microsoft login. Not applicable. |
| 5 GraphQL batching | No GraphQL runtime API identified. Not applicable. |
| 6 TOTP replay | No custom TOTP verifier identified. Not applicable. |
| 7 ReDoS | Searched complete first-party src/server/api/functions runtime sources for dynamic regex and reviewed backend regex uses. No clear catastrophic nested repetition found. No adversarial load testing or guarantee about all transitive code. |
| 8 JWT | API uses Firebase Admin verifyIdToken(token,true). Identity routing decodes Vercel claims but Google token exchange authenticates identity; no custom JWT signature verifier. Defensive library usage reviewed. |
| 9 Request smuggling | No custom reverse proxy/listener in runtime sources. Managed-host parsing remains provider-owned; no ambiguous live requests sent. |
| 10 Cache poisoning | Live GET /api/account returns 405, Cache-Control:no-store, X-Vercel-Cache:MISS. HTML returns max-age=0,must-revalidate. No forwarded-host response construction found in runtime sources. This verifies observed responses, not every CDN cache rule. |
| 11 Forwarded IP | No custom trust-proxy setting or manual forwarded-header parsing found. recordJourney uses Firebase request.rawRequest.ip for anonymous analytics quotas. Cannot certify platform proxy handling without Firebase deployment configuration. Per-account abuse controls for sensitive callables still require review; the vulnerable answer-reset path is retired in this change. |
| 12 Postgres views | Firestore, no Postgres/RLS views. Not applicable. Firestore rules are a separate control and deployed rules were not verified. |
| 13 Random tokens | Server friend/group codes, deletion receipts and reward claim IDs use Node crypto. Math.random occurrences are UI avatar choices and tab/assessment identifier fallbacks; authorization is independently UID checked. |
| 14 Secret comparison | RevenueCat authorization uses timingSafeEqual. Removed answer-comparison code along with question recovery. |
| 15 CBC tokens | No custom CBC cookie/token encryption identified. Not applicable. |
| 16 Prototype pollution | No dynamic request-body deep merge or prototype assignment found. Object.assign uses exports or Error objects; session subjects exclude Object.prototype keys. No exploit found in first-party paths. Dependency advisory results are separate evidence. |
| 17 Server templates | No user-controlled server template compilation identified. React renders the UI. Not applicable to found server implementation. |
| 18 XXE | No runtime server XML parser receiving user uploads identified. Build-time plist/SVG assets are distinct from a user-upload endpoint. Not applicable to found runtime. |
| 19 WebSocket hijacking | No custom cookie-authenticated WebSocket listener identified. Firebase-managed transports are provider-owned. |
| 20 Unicode identity | Server claims enforce ASCII [a-z0-9_], 2–20 characters after normalization. Legacy identity records were not inspected. |

## Release evidence and limitations

Use the email-only recovery section in docs/compliance/RELEASE_CHECKLIST.md. Firebase management CLI and authenticated management connection were unavailable here, so deployed callable inventory, App Check, IAM, rate limits, auth settings and database rules remain unverified. No real reset email was sent. Vercel settings establish managed Vite hosting with Node 24; source Firebase runtime targets Node 22. No signed app or App Store Connect session was examined.

Apple baseline reviewed 2026-12-30: https://developer.apple.com/app-store/review/guidelines/ (account security, login and privacy requirements). The AGENTS.md-referenced three project-local .agents/skills checklists are absent from this checkout. Signed-build, privacy aggregate report and store-specific verification remain release tasks; this patch adds no SDK or new data recipient.

## Validation results

- Production build passed (existing large-chunk warning). All 233 project tests passed after allowing child-process execution required by the runner; initial sandbox-only failures were resolved by that rerun.
- Backend global leaderboard, group-limit, journey, retired-endpoint and email-reset regression checks passed. Full emulated Auth/Firestore integration and signed-device tests remain open. Tests used Node 24 locally; Firebase targets Node 22.
- Main app/server production dependency audit: 0 known advisories at review time. Separate Functions lockfile audit: 9 affected packages (1 high, 8 moderate, including transitive node-forge and uuid paths). Counts include dependency propagation, not nine proven exploitable application flaws. Plan a separate tested Functions dependency upgrade; no attack or cryptographic weakness research was performed.
- Empty callable POST requests containing only {data:{}} to the default us-central1-lumora-c8437.cloudfunctions.net host returned HTTP 404 for all three legacy names. No username, password or real user data was supplied. This does not establish absence in other regions or deployment endpoints; authenticated inventory remains required.

## Reset-screen UX and emulator verification

Follow-up 2026-12-30: rebuilt the reset UI as PasswordResetScreen using Lumora's existing midnight sign-in scene, a single labelled email field, one primary action, short instructions, accessible error association and focus, keyboard-friendly controls, a confirmation screen, a resend cooldown, a different-email action and a real support mail link. There are no question/answer fields or inline new-password fields. Back navigation explicitly returns to sign-in.

Research: public search for reset UX was limited by search-page rendering; Auth0's primary documentation was readable at https://auth0.com/docs/authenticate/database-connections/password-change and supports the email-entry → reset-link → confirmation pattern and provider-specific recovery. Nielsen Norman Group's error-message article returned 403; no claim relies on it. User memory preferences were not available in the workspace; user directed use of established app patterns.

Validation on local demo-lumora-preview Auth emulator: browser navigation from sign-in to reset; blank/invalid email error and focus; real Firebase SDK reset-link issuance; emulator code redemption; old password rejected; new password accepted; used code rejected; resend cooldown disabled; different-email form; network failure and retry state; support mail link; back to sign-in; no browser page errors. Mobile 320×568 and 390×844 and desktop 1440×900 checked for horizontal overflow and primary tap target ≥44px. Screenshots captured from the running app; only the emulator's injected warning overlay was hidden for inspection (not part of the production UI). No real email was sent.

Production build and all 233 project tests pass. Real inbox delivery, production reset-email configuration, deployment and signed-device testing remain open. Screenshot evidence resides in the task workspace at /workspace/lumora-ui-check/reset-mobile.png, reset-confirmation-mobile.png and reset-desktop.png.

## Account-tab reset entry

Account → Security now includes Reset password by email. The account email is displayed rather than accepting an arbitrary recipient. The send handler rechecks the current Firebase email and password provider before forwarding to the shared Firebase reset helper. Confirmation, resend cooldown and network errors use the existing account-sheet styling. Social-only accounts receive provider/linking guidance; synthetic .invalid legacy emails receive support guidance.

The actual AccountPanel source was mounted in a temporary browser fixture with its real reset component and Firebase Auth emulator. Verified reset issuance to the displayed account email, noneditable recipient, confirmation/cooldown, and social/legacy fallback states. A regression test checks that mismatched recipients, social-only identities and signed-out states cannot send. Temporary fixture files were removed. Account screenshot: /workspace/lumora-ui-check/account-reset.png.
