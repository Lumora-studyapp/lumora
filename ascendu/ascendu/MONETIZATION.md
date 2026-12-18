# Lumora subscriptions and advertising

## Build and account boundaries

Lumora uses Capacitor 8.5.1 and Swift Package Manager. RevenueCat 14.2.0 (core and UI) uses Android Gradle Plugin 8.13.2, and the AdMob 8.5.1 plugin supports Capacitor 8. Both use the existing iOS bundle ID `com.lumorastudy.app` and Android package `com.lumora.app`.

Open Lumora Premium from **Menu → Account → Subscriptions** or from the shop. Coins, owned cosmetics, study history and the existing Firebase project remain the same. Premium removes automatic ads, lifts the three-group participation limit, and raises the owner’s group capacity from 20 to 100 members. Existing groups and members stay in place on downgrade. New additions follow the current caps. Optional rewarded ads are available to eligible accounts, including premium members who choose to watch.

Firebase Auth supplies the immutable user UID and ID token through the app's existing authenticated API transport. RevenueCat uses that UID in production and `lumora-test:<uid>` in test environments. If changing auth providers later, preserve the original stable purchase identity through a trusted migration mapping. Change the authentication adapter and server token verifier rather than assigning existing subscribers new RevenueCat IDs.

## RevenueCat dashboard setup

1. Sign in to the Lumora RevenueCat project and confirm its Test Store is associated with the supplied public test key.
2. Create an entitlement with lookup key `lumora_premium`.
3. Create a monthly subscription `monthly` and annual subscription `yearly` in **Test Store**. Set the US test prices to **USD 5.00 per month** and **USD 50.00 per year** with the matching renewal periods. Attach both to that entitlement.
4. Create the current offering (for example `default`), using the standard Monthly and Annual packages, and attach the respective products. Publish a paywall on that offering. The embedded Lumora paywall reads the store-provided localized prices and uses those packages directly. The additional store-offers action opens the RevenueCat paywall. Enable Customer Center for in-app subscription management.
5. Register the real apps in RevenueCat for Apple and Google when ready. Use the bundle/package IDs above, connect App Store Connect and Play Console, create the actual recurring products, attach them to the same entitlement and map them to the matching packages. Set the same US prices for new subscriptions in App Store Connect and Google Play Console. Preserve existing subscriber prices. If a store lacks an exact price point, confirm the replacement before publishing. Keep the app and RevenueCat paywall display tied to the store’s localized price. Review the dashboard's restore/transfer behavior (keep purchases with the original App User ID to prevent another Lumora account on the same store account from acquiring them) and restrict sandbox entitlements to intended testers.
6. Create a **REST API v2 secret key** scoped to `customer_information:subscriptions:read`, locate the RevenueCat project ID, and securely set the Vercel environment values below. The Test Store SDK key is a public client key and cannot replace the REST API secret.

The application queries RevenueCat's v2 environment-filtered subscription API on sign-in, foreground, subscription changes, restoration, periodically during use, and before forced ads. It uses RevenueCat's `gives_access` decision for cancellation, expiry, grace periods, pending payments and refunds. Cancellation may leave access active through the paid period. Every response is tied to the server-authenticated account. An unavailable server leaves premium status unknown and prevents forced ads. No client writes a premium grant to Firestore.

## AdMob information required

| Identifier | Meaning |
| --- | --- |
| iOS AdMob app ID | `ca-app-pub-…~…`, registered to `com.lumorastudy.app` |
| Android AdMob app ID | `ca-app-pub-…~…`, registered to `com.lumora.app` |
| iOS rewarded and interstitial ad unit IDs | Two `ca-app-pub-…/…` values |
| Android rewarded and interstitial ad unit IDs | Two `ca-app-pub-…/…` values |
| AdMob publisher ID | `pub-…` (16 digits) for app-ads.txt |
| Store developer website | The public website hostname on both store listings, serving app-ads.txt at its root |

Enter the publisher's legal name, account verification and payment information in AdMob directly if Google requires them. That information is not part of the app's code. Use the same publisher account for its configured units and app-ads.txt.

Set both rewarded ad units to reward **25** with item name **coins**. Enable server-side verification in each rewarded ad unit and specify `https://lumora-one.vercel.app/api/admob-ssv`. If Lumora's production API hostname changes, update this URL and the existing native API adapter consistently. Verify the callback in a test environment with an issued reward claim. Google's sample ad units are used for debug development and do not grant coins. Use a separate test ad-unit configuration and Google-registered test devices for a full SSV callback test before enabling real ads. The normal production callback only accepts an issued claim for the configured unit, Google's signature, the configured reward and a unique transaction ID.

