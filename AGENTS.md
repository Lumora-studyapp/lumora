# Lumora App Store compliance

Apply these instructions to changes that affect iOS, shared app functionality, cloud data, SDKs, monetisation, privacy or release configuration. The app lives in `ascendu/ascendu`. The repo root contains `codemagic.yaml`.

- Use the current [Apple App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [submission requirements](https://developer.apple.com/news/upcoming-requirements/) and topic-specific Apple guidance. Record the date and source reviewed. If live access fails, label the baseline and leave the current-policy check open. Use the three project-local skills under `.agents/skills/` as checklists. Install or update skills from inspected, pinned source. Review any installer and its dependencies before execution.
- Identify the commit, signed build, target environment, intended audience, storefronts and release flags. Separate source findings, results from the signed app and App Store Connect evidence. Never mark one as verified based on evidence from another.
- For data or SDK changes, trace collection, purpose, recipients, user linkage, consent, retention, deletion and all platform variants. Update the inventory, privacy policy, relevant manifests and App Store privacy answers for the actual shipping configuration. Generate Xcode's aggregate privacy report and verify required reasons, packaged manifests and SDK signatures where Apple requires them.
- Keep private keys, signing material, credentials, receipts, diagnostic payloads and App Review credentials out of Git, shared artifacts and logs. Put server credentials in the existing secret stores. Use synthetic accounts, isolated analytics and vendor test environments. Use scoped access when checking release services.
- Verify account deletion from inside the app for every enabled sign-in provider. Test Apple authorization revocation, active subscriptions, deletion lock and retry behavior, and vendor-side data removal or disclosed retention. Keep subscription cancellation separate from deletion.
- For social features, verify consent to community terms, content filtering, report and block on every user-facing surface, moderator access and timely operational response. Keep private study details private and test cross-account rules with production-shaped data in a disposable environment.
- For subscriptions, verify the product, displayed total and renewal price, trial eligibility, purchase, restore, cancellation and expiration through the actual store. For ads, verify exclusions for under-13, unverified and Premium accounts, teen age treatment, regional consent and ATT policy, safe placement, visible dismissal and server-verified rewards. Disclose release functionality and flags in review notes and make them accessible in the submitted build.
- Update the compliance documents with evidence and open tasks. Use [the release checklist](docs/compliance/RELEASE_CHECKLIST.md) before submission.

## Compliance records

- [App Store audit](docs/compliance/APP_STORE_AUDIT.md)
- [Release checklist](docs/compliance/RELEASE_CHECKLIST.md)
- [Privacy data inventory](docs/compliance/PRIVACY_DATA_INVENTORY.md)
- [SDK compliance](docs/compliance/SDK_COMPLIANCE.md)
