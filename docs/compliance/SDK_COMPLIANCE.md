# SDK compliance and installed audit skills

This report covers the source and installed dependency tree at the [audit baseline](APP_STORE_AUDIT.md). Xcode archive inspection and App Store Connect checks are open. Package versions below are from the lockfile or the indicated SwiftPM declaration.

## Mobile and service inventory

| Component | Source evidence | Release verification |
| --- | --- | --- |
| Capacitor and WebView | Capacitor JS, iOS and Android **8.5.1**. SwiftPM uses exact Capacitor **8.5.1**. Capacitor App **8.1.2**, Haptics **8.0.3**, Local Notifications **8.3.1**. `capacitor.config.js` points to local packaged `dist`. Capacitor/Cordova manifests exist in the installed dependency tree. | Verify the copies in the archive and exact transitive modules. Confirm required reason coverage, bundle content and offline startup. The declared iOS target alone does not establish the supported minimum for the complete signed bundle. |
| Apple native integrations | Native Apple auth entitlement and AuthorizationServices flow. SwiftUI menu and availability-gated Liquid Glass on iOS 26. ActivityKit on iOS 16.2+, interactive Live Activity action behind iOS 17 check. App target declares 15.0, extension 16.2. | Inspect provisioning and signed entitlements, validate the iOS/iPadOS range, verify Auth callbacks and Sign in with Apple deletion. Keep Live Activity scope and widget state local and verify app/extension consistency. |
| Firebase | Web SDK **13.5.1** resolved in the release candidate. Vercel uses Firebase Admin **14.7.0**, Firestore client **9.4.1**, Google Auth Library **9.15.1** and OIDC-based identity. Cloud Functions has a separate lockfile and auth/runtime boundary. Firebase Auth, Firestore, Functions and Storage configured in JS. | Verify traffic, Firebase-side DPA/privacy/retention, deployed rules/indexes, workload identity and tag-based provider security. Review separate runtime dependencies and patch findings. Check archive before declaring any native Firebase SDK bundled. |
| Google sign-in | Native iOS bridge and provider config, system browser auth and Firebase credential linking. No Google Sign-In native package in the top-level SwiftPM declarations. | Verify redirect URL scheme and production provider settings, account linking, cancellation and relay, and that app-associated URLs resolve to the same account backend. Do not confuse Google’s ads binaries with its authentication SDKs. |
| RevenueCat and StoreKit | Capacitor Purchases and UI **14.2.0**, declared hybrid common **20.14.0**. Native plans, store purchase, restore and Customer Center. Verified entitlement calls run server-side. Source separates test/production keys, identities and flags. | Record SDK manifests and signatures with actual archive, and verify sandbox vs App Review and customer transfers in RevenueCat. Confirm exact products, paid agreements, lifecycle hooks and retention. Current PostHog webhook source needs its own secret and successful delivery proof. |
| AdMob and UMP | AdMob bridge **8.5.1**; declared Google Mobile Ads **13.11.0**, UMP **3.1.x**, and native webview engine dependency. The installed bridge has a privacy manifest. App has delayed measurement, SKAdNetwork IDs and an ATT purpose string. JS uses consent and non-personalized requests after eligibility. Verified teen accounts pass the under-age-of-consent setting to UMP and the ad SDK. | Inspect Google/UMP and transitive manifests, signature where required, ATT and UMP on the signed app, SDK telemetry before and after consent and exact test/production ad units. Verify privacy controls, publisher links, age/content rating, SSV, and interaction with Premium and study timers. |
| PostHog candidate | `posthog-js` **1.467.13**, excluded from the App Store bundle. Other configured builds load it inside the WebView after consent. Event schema rebuild and disable flags for replay, autocapture, flags and external dependencies. No native PostHog package found in top-level SwiftPM. Server subscription events are separately scoped. | Validate network payloads on the actual signed build, cross-device opt-out, in-flight and queued requests, provider erasure, retention, project isolation and actual secret placement. Check the one-project limit before enabling a development destination. Keep the PostHog personal key used for account erasure on the server. |
| React and Lottie | React/ReactDOM **18.3.1**, Lottie Web **5.13.0**. Shared UI and bundled visual assets. | Check provenance/licensing for JSON animations, imagery, fonts and sound. Test native fallbacks and renderer performance in the submitted build. |

