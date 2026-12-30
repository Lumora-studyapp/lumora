# Lumora

Lumora is an independent, Lumora-branded migration of the StudyGrove product
experience. It preserves the source application's layouts, responsive behavior,
navigation, focus timer, Pomodoro mode, checklist, assessments, garden, shops,
backgrounds, analytics, private group rankings, announcements, animations, and
performance optimisations while connecting only to Lumora-owned services.

The source StudyGrove repository and deployment are not runtime dependencies.

## Local development

The application root is this directory (`ascendu/ascendu` from the repository
root), matching Lumora's existing Vercel Root Directory setting.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Available scripts:

- `npm run dev` starts Vite.
- `npm run build` creates the production bundle in `dist`.
- `npm run preview` serves the production bundle locally.

There is no lint script in the migrated source project.

## Required environment variables

Configure the same six values in local `.env.local` and in Lumora's Vercel
Preview and Production environments:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

`VITE_LUMORA_ADMIN_USERNAMES` is optional. It is a comma-separated list of
Lumora usernames allowed to see the admin interface. Firestore additionally
requires `roles/{firebaseUid}` with `{ admin: true }` for privileged writes.

Password recovery uses Firebase email reset links. Security-question recovery endpoints are disabled for older clients; deploy the Functions update as well as the app.
The Codemagic iOS preview and signed beta enable native Apple sign-in, session
saving, private group rankings, and feedback. Verify the Firebase Apple provider
and deploy the corresponding Functions and rules to the build's Firebase project
before distributing it. Follow the [account deletion release checks](scripts/ACCOUNT-DELETION.md)
for the deletion worker. Server-side Premium verification uses the RevenueCat
credentials in [MONETIZATION.md](MONETIZATION.md). Enable
`VITE_LUMORA_APPLE_SIGN_IN` for the configured web origin and set
`VITE_LUMORA_PUBLIC_URL` to the official HTTPS origin in release builds.

Never use StudyGrove's Firebase values in Lumora.

## Firebase identity and compatibility

Email and configured social providers authenticate directly with Firebase. Returning username-only accounts sign in using their historical Firebase email alias. The Vercel account API verifies the ID token and resolves the UID to its original profile. It verifies age eligibility and claims usernames in Firestore transactions. Local Vite serves the same handler. Sign in to the Vercel CLI with access to the linked Lumora project so the server can obtain its development identity. Firestore continues
to use the existing Lumora preferences, history, and group collections.
Cloud Functions own session saves, wallet changes, and group changes.
Release the account API on both Lumora sites before distributing the app.
It handles community consent, global rankings, and ranking opt-in. The
corresponding Cloud Functions serve older clients. Deploy `launchUserSafety`
for community safety controls. Raw ranking totals and
existing class and room data remain closed to ordinary Firestore clients.

## Firebase deployment

The Spark account API uses a restricted Google service identity through Vercel workload identity federation. Review a preview with its deployment-specific IAM binding, run the account and Firestore rules tests, deploy the reviewed Firestore rules, and release the same tested client and API to both Lumora sites. Check returning and new accounts before distributing the native build. For optional Cloud Functions, use a separate Blaze staging project. Set
`LUMORA_DELETION_STORAGE_BUCKET` to that environment's confirmed Storage bucket.
Coordinate backend and client rollout using the [account deletion runbook](scripts/ACCOUNT-DELETION.md).

```bash
npm --prefix functions ci
firebase deploy --project <staging-project-id> --only functions,firestore,storage
```

The Codemagic simulator workflow imports the six Firebase client settings from the `firebase` group. It validates configuration, checks the bundled assets, then installs and launches the app on an iPhone simulator. Inspect the launch screenshot in the build artifacts. The native account API uses the HTTPS endpoint on lumora-one.vercel.app.

### Live study timer

On iPhone, the timer appears on the Lock Screen and Dynamic Island on iOS 16.2 or later. Pause and Resume require iOS 17 or later. Android uses a quiet ongoing notification and its existing notification permission. The **Show study timer on Lock Screen** switch is under **Menu → Account → Notifications**. Automatic Pomodoros display the full plan clock while the app sleeps. The label shows the last confirmed phase until Lumora wakes. Tap **Open Lumora** to end and save the session. Local completion reminders are reconciled when the app processes a native timer action.

The `lumora-testflight` workflow uses the existing App Store distribution profiles `Lumora_iOS_Production_2026` for `com.lumorastudy.app` and `LumoraLIVE` for `com.lumorastudy.app.LiveActivity`. Both profiles must use the same Apple team and distribution certificate. The workflow archives both targets with matching versions and verifies both embedded profiles before publishing.

### iOS bundle ID and release setup

iOS uses `com.lumorastudy.app`. Android uses `com.lumora.app`. For iOS, run `npm run build`, `npm run ios:configure`, then `npm run ios:sync`. For Android, run `npm run build` and `npx cap sync android`. Always name a platform when syncing or copying native assets. On macOS use Xcode to archive, and use JDK 21 for Android.

