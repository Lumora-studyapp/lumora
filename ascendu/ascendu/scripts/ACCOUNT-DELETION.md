# Account deletion release checks

The shared app opens an identity-verification dialog from **Account → Delete account**.
Only **Verify and delete** submits a request. **Keep account** returns the user to Account.
The public route is
**/delete-account** and also works without Lumora installed. Set
`VITE_LUMORA_PUBLIC_URL` to the confirmed public HTTPS origin before building
either mobile app. The installed app uses that origin for browser-based
Google and Apple verification and for portable receipt links.

## Deploy and verify

- Deploy the launch bundle and Functions to staging as one release. The restricted rules depend on the new callable sign-in, session, wallet, and community flows. Coordinate the production rules change with the client update and retire the old `recordSession` and `claimWeeklyWardrobe` callables in the same cutover. Verify a fresh and a returning account around the cutover.
- Set up a community responder with the Firestore role `roles/{uid}.communityModerator = true`. The report queue is under Groups and Friends on the Board. Include moderation and locked-out deletion in the handover and use separate fixture accounts for each workflow.

- Use an explicit staging Firebase project on Blaze first. Configure Auth
  providers, authorized web domains, the default Firestore database and
  Storage bucket. Test the Apple provider's token revocation configuration.
- Deploy Firestore and Storage rules together with the Cloud Functions before
  publishing the web UI or submitting builds. Set the Functions parameter
  `LUMORA_DELETION_STORAGE_BUCKET` to the exact bucket in the web build's
  `VITE_FIREBASE_STORAGE_BUCKET`. Check the bucket's soft-delete and versioning
  policies and your Firestore backup schedule against the public privacy policy.
- Confirm the scheduled retry function is active. Set a Cloud Logging alert
  for **At least one Lumora deletion request needs operator attention** and
  assign a responder. A request remains Requested when processing has failed.
  Review the restricted job's phase and correct the cause before retrying.
- Verify password, legacy username, Google and Apple users on the production-like
  public origin and the signed test builds. Verify completion with a private
  browser and ensure confirmation works after signing out. Use seeded accounts
  and never use a real user's account for a release check. Verify the seven-day
  target and support coverage before publishing.
- In Play Console, enter the final HTTPS **/delete-account** URL in the
  Data Safety account deletion field. In App Store Connect review notes,
  give the tap path **Account → Delete account** and provide a separate
  disposable reviewer account.

## Web requests when a user cannot sign in

A designated privacy operator needs a Firestore role document at
`roles/{operatorFirebaseUid}` containing `privacyAdmin: true`, provisioned
by an authorized Firebase administrator. It is separate from the app's general
admin role. Confirm ownership using a verified contact or an approved account
recovery procedure. Never request a password or forward a verification code.
If ownership cannot be established, explain in the support reply how the user
can recover their account before trying again.

After verification, sign in at **/delete-account**, enter the exact Firebase
UID, attest to the ownership check, verify the operator's own sign-in, and
submit the request. Reply to the verified requester with the private receipt
link. Legacy accounts with missing identity mappings should be reconciled in
Firebase before running support deletion. Keep support records under the
approved retention policy.

## Local integration test

From the app folder, install the Functions dependencies. Start the Firebase
Auth, Firestore, Storage, and Functions emulators with project
`demo-lumora-deletion` and set `LUMORA_DELETION_STORAGE_BUCKET` to
`demo-lumora-deletion.appspot.com` in the Functions emulator environment. Point `FIRESTORE_EMULATOR_HOST`,
`FIREBASE_AUTH_EMULATOR_HOST`, `FIREBASE_STORAGE_EMULATOR_HOST`, and
`LUMORA_TEST_FUNCTIONS_HOST` at their local endpoints and run
`node --test functions/test/accountDeletion.emulator.cjs`. The test refuses
non-loopback hosts.

## Service provider cleanup

After Firebase account cleanup, the private receipt can show outstanding provider
erasure. `resumeAccountVendorErasure` retries RevenueCat and previously collected
linked PostHog data independently. It checkpoints successful providers and only
sets provider cleanup complete after their requests succeed. The receipt expires
30 days after completion. Historical receipts without provider status retain a
separate local-cleanup message.

- Configure `LUMORA_REVENUECAT_PROJECT_ID` in the Functions environment. Bind
  `LUMORA_REVENUECAT_ERASURE_KEY` through Secret Manager with customer deletion
  access. The worker requests deletion of the production and test customer IDs
  associated with the removed Firebase account. Keep the separate subscription
  entitlement key scoped to entitlement reads.
- Configure `POSTHOG_ERASURE_PROJECTS` through Secret Manager for any project that
  previously collected identified data. Use an empty object only when there are
  no such projects. Verify unlinked data expires under the actual provider
  retention setting.
- Test with disposable accounts in the service sandbox and verify erasure in
  each provider. Set monitoring for repeated failures and requests pending for
  six days. Support reviews stalled jobs and documents provider or tax retention.
  Lumora deletion never cancels a subscription. The user can cancel through the
  original store.
