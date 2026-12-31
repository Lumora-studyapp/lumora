# Lumora subscriptions and advertising

## Build and account boundaries

Lumora uses Capacitor 8.5.1 and Swift Package Manager. RevenueCat 14.2.0 (core and UI) uses Android Gradle Plugin 8.13.2, and the AdMob 8.5.1 plugin supports Capacitor 8. Both use the existing iOS bundle ID `com.lumorastudy.app` and Android package `com.lumora.app`.

Open Lumora Premium from **Menu → Account → Subscriptions** or from the shop. Coins, owned cosmetics, study history and the existing Firebase project remain the same. Premium removes all advertising, lifts the three-group participation limit, and raises the owner’s group capacity from 20 to 100 members. Existing groups and members stay in place on downgrade. New additions follow the current caps. Eligible free adult accounts can tap their coin balance on the Study screen, skin shop or background shop and voluntarily watch an ad for 50 coins.

Firebase Auth supplies the immutable user UID and ID token through the app's existing authenticated API transport. RevenueCat uses that UID in production and `lumora-test:<uid>` in test environments. If changing auth providers later, preserve the original stable purchase identity through a trusted migration mapping. Change the authentication adapter and server token verifier rather than assigning existing subscribers new RevenueCat IDs.

## RevenueCat dashboard setup

1. Sign in to the Lumora RevenueCat project and confirm its Test Store is associated with the supplied public test key.
2. Create an entitlement with lookup key `lumora_premium`.
3. Create a monthly subscription `monthly` and annual subscription `yearly` in **Test Store**. Set the US test prices to **USD 5.00 per month** and **USD 50.00 per year** with the matching renewal periods. Attach both to that entitlement.
4. Create the current offering (for example `default`), using the standard Monthly and Annual packages, and attach the respective products. Account and onboarding use the same Lumora paywall. It reads store-provided localized prices from the current RevenueCat offering and purchases those packages through RevenueCat. If a package or price changes before checkout, the screen reloads the plans and asks the user to review them. Enable RevenueCat Customer Center for in-app subscription management.
5. Register the real apps in RevenueCat for Apple and Google when ready. Use the bundle/package IDs above, connect App Store Connect and Play Console, create the actual recurring products, attach them to the same entitlement and map them to the matching packages. Set the same US prices for new subscriptions in App Store Connect and Google Play Console. Preserve existing subscriber prices. If a store lacks an exact price point, confirm the replacement before publishing. Keep the current RevenueCat offering mapped to the corresponding store products so Lumora displays their localized prices. Review the dashboard's restore/transfer behavior (keep purchases with the original App User ID to prevent another Lumora account on the same store account from acquiring them) and restrict sandbox entitlements to intended testers.
6. Create a **REST API v2 secret key** scoped to `customer_information:subscriptions:read`, locate the RevenueCat project ID, and securely set the Vercel environment values below. The Test Store SDK key is a public client key and cannot replace the REST API secret.

The application queries RevenueCat's v2 environment-filtered subscription API on sign-in, foreground, subscription changes, restoration, periodically during use, and before forced ads. It uses RevenueCat's `gives_access` decision for cancellation, expiry, grace periods, pending payments and refunds. Cancellation may leave access active through the paid period. Every response is tied to the server-authenticated account. An unavailable server leaves premium status unknown and prevents forced ads. No client writes a premium grant to Firestore.

## iOS trial experiment

The app uses the current RevenueCat offering. If iOS has no current assignment, it can use an offering explicitly named `default`. It accepts standard Monthly and Annual packages, or a unique custom package with the corresponding StoreKit renewal period and localized price. Annual starts selected on iOS when it is available. Assignment and trial activation happen in the store and RevenueCat dashboards. The client has no local trial clock and cannot grant free access.

When iOS reports a catalog configuration failure, check that the build's Apple SDK key belongs to the RevenueCat iOS app for `com.lumorastudy.app`. Check the Apple monthly and annual product IDs, storefront availability and purchase agreements in App Store Connect, then confirm RevenueCat imports those exact products and maps them to the offering. An introductory eligibility failure still permits the full-price plans to display. A store error alone cannot distinguish a dashboard mismatch from unavailable products.