Create and publish appropriate Google UMP privacy messages for each app in AdMob **Privacy & messaging**. Lumora checks UMP before initializing the ad SDK and invokes the form when required. The Privacy choices action can reopen the options form. Requests use non-personalized advertising and general-audience content; adult eligibility must be verified through the server first. Apps remain available for 13+ users, and advertising is withheld below 18 or when eligibility is unknown. The iOS ATT usage description is present for applicable UMP IDFA permission flows. Lumora does not independently solicit tracking permission or request personalized ads. Android's advertising-ID permission is removed. Review SDK privacy manifests and store privacy/data safety disclosures using the final published AdMob settings and actual behavior. Adult eligibility stores the result and check date, not the birth date.

Lumora attempts one interstitial on dismissal of each eligible, saved study session’s completion screen. Repeat dismissal of the same session does not start a second attempt. Account setup records ad eligibility. Accounts with unknown eligibility receive no ads. The ad flow checks session and account state again before display. Rewarded ads are voluntary, with three requests per UTC day and five minutes between production reward claims per account on the server. Google SSV alone authorizes real coins. Duplicate callbacks, mismatched units, forged callbacks and locked/deleted accounts cannot issue new credits.

## Environment configuration

Set the appropriate non-secret configuration in the native build shell or Codemagic. The debug preview workflows supply the existing Test Store key and Google test app/ad units. The signed beta defaults to payments and ads off. The optional store-sandbox mode uses platform-specific public keys on store testing tracks with explicitly enabled sandbox access. Never enable production payment or advertising flags until the real store products, publisher IDs and disclosures are configured and the sandbox flows are verified.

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
| `LUMORA_ENABLE_PRODUCTION_PAYMENTS`, `LUMORA_ENABLE_PRODUCTION_ADS` | Default false; enable independently when approved |
| `LUMORA_ADMOB_IOS_REWARDED_UNIT_ID`, `LUMORA_ADMOB_ANDROID_REWARDED_UNIT_ID` | Same real rewarded IDs as native build. Only these units can credit coins. |
| `LUMORA_ADMOB_PUBLISHER_ID` | Real `pub-…` publisher ID; Vite generates a root app-ads.txt record using Google's seller ID. Until provided it serves a comment only. |

For groups, configure the same RevenueCat project ID in the Firebase Functions runtime and bind the `LUMORA_REVENUECAT_SECRET_KEY` with Firebase Secret Manager. Deploy the updated group functions and group reward callable before releasing the client. Groups use production entitlements by default. For an isolated Firebase staging project only, set `LUMORA_GROUP_BILLING_MODE=test` and `LUMORA_ALLOW_TEST_MONETIZATION=true` to verify Test Store group benefits. The callable decides the environment independently of client input.

Never prefix the REST secret with `VITE_`. The browser can securely retrieve verified premium access from the authenticated endpoint, but it has no native checkout or AdMob initialization. When Vercel deploys, check `/app-ads.txt` on the developer website and use AdMob's crawler status to verify authorization. The app's privacy policy documents the new configurable service behavior. Review store policies and disclosures before turning on production ads or subscriptions. The RevenueCat dashboard is where product availability, pricing, transfer policy and Customer Center are configured.

## Native and browser verification

From `ascendu/ascendu`, run `npm ci`, `npm test`, and `npm run build`. For group limit checks, run `npm --prefix functions ci` and `node --test functions/test/groupLimits.cjs`. For iOS use `npm run ios:configure`, `npm run ios:monetization` and `npm run ios:sync` followed by Xcode simulator compilation. For Android use `npx cap sync android`, JDK 21, Android SDK platform 36 and `gradlew assembleDebug`.

**Codemagic**: use Lumora iOS Test Build and Lumora Android Test Build. Both generate native preview artifacts with Test Store and no production ad units. Keep the optional extra iOS CI simulator smoke check off for normal Quick Launch. The existing signed iPhone beta workflow remains the archive/upload workflow. A Test Store key must never be configured in a Release binary; the native debug guard enforces that. Use a platform-sandbox public key and a dedicated test account for actual store sandbox verification in TestFlight or Play testing tracks.

Verify monthly/annual price display, a successful sandbox purchase, cancellation/failure, restore after reinstallation while signed in with the same UID, no cross-account entitlement inheritance, renewal cancellation with continued access through period end, expiration/refund, and web premium status. Check consecutive completed sessions for one ad attempt each after dismissal. Confirm no automatic ads during an active or paused session, for Premium or unknown status, or for an ineligible account. Verify UMP rejection, privacy form access, ad load failures, the test reward message with unchanged real coins, valid SSV with an owned eligible claim, replay rejection, and wallet refresh across devices. Validate iOS/Android privacy permissions and store configuration on real devices before enabling production.

Official resources: [RevenueCat Capacitor](https://www.revenuecat.com/docs/getting-started/installation/capacitor), [Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store), [RevenueCat API v2](https://www.revenuecat.com/docs/api-v2/customer/resources), [Google SDK privacy](https://developers.google.com/admob/ios/privacy/data-disclosure), [Google SSV](https://developers.google.com/admob/android/ssv), [AdMob app-ads.txt](https://support.google.com/admob/answer/9363762), and [Capacitor AdMob](https://github.com/capacitor-community/admob).