1. **Apple Developer and App Store Connect.** The `lumora-testflight` workflow uses the **Lumora App Store Connect** integration and App Store distribution signing for `com.lumorastudy.app`. Keep the matching Apple Distribution certificate and private key available in Codemagic’s team signing identities. The workflow prefers the configured name for each bundle ID. When Codemagic’s reference name differs from the Apple profile name, the workflow uses the unique installed profile for that exact bundle ID. The App Store Connect Lumora record must use the [explicit App ID](https://developer.apple.com/help/account/identifiers/register-an-app-id/). [Codemagic signing](https://docs.codemagic.io/yaml-code-signing/signing-ios/)
2. **Firebase and Google Cloud.** In Firebase project **`lumora-c8437`**, open **Project settings → General → Your apps → Add app → iOS** and register `com.lumorastudy.app`. Keep the existing Auth users, providers, database, Storage and six `VITE_FIREBASE_…` values. Under **Authentication → Sign-in method**, check that Google is enabled. In the same Google Cloud project, open **Google Auth Platform → Clients** and verify an **iOS** OAuth client for the new bundle ID. Keep the existing web and Android clients. Download the new app’s `GoogleService-Info.plist` from Firebase. Confirm that its `CLIENT_ID` matches the iOS client and that `REVERSED_CLIENT_ID` is present. The signed workflow uses the public OAuth identifiers in `ios/LumoraGoogleAuth.production.plist` by default. To override them in Codemagic, set `LUMORA_IOS_GOOGLE_PLIST_BASE64` in the `firebase` group. For local Xcode builds, place the Firebase plist at `ios/GoogleService-Info.plist`. If the registered iOS client changes, update the tracked production identifiers. Simulator builds support email without a Google plist. [Firebase Apple setup](https://firebase.google.com/docs/ios/setup/) · [Firebase Google sign-in](https://firebase.google.com/docs/auth/ios/google-signin) · [Google OAuth clients](https://support.google.com/cloud/answer/15549257)
3. **Existing Apple accounts.** If Lumora already has Apple users, group the new App ID with the existing Lumora primary Sign in with Apple App ID when available. Retain the working Services ID, return URL and private relay configuration. Review the Firebase Apple provider’s Team ID, key ID, private key and Services ID against the Apple configuration. Before inviting testers, verify that a returning Apple user restores the same Firebase UID and study history, and test authorization revocation during deletion. If the previous primary App ID cannot be used, resolve Apple identity continuity before enabling the new build for those users. Keep native Apple sign-in disabled in the ad hoc simulator workflow. [Apple app grouping](https://developer.apple.com/help/account/capabilities/group-apps-for-sign-in-with-apple/) · [Firebase Apple provider](https://firebase.google.com/docs/auth/ios/apple)

A new iOS bundle ID installs in a separate app sandbox. Returning users can sign in to recover synced data. Sync pending iPhone sessions from the old preview before removing it.

### Capabilities to configure when implemented

- **Push notifications.** Enable Push Notifications for the new explicit App ID and target, regenerate signing profiles, and configure Apple Push Notification service (APNs) credentials for the new Firebase iOS app if using FCM. Use `com.lumorastudy.app` as the regular APNs topic. Register fresh device tokens. [Firebase Messaging setup](https://firebase.google.com/docs/cloud-messaging/ios/get-started)
- **In-app purchases.** Configure StoreKit products and subscriptions in the App Store Connect record for `com.lumorastudy.app`. Point transaction verification and App Store Server Notifications at that record and test purchase and restore in the sandbox. [App Store Connect in-app purchases](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/overview-for-configuring-in-app-purchases/)
- **AdMob.** Register and link the iOS app to its new App Store listing. Add the new iOS AdMob app ID as `GADApplicationIdentifier` and configure ad units, consent and attribution when adding the ads SDK. [Google Mobile Ads iOS setup](https://developers.google.com/admob/ios/quick-start)

## Native notifications and sign-in checks

**Menu → Account → Notifications** has per-device switches for sessions, daily study, streaks, exams, and Planner due dates. Test on physical iOS and Android devices with the app backgrounded and the phone locked. Start a countdown, pause past its original deadline, resume it, and stop before a deadline. Confirm that a Pomodoro continues to deliver reachable boundaries while locked and stops at a manual next-round prompt. Test denied notification access, the Android alarm setting, opt-out, Planner edits, sign-out, and iOS offline study. Android can delay alarms in Doze or after changes to device settings. Check the web and native build with the existing Codemagic iOS and Android workflows. Capacitor sync registers both plugins. Local alerts require no Apple push entitlement or Firebase Cloud Messaging configuration.

For precise email sign-in errors, verify staging with Firebase Authentication's email enumeration protection turned off. Confirm the SDK returns `auth/user-not-found` and `auth/wrong-password` for the respective cases and that password reset still gives the same public response for both. The Firebase setting is project-wide and can reveal whether an email is registered. Apply the production setting only after those staging checks. When Firebase returns a masked credential error, Lumora displays a combined message.

## Vercel

Keep the existing Lumora project and settings:

- Root Directory: `ascendu/ascendu`
- Framework: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- Install Command: `npm ci`

Test the migration on a branch Preview deployment first. Do not promote it to
Production until authentication, existing accounts/data, session writes,
leaderboards, and responsive interactions have been approved.