The iOS paywall distinguishes RevenueCat credential failure (RC-11) from catalog failure (RC-23). The signed Codemagic beta and release workflows also run the Apple catalog check. With the App Store Connect integration variables available to the build step, the log identifies the actual monthly and annual product IDs and review states for the signed bundle. Use those records to compare the RevenueCat Apple app and its current offering. For a signed Apple build, add `VITE_LUMORA_IOS_MONTHLY_PRODUCT_ID` and `VITE_LUMORA_IOS_ANNUAL_PRODUCT_ID` as non-secret variables to the Codemagic variable group loaded by that workflow using the exact App Store Connect IDs. Set both only after both products are attached to `lumora_premium` in RevenueCat. When the offering is empty or fails with RC-23, the app can load these products directly through RevenueCat’s StoreKit bridge and show Apple’s localized prices. It validates each product’s renewal interval and checks the price again before checkout. This does not recover from invalid RevenueCat credentials or products missing from StoreKit.

After StoreKit reports a canceled purchase, iOS may show the optional follow-up once per paywall visit. Its Monthly action returns to the existing store-priced paywall and requires a new purchase tap. Continue free dismisses the paywall. The selected reason is used in the current screen and is not stored or reported.

1. In App Store Connect, configure two monthly subscriptions in the same subscription group at the same level. Match renewal prices and availability across storefronts. Give one a one-week free trial and the other a one-month free trial. Leave existing subscriber terms unchanged.
2. Attach both products to `lumora_premium`. In RevenueCat create two offerings with identical Annual packages. Map each Monthly package to its respective iOS product. Keep other platforms on their current products. Preserve the default offering outside the experiment.
3. In RevenueCat Experiments target new iOS customers on the trial-aware build. Split traffic equally. Verify that the existing App User ID keeps its assignment across launches. Keep pricing, copy, presentation order and other benefits constant. The store determines individual eligibility within the subscription group.
4. Verify both assignments on TestFlight with fresh sandbox accounts. Check the localized renewal amount, duration, zero due today, renewal disclosure, restore, cancellation, free exit, and an already-used introduction. Reopen checkout after changing eligibility or the current offer. A stale tap must require a new review. Check Android using a Play test subscription with a trial and a paid phase.
5. Compare paid conversion and revenue per assigned customer using equally mature cohorts in RevenueCat. Allow the full month plus renewal reporting time. Keep trial starts separate from paid renewals. Stop assignment in RevenueCat to return to the default offer.

## Setup rollout and measurement

- Ship the account endpoint and `updateLaunchWallet` together. A newly claimed username gets one welcome grant of 10 coins once a study plan exists. Deploy the existing session endpoints and enable `VITE_LUMORA_LAUNCH_FUNCTIONS` for the wallet and session sync. The guest import uses the existing seven-day session window and the original session ID.
- New setup defaults on. `VITE_LUMORA_NEW_ONBOARDING=false` selects the previous entry flow. Previously registered users keep their profiles. For native builds run the normal Capacitor sync and check notifications, haptics, audio interruptions, safe areas and Reduce Motion on device.
- Deploy `recordJourney` and the scheduled `reviewJourneys` together before setting `VITE_LUMORA_FUNNEL=true`. The client batches first occurrences under a random installation journey ID. The function writes one private record to `setupJourneys` and updates `setupTotals` by UTC start day, platform and build. A daily hash of the request IP limits writes in `setupRates`. No survey replies, names, subjects or Firebase user IDs are stored in these event records.
- The daily review counts incomplete journeys after seven inactive days at the furthest screen reached. Later progress reverses that count. Raw journeys expire after 30 days and rate counters after one day, with deletion on the next cleanup. Monitor scheduled runs. Only aggregate counts remain long term. Review privacy disclosures before activating collection.
- Compare `complete` with `step1`, `converted` with `paywall`, and first `saved` and `synced` with `complete`. A conversion is a successful checkout followed by verified Premium access, which can include trial access. The server entitlement remains authoritative. Firebase counts are directional and may include offline retries or missed events.

## AdMob information required

| Identifier | Meaning |
| --- | --- |
| iOS AdMob app ID | `ca-app-pub-6557740185513583~1936750119` for `com.lumorastudy.app` |
| Android AdMob app ID | `ca-app-pub-…~…`, registered to `com.lumora.app` |
| iOS rewarded ad unit | `ca-app-pub-6557740185513583/2768284352` |
| iOS interstitial ad unit | `ca-app-pub-6557740185513583/9714992770` |
| Android rewarded and interstitial ad unit IDs | Two `ca-app-pub-…/…` values |
| AdMob publisher ID | `pub-6557740185513583` |
| Store developer website | The public website hostname on both store listings, serving app-ads.txt at its root |

