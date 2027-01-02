# App Store release checklist

Use a copy for each submission. Record the reviewed commit, App Store Connect build, archive UUID, build number, date, storefronts, device/OS, tester and evidence for each completed check. The required actions follow from the [audit](APP_STORE_AUDIT.md). Source controls already observed are documented there. Storefront, device and deployment checks below are open.

## 1. Policy and release configuration

- [ ] Open Apple’s current guidelines and recent developer news. Record the edition, date, and changes affecting this release. Verify the current minimum SDK and upload requirements separately from the iOS deployment target. [Guidelines](https://developer.apple.com/app-store/review/guidelines/) · [Upcoming requirements](https://developer.apple.com/news/upcoming-requirements/)
- [ ] Decide which production features ship. Record web/native compatibility, Vite and server flag states, same-environment API targets, expected RevenueCat offering and entitlement, production/test separation, analytics collection and legacy funnel settings. Use `lumora-app-store-release` for the review candidate and retain a separate sandbox test build.
- [ ] Inspect the Release archive and embedded extension for bundle IDs, version/build number, provisioning, entitlements, supported devices, SDK and deployment targets. Verify the actual capabilities of the resolved SDKs against the minimum OS. Save Xcode’s privacy report and matching upload validation.
- [ ] Publish updated privacy and legal disclosures for the submitted release. Verify the Support URL, EULA, account deletion, community rules and billing links without requiring an account. Open the published privacy policy from onboarding, Account, Premium and deletion on the signed app. Reconcile its live text with the release data inventory and App Store Connect privacy answers. [Published privacy policy](https://lumora-study-website.vercel.app/privacy-policy) See [Privacy data inventory](PRIVACY_DATA_INVENTORY.md) and [SDK compliance](SDK_COMPLIANCE.md).

## 2. Signed device tests

- [ ] On iPhone and iPad, install clean and upgrade from the previous release. Exercise local study setup, age selection immediately before signup, returning sign-in, signed-in offline study, Focus, Board, Planner, Stats, skins, account and privacy controls. Repeat using VoiceOver, larger text, Reduce Motion, orientation changes and iPad split view.
- [ ] Test timer modes across backgrounding, lock screen, interruption, network loss, app restart, session recovery, duplicate sync and competing sessions. Confirm Live Activity and timer controls end and clear on finish, sign-out and account switch. Check theme switching and Pause and Resume during an active Live Activity. Confirm the iOS 26 Liquid Glass menu, native pullouts and Live Activity controls remain usable with Reduce Transparency and have working fallbacks on earlier supported iOS. Verify independent task and assessment reminder offsets, due-date edits, completion, deletion and absence of item names in notification previews.
- [ ] Deny, grant and revoke reminder permissions. Verify the app remains usable, reminders are user-controlled, notifications do not disclose private study details unexpectedly, and account change/deletion clears stale notifications.
- [ ] Test email/password, Apple and Google sign-in, cancel, offline failure, account linking/collision, private relay and revoked credentials. Compare Apple and Google availability and prominence. Use synthetic accounts.
- [ ] Delete password, Apple-only, Google-only and Apple-linked accounts with and without active subscriptions. Confirm correct in-app reauthentication, Apple revocation, status receipt, local cleanup, other-device lockout and backend retry. Confirm App Store cancellation is an independent action. Test a lost-access request and vendor erasure via the documented support channel. [Apple account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/)

- [ ] Verify the native countdown stays centered at both limits. Check menu swipes from all four views, vertical scrolling through Sign out, no visible scroll indicators, and a single selected menu row. Replay onboarding twice with an existing custom subject and verify the picker and plan. Start a Live Activity, cancel End with Keep studying, then finish and check that the Live Activity clears. Repeat with VoiceOver and Reduce Motion.
- [ ] On supported iPhones and iPads, verify slider ticks and haptics, the 97% press scale with motion enabled, and the native sound picker. Check rain is absent during onboarding and stops on pause, break, sign-out and loss of Premium. Verify both tiers can choose event and notification tones, and a downgrade preserves those choices. Verify the Scroller sounds switch silences ticks without disabling haptics.

## 3. Backend, moderation and data checks

- [ ] Run separate-instance Auth/Firestore/Functions/Storage emulators for account access, deletion and session reliability. Verify owner, outsider, accepted friend, blocked learner, moderator and deleted-account roles. Compare deployed rules and indexes with source. Inspect service accounts, workload identity restriction, callable auth, logs and current dependency advisories.
- [ ] Verify the 10-friend free cap, Premium behavior, code acceptance, private group visibility, one owned group on Free, Premium ownership, group names and retirement of the global leaderboard, optional presence, stale memberships and withdrawal across multiple devices. Test report/block from each surface, malformed and abusive handle filtering, and suspension. Confirm moderator intake, response coverage, removal and published support.
- [ ] Turn analytics on and off across guest, minor, adult, online, offline, account switch and another device. Confirm no pre-consent collection, no cross-user identity reuse, no raw payloads, no replay or unrestricted autocapture, no ad attribution/tracking and no post-withdrawal retries from the old identity. Inspect deletion in each configured PostHog project and check anonymous retention.
- [ ] For the separately reviewed PostHog rollout, verify production capture is gated by `VITE_LUMORA_ENABLE_POSTHOG_PRODUCTION` and `POSTHOG_ENABLE_PRODUCTION`. Verify PostHog/RevenueCat webhook authentication and delivery from an authorized sandbox/fixture, with duplicate UUID, trial, conversion, renewal, cancellation, expiry, opt-out and deleted account. Keep development isolated. Record whether provider customer records are erased, retained for a defined legal reason or handled through a provider workflow.
- [ ] Verify production data retention, backup expiry, support request handling, failed deletion alerting and vendor-side erasure. Provide the team with evidence that is redacted and test data that is disposable.

## 4. Purchases and ads

- [ ] Install a signed archive with `VITE_LUMORA_MONETIZATION_URL=https://lumora-one.vercel.app`. Verify an eligible synthetic account receives entitlement status from the team Vercel deployment and that its rewarded claims reach the AdMob callback on the same backend. Record the archive and deployment used.

- [ ] In App Store Connect confirm Paid Apps Agreement, tax and banking, bundle linkage, product availability, localization, review screenshots, shared subscription-group configuration, introductory offers, prices and territories. Attach relevant IAPs to the submission.
- [ ] On the signed app, test monthly/annual offers using the final configuration with Apple’s test purchases. Verify correct subscription title, period, full billed price, trial conversion, cancellation and legal links. Test eligible, ineligible, expired and active accounts, purchase cancellation, restore, renewal, refund/revocation and account switching. [Apple subscription guidance](https://developer.apple.com/app-store/subscriptions/)
- [ ] Confirm consent and eligibility for ads on a real iPhone. Exercise UMP regions, ATT states, age unknown or under 13, ages 13–17 and 18+, Free and Premium, dismiss/failure, user reporting for inappropriate ads, allowed placements and restored study flow. Test rewarded coins with a registered test device and verify server-side exactly-once credit. Inspect actual data sent and update tracking disclosures if needed. [Apple user privacy](https://developer.apple.com/app-store/user-privacy-and-data-use/)

## 5. App Store Connect and submission

- [ ] Verify product page text, localized URLs, support contact, privacy answers including vendors, content rights, age-rating questionnaire and any storefront-specific obligations. Confirm whether the app is listed in the Kids Category and apply the stricter controls if relevant. Review educational and productivity claims against the app.
- [ ] Provide real app screenshots and previews for supported hardware and current UI. Check paid features are disclosed, no misleading prices or unavailable functionality appears, and any creative assets meet 2.3.14.
- [ ] Explain why Lumora requires an account under guideline 5.1.1(v). Add specific App Review notes for social terms and reporting, Premium/restore, reviewer-visible ads and consent, Apple deletion, offline study and native timer activities. Describe remote feature switches and demo steps. Provide accessible synthetic reviewer accounts and any expired subscription state through App Store Connect’s review fields. Store credentials only in authorized systems.
- [ ] Verify appointment of release owner and ship/support contact. Check validation and test matrix for the exact uploaded binary. Record the release decision and open evidence gaps.

## Email-only recovery security update

- [ ] Deploy `getRecoveryQuestion`, `resetUsernamePassword`, and `setRecoveryQuestion` disabled handlers from this revision before shipping the client. Do not only remove their exports.
- [ ] Verify each deployed handler refuses a synthetic request without account lookups, password changes, or tokens.
- [ ] Verify Firebase Auth Email/Password provider, authorized domains, reset-email template/action URL, and email enumeration protection. Test reset delivery and redemption with an isolated account; never reset a real user's password as a check.
- [x] Verify email reset end-to-end on the local Auth emulator: link issuance, redemption, changed password and single-use code; check mobile and desktop browser UX.
- [ ] Test email-only forgot-password and linked Google/Apple alternatives on the signed iOS/Android build. No signed build was available in this Cloud workspace.
- [ ] Review legacy username-only accounts and support process before release. Never attach an arbitrary email without proving account ownership.
- [ ] Review retention and approve a separate cleanup of legacy `accountRecovery` records. They remain server-only and existing account deletion still removes them.

## Leaderboard encouragement

- [ ] In the disposable target environment, deploy the matching Firestore rules and account handlers. Confirm opted-in live presence, recipient-only inbox and wallet, accepted friendship, both block directions, community consent, concurrent and duplicate Praise, stale presence, Nudge limits and delivery with a legacy disabled setting. Exercise two signed-in accounts through the signed build and verify both study-profile actions, dismissal, wallet synchronization, device alert permissions, sign-out cleanup and notification tap routing. Verify inbox delivery after reopening the app.
- [ ] Confirm existing report, block and moderation workflows from the inbox and leaderboard, including account deletion across providers, counterpart message removal and retry after deletion lock. Record signed build, Firebase project, storefronts and App Store Connect privacy answers separately. Reconcile the published policy and Xcode aggregate privacy report before submission.

- [ ] Verify offline Praise and multi-sender delivery, same-pair cooldown after claim and dismissal, simultaneous duplicate claim transactions, block and deletion invalidation, old client compatibility, and wallet credit in the signed release.