## Archive and delivery checks

1. Archive the exact production release commit using the correct SDK and version. Retain the resolved Swift package graph and CI runtime versions in release evidence. Verify required privacy manifest files and signed entitlements for the app and Live Activity extension. Run Xcode’s aggregate privacy report before completing App Privacy answers. [Apple third-party SDK requirements](https://developer.apple.com/support/third-party-SDK-requirements/) · [Apple required reasons](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)
2. Verify the app manifest, including `NSPrivacyTracking`, tracking domains, linked-data and purpose flags, and required reason declarations. Compare the app’s actual usage with Apple’s covered API list and each vendor’s manifest. The source app declares no required-reason APIs. Source examples using `FileManager` for Application Support do not independently prove use of a specifically listed required-reason API.
3. Check the release artifact, source maps and appropriate deployment scope for private keys, receipt material and identifiers that were inadvertently logged. Client SDK project tokens and ad-unit identifiers are configuration. Keep purchase verification credentials, Firebase Admin identity, erasure tokens and webhook secrets in restricted server stores. Confirm web bundle flags and build secrets stay isolated from other environments.
4. Fix or document each applicable dependency advisory before release. On 28 December 2026 `npm audit --omit=dev` reported **21 dependency entries** in the app workspace (**1 critical, 5 high, 15 moderate**) and **9 moderate** in the separate Firebase Functions workspace. The critical entry is transitive `cross-spawn`. High entries include Firebase/Firestore, gRPC and Undici packages. Counts are dependency entries and include transitive propagation. Assess what runs in the app, hosted backend and tooling, and upgrade compatible versions with targeted regression tests. An audit result alone does not establish reachable impact.
5. Perform device and console checks in [the release checklist](RELEASE_CHECKLIST.md). Save evidence from the precise uploaded artifact and provider settings. Keep this source audit separate from upload validation findings.

## Skill installation

All three skills are installed under `.agents/skills/`. The three upstream trees contained Markdown, references, license files, plugin metadata and one image asset. No installer script, executable file or symlink was found in their tracked trees. Existing preflight files were compared byte-for-byte with upstream. The other two were installed by direct copying of the reviewed skill content and references. Safaiyeh’s fuller root instruction was used so its relative rule links resolve in Codex. No package-runner bootstrap, marketplace install command, credential setup or external reporting step was run.

| Skill | Source revision and use |
| --- | --- |
| `app-store-preflight-skills` | `cfd9c73577300f9310ca892fefd38fbe1abd73cb`. App profile, subscription terms, manifests, entitlements, review notes and metadata. [Upstream](https://github.com/truongduy2611/app-store-preflight-skills) |
| `app-store-rejection-checker` | `563f73f5c2f99fd43b6b14928ddb01a7a21963d0`. Confidence categories, recent changes, metadata and static assessment. [Upstream](https://github.com/dabodamjan/app-store-rejection-checker) |
| `app-store-review` | `7197cff003728b660542b37d6b6d0167fe2ec1ed`. Coverage across all guideline sections. [Upstream](https://github.com/safaiyeh/app-store-review-skill) |

## Release candidate checks

The release candidate workflow verifies its environment and assembles a signed
IPA on Codemagic. Its archive script inventories the packaged privacy manifests.
Compare that artifact with Xcode Organizer’s aggregate privacy report and record
the reviewed build, SDK version, signed entitlements and manifest/signature
verification. Those results require a Mac or a completed Codemagic archive.

Re-run package scans from both lockfiles after dependency changes. The current
release candidate passed the app production npm audit with zero findings.
Firebase Functions has eight moderate entries and no high or critical entries.
The app's combined development scan has moderate glob and minimatch entries.
Keep these remaining advisories in dependency review.