Enter the publisher's legal name, account verification and payment information in AdMob directly if Google requires them. That information is not part of the app's code. Use the same publisher account for its configured units and app-ads.txt.

Set the iOS rewarded ad unit to reward **50** with item name **coins**. Deploy the updated backend, then open the ad unit’s Advanced settings → Server-side verification → Set up and verify callback URL. Use `https://lumora-one.vercel.app/api/admob-ssv`, leave User ID empty, and enter `lumora-ssv-verification` in the Custom data testing field. Choose Verify URL, Use verified URL, and Save. The backend validates Google's signed probe and the configured rewarded unit without crediting a wallet. If Lumora's production API hostname changes, update this URL and the existing native API adapter consistently. Google's sample ad units are used for debug development and do not grant coins. Use a separate test ad-unit configuration and Google-registered test devices for a full SSV callback test before enabling real ads. The normal production callback only accepts an issued claim for the configured unit, Google's signature, the configured reward and a unique transaction ID.

Create and publish appropriate Google UMP privacy messages for each app in AdMob **Privacy & messaging**. Lumora checks UMP before initializing the ad SDK and invokes the form when required. The Advertising privacy choices action in Coins and Subscriptions can reopen the options form. Requests use non-personalized advertising and general-audience content; adult eligibility must be verified through the server first. Apps remain available for 13+ users, and advertising is withheld below 18 or when eligibility is unknown. The iOS ATT usage description is present for applicable UMP IDFA permission flows. UMP handles any required permission prompt. Lumora requests non-personalized ads and does not separately prompt for ATT or make access or reward eligibility conditional on ATT authorization. Android's advertising-ID permission is removed. Review SDK privacy manifests and store privacy/data safety disclosures using the final published AdMob settings and actual behavior. Adult eligibility stores the result and check date, not the birth date.

Lumora attempts one interstitial on dismissal of every second eligible, locally saved study session with at least five minutes of focused time. The count is per account and device. Duplicates do not count, and unavailable ads do not carry over. First-time onboarding records ad eligibility once per account. Accounts under 18 and existing accounts without a saved result receive no ads and are not prompted again. The ad flow checks session and account state again before display. Rewarded ads are voluntary, with three requests per UTC day and five minutes between production reward claims per account on the server. Google SSV alone authorizes real coins. Duplicate callbacks, mismatched units, forged callbacks and locked/deleted accounts cannot issue new credits.

## Environment configuration

Set the appropriate non-secret configuration in the native build shell or Codemagic. The debug preview workflows supply the existing Test Store key and Google test app/ad units. The signed TestFlight workflow defaults to `sandbox`, which uses Google demo ads and the Apple sandbox for purchases. The backend needs `LUMORA_ALLOW_TEST_MONETIZATION=true` and working RevenueCat REST credentials for ad eligibility checks. Set `VITE_LUMORA_MONETIZATION_MODE=off` to disable monetization in a beta build. The signed workflow supplies the confirmed iOS AdMob IDs automatically when production mode is selected. Set production flags only after configuring and testing their associated services. Never enable production payment or advertising flags until the real store products, publisher IDs and disclosures are configured and the sandbox flows are verified.

| Native/web build setting | Value |
| --- | --- |
| `VITE_LUMORA_MONETIZATION_MODE` | `off`, `test` (native debug), `sandbox` (store testing only), or `production` |
| `VITE_LUMORA_REVENUECAT_TEST_KEY` | Public Test Store key (provided) |
| `VITE_LUMORA_REVENUECAT_IOS_KEY` and `VITE_LUMORA_REVENUECAT_ANDROID_KEY` | Public platform SDK keys, `appl_…` and `goog_…` |
| `VITE_LUMORA_ENABLE_PRODUCTION_PAYMENTS`, `VITE_LUMORA_ENABLE_PRODUCTION_ADS` | Default false; explicit release activation |
| `LUMORA_IOS_ADMOB_APP_ID`, `LUMORA_ANDROID_ADMOB_APP_ID` | Native AdMob application IDs. The debug default is Google's sample ID. |
| `VITE_LUMORA_ADMOB_IOS_APP_ID`, `VITE_LUMORA_ADMOB_ANDROID_APP_ID` | Must match the native app IDs for production advertising |
| `VITE_LUMORA_ADMOB_IOS_REWARDED_ID`, `VITE_LUMORA_ADMOB_IOS_INTERSTITIAL_ID` | iOS production ad units |
| `VITE_LUMORA_ADMOB_ANDROID_REWARDED_ID`, `VITE_LUMORA_ADMOB_ANDROID_INTERSTITIAL_ID` | Android production ad units |

