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
The launch app requires the Cloud Functions backend on Blaze. Set
`VITE_LUMORA_PUBLIC_URL` to the official HTTPS origin in release builds.

Never use StudyGrove's Firebase values in Lumora.

## Firebase identity and compatibility

New users start with Firebase email, Google, or Apple sign-in. Existing
username-only accounts use a callable to verify credentials and sign in
without exposing their private username-to-email mapping. Firestore continues
to use the existing Lumora preferences, history, and group collections.
Cloud Functions own session saves, wallet changes, group changes, and group
rankings. Existing class and room data is retained with client access closed.

## Firebase deployment

Use an explicit Blaze staging project before deploying to production. Set
`LUMORA_DELETION_STORAGE_BUCKET` to that environment's confirmed Storage bucket.
Coordinate backend and client rollout using the [account deletion runbook](scripts/ACCOUNT-DELETION.md).

```bash
npm --prefix functions ci
firebase deploy --project <staging-project-id> --only functions,firestore,storage
```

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
