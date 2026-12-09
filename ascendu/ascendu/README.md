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

`VITE_LUMORA_AUTH_FUNCTIONS` controls the optional recovery-question UI.
Set `VITE_LUMORA_LAUNCH_FUNCTIONS=true` only when the session, group and reward functions are deployed. Enable `VITE_LUMORA_APPLE_SIGN_IN` after configuring the Apple provider in Firebase. Set
`VITE_LUMORA_PUBLIC_URL` to the official HTTPS origin in release builds.

Never use StudyGrove's Firebase values in Lumora.

## Firebase identity and compatibility

Email and configured social providers authenticate directly with Firebase. Returning username-only accounts sign in using their historical Firebase email alias. The Vercel account API verifies the ID token and resolves the UID to its original profile. It verifies age eligibility and claims usernames in Firestore transactions. Local Vite serves the same handler. Sign in to the Vercel CLI with access to the linked Lumora project so the server can obtain its development identity. Firestore continues
to use the existing Lumora preferences, history, and group collections.
Cloud Functions own session saves, wallet changes, group changes, and group
rankings. Existing class and room data is retained with client access closed.

## Firebase deployment

The Spark account API uses a restricted Google service identity through Vercel workload identity federation. Review a preview with its deployment-specific IAM binding, run the account and Firestore rules tests, deploy the reviewed Firestore rules, and release the same tested client and API to both Lumora sites. Check returning and new accounts before distributing the native build. For optional Cloud Functions, use a separate Blaze staging project. Set
`LUMORA_DELETION_STORAGE_BUCKET` to that environment's confirmed Storage bucket.
Coordinate backend and client rollout using the [account deletion runbook](scripts/ACCOUNT-DELETION.md).

```bash
npm --prefix functions ci
firebase deploy --project <staging-project-id> --only functions,firestore,storage
```

The Codemagic simulator workflow imports the six Firebase client settings from the `firebase` group. It validates configuration, checks the bundled assets, then installs and launches the app on an iPhone simulator. Inspect the launch screenshot in the build artifacts. The native account API uses the HTTPS endpoint on lumora-one.vercel.app.

The iOS Google flow uses the OAuth client and URL scheme from Firebase’s registered Lumora iOS app for bundle ID `com.lumora.app`. Email sign-in is also available in the Codemagic simulator preview.

Keep `VITE_LUMORA_IOS_APPLE_SIGN_IN` disabled in the simulator workflow. The simulator uses Xcode’s local ad hoc signature for Keychain access and checks it before publishing the preview. To enable it in a signed build, enable Sign in with Apple on the Apple App ID and refresh the provisioning profile. Configure the Apple provider and OAuth code flow in Lumora Firebase Authentication before enabling the flag. Test Apple sign-in and token revocation during account deletion in TestFlight.

For native builds, run `npm run build` and `npx cap sync`. Produce the signed
Android bundle with JDK 21 and archive the iOS app in Xcode on macOS.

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