Set these **server-side** values in Vercel's environment settings in the existing Lumora project. The existing Firebase Admin identity and protected wallet transaction are reused, including when Firebase Cloud Functions billing is disabled.

| Vercel server/build variable | Value |
| --- | --- |
| `LUMORA_REVENUECAT_PROJECT_ID` | RevenueCat project ID |
| `LUMORA_REVENUECAT_SECRET_KEY` | Secret REST API v2 key (server only) |
| `LUMORA_ALLOW_TEST_MONETIZATION` | true for explicit test/sandbox environment verification |
| `LUMORA_REVENUECAT_SANDBOX_UIDS` | Comma-separated Firebase UIDs of dedicated App Review or production-build sandbox testers. Leave empty for ordinary users. |
| `LUMORA_ENABLE_PRODUCTION_PAYMENTS`, `LUMORA_ENABLE_PRODUCTION_ADS` | Default false; enable independently when approved |
| `LUMORA_ADMOB_IOS_REWARDED_UNIT_ID`, `LUMORA_ADMOB_ANDROID_REWARDED_UNIT_ID` | Same real rewarded IDs as native build. Only these units can credit coins. |
| `LUMORA_ADMOB_PUBLISHER_ID` | `pub-6557740185513583`; source and Vercel build both serve the authorized seller record at `/app-ads.txt`. |

For groups, configure the same RevenueCat project ID in the Firebase Functions runtime and bind the `LUMORA_REVENUECAT_SECRET_KEY` with Firebase Secret Manager. Deploy the updated group functions and group reward callable before releasing the client. Groups use production entitlements by default. For an isolated Firebase staging project only, set `LUMORA_GROUP_BILLING_MODE=test` and `LUMORA_ALLOW_TEST_MONETIZATION=true` to verify Test Store group benefits. The callable decides the environment independently of client input.

Never prefix the REST secret with `VITE_`. The browser can securely retrieve verified premium access from the authenticated endpoint, but it has no native checkout or AdMob initialization. When Vercel deploys, check `/app-ads.txt` on the developer website and use AdMob's crawler status to verify authorization. The app's privacy policy documents the new configurable service behavior. Review store policies and disclosures before turning on production ads or subscriptions. The RevenueCat dashboard is where product availability, pricing, transfer policy and Customer Center are configured.

## Native and browser verification

From `ascendu/ascendu`, run `npm ci`, `npm test`, and `npm run build`. For group limit checks, run `npm --prefix functions ci` and `node --test functions/test/groupLimits.cjs`. For iOS use `npm run ios:configure`, `npm run ios:monetization` and `npm run ios:sync` followed by Xcode simulator compilation. For Android use `npx cap sync android`, JDK 21, Android SDK platform 36 and `gradlew assembleDebug`.

**Codemagic**: use Lumora iOS Test Build and Lumora Android Test Build. Both generate native preview artifacts with Test Store and no production ad units. Keep the optional extra iOS CI simulator smoke check off for normal Quick Launch. The signed iPhone beta workflow uploads a sandbox build to TestFlight. Use the dedicated Lumora App Store release candidate workflow for a production archive. It exports the signed IPA and an inventory of packaged privacy manifests for review. A Test Store key must never be configured in a Release binary; the native debug guard enforces that. Use the actual platform public key with `sandbox` mode and a dedicated test account for store sandbox verification in TestFlight or Play testing tracks. The same eventual App Store release binary uses `production` mode. To let dedicated reviewers verify an Apple sandbox purchase in that binary, configure their Firebase UIDs in `LUMORA_REVENUECAT_SANDBOX_UIDS` on Vercel and in the Firebase Functions runtime, with `LUMORA_ALLOW_TEST_MONETIZATION=true`, and include those App User IDs in RevenueCat's sandbox access policy. Ordinary users continue to use production entitlement data.

Verify monthly/annual price display, a successful sandbox purchase, cancellation/failure, restore after reinstallation while signed in with the same UID, no cross-account entitlement inheritance, renewal cancellation with continued access through period end, expiration/refund, and web premium status. Check consecutive completed sessions for one ad attempt each after dismissal. Confirm no automatic ads during an active or paused session, for Premium or unknown status, or for an ineligible account. Test Free accounts at ages 13–17 and 18+ in supported regions. Confirm that teen requests pass the under-age-of-consent setting to both AdMob and UMP and that a profile change reapplies the age treatment. Verify UMP rejection, privacy form access, ad load failures, the test reward message with unchanged real coins, valid SSV with an owned eligible claim, replay rejection, and wallet refresh across devices. Validate iOS/Android privacy permissions and store configuration on real devices before enabling production.

Official resources: [RevenueCat Capacitor](https://www.revenuecat.com/docs/getting-started/installation/capacitor), [Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store), [RevenueCat API v2](https://www.revenuecat.com/docs/api-v2/customer/resources), [Google SDK privacy](https://developers.google.com/admob/ios/privacy/data-disclosure), [Google SSV](https://developers.google.com/admob/android/ssv), [AdMob app-ads.txt](https://support.google.com/admob/answer/9363762), and [Capacitor AdMob](https://github.com/capacitor-community/admob).

## iOS App Store release sequence

### RevenueCat and Apple

- In App Store Connect, make sure Lumora's bundle identifier is `com.lumorastudy.app`, the Paid Apps Agreement is accepted, and required banking and tax information is complete.
- In RevenueCat, add an Apple App Store app to the existing Lumora project. Generate an In-App Purchase key under App Store Connect → Users and Access → Integrations → In-App Purchase, and upload the downloaded key and Issuer ID in RevenueCat. Configure the App Store Connect API integration for product import, and Apple's server notifications using the URL supplied by RevenueCat. Keep the private keys in the provider dashboards.
- Create or verify the monthly and annual auto-renewable subscriptions in App Store Connect. Use the actual approved prices. Import these products into RevenueCat, attach them to `lumora_premium`, and map them to the current offering's standard Monthly and Annual packages. Confirm Lumora’s paywall includes the same benefits, total recurring price, duration, automatic renewal terms, restore and cancellation access, privacy policy, and terms of use.
- Copy the Apple app's public SDK key (`appl_…`) from RevenueCat → API keys into `VITE_LUMORA_REVENUECAT_IOS_KEY` in Codemagic. Keep the existing Vercel REST secret server-side. Verify the Apple sandbox product purchase and restore with a Firebase account and Apple sandbox tester. Test cancellation through Apple's subscription settings and verify expiration.
- For the production binary, configure deployed launch functions and the applicable RevenueCat server secret in Firebase so advertised group benefits work. Use `VITE_LUMORA_LAUNCH_FUNCTIONS=true`, `VITE_LUMORA_MONETIZATION_MODE=production`, and `VITE_LUMORA_ENABLE_PRODUCTION_PAYMENTS=true` in Codemagic. Set `LUMORA_ENABLE_PRODUCTION_PAYMENTS=true` in Vercel and redeploy. Attach the first subscriptions to the App Store version and supply a dedicated review account with sandbox access in Review Notes.

### AdMob

- In AdMob, verify the iOS app and two unit IDs above, the 50 coins reward, the SSV URL, and published UMP privacy messages. Set appropriate ad content rating and enable age-appropriate ad controls. Use Google-registered test devices during integration testing.
- The repository includes `google.com, pub-6557740185513583, DIRECT, f08c47fec0942fa0` in app-ads.txt. In Vercel, set `LUMORA_ADMOB_PUBLISHER_ID=pub-6557740185513583` and `LUMORA_ADMOB_IOS_REWARDED_UNIT_ID=ca-app-pub-6557740185513583/2768284352`. After deploying, confirm the developer website's root `/app-ads.txt` returns that exact record and use the same website in App Store Connect's Marketing URL. In AdMob, verify the app and request a recrawl if needed.
- Test the signed beta in sandbox mode with Google demo ads. Test real SSV on a registered test device with the configured rewarded unit before going live. In the release workflow set `VITE_LUMORA_MONETIZATION_MODE=production` and `VITE_LUMORA_ENABLE_PRODUCTION_ADS=true`, then enable `LUMORA_ENABLE_PRODUCTION_ADS=true` in Vercel and redeploy the backend. The production unit only credits valid signed claims for 50 coins. The existing limit of three attempts per UTC day and five minutes between requests applies.
- Submit the final SDK privacy and App Store privacy disclosures for the actual configuration, disclose third-party advertising and purchase data, verify ATT behavior on a real iPhone with permission granted and denied, and confirm the advertising privacy choices control works. Provide App Review with steps to find subscriptions and the coin balance reward.
