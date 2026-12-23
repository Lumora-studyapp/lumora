# Build and publish Lumora from Codemagic Personal

## 1. Connect the repository

1. In Codemagic, select **Personal Account** in the account selector. Open **Billing** and confirm that the Personal account still has free macOS M2 minutes and that paid billing is off. Codemagic documents 250 free Personal M2 minutes per month, resetting on the first of each month. [Codemagic pricing](https://docs.codemagic.io/billing/pricing/)
2. Open **Applications → Add application**, select your Personal account and choose **GitHub**. Authorize the **Codemagic CI/CD** GitHub App for `Lumora-studyapp/lumora`. A GitHub organization owner or authorized app manager must approve installation if GitHub shows **Authorize & Request**. [Codemagic GitHub App](https://github.com/apps/codemagic-ci-cd) · [Adding apps](https://docs.codemagic.io/getting-started/adding-apps/)
3. Select **Other** as the project type and the repository root for `codemagic.yaml`. If the repo already appears under Personal, use that entry. Keep the Team application and build history in place. Codemagic treats Personal and Team as separate accounts. [Codemagic Teams](https://docs.codemagic.io/getting-started/teams/)

## 2. Connect the existing Apple account

1. In **App Store Connect → Apps → Lumora → App Information**, confirm the bundle ID is `com.lumorastudy.app` and copy the numeric **Apple ID**. Keep using the Apple Developer team that owns this listing and the two existing App IDs.
2. In **Users and Access → Integrations → App Store Connect API → Team Keys**, use an active **App Manager** team key from that Apple team. You need its **Issuer ID**, **Key ID**, and the original `AuthKey_<KeyID>.p8`. If the original file is unavailable, have an Account Holder or Admin create an additional App Manager key and download it when generated. If API access is pending, the Account Holder must request it first. [Apple API keys](https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api) · [Codemagic publishing](https://docs.codemagic.io/yaml-publishing/app-store-connect/)
3. Under **Personal Account → Settings → Integrations → Developer Portal**, click **Connect** or **Manage keys → Add key**. Set the key name to **Lumora App Store Connect**, enter the Issuer ID and Key ID, upload the `.p8`, and save. The YAML uses this integration for the App Store Connect CLI lookup and IPA upload. Enter the credentials in the integration UI so the workflow can use the supplied `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_KEY_IDENTIFIER`, and `APP_STORE_CONNECT_PRIVATE_KEY`. [Codemagic iOS workflow example](https://docs.codemagic.io/yaml-quick-start/building-a-native-ios-app/)

## 3. Install the signing assets in Personal

1. Go to **Personal Account → Settings → Code signing identities → iOS certificates**. Upload the existing valid **Apple Distribution** certificate as a password-protected `.p12` that includes its private key. Enter the export password, give it a reference name such as `Lumora Apple Distribution`, and click **Add certificate**. On the Mac that holds the matching private key, open **Keychain Access → My Certificates**, select the identity and export it as Personal Information Exchange (`.p12`). A certificate download from Apple contains only the public certificate.
2. In **Code signing identities → iOS provisioning profiles**, upload both App Store Connect distribution `.mobileprovision` files. Use the names below as the reference names and click **Add profile** for each. Download the existing profiles from **Apple Developer → Certificates, Identifiers & Profiles → Profiles** if you need the files. Both must be valid, use the same Apple team and show a matching **Certificate** in Codemagic.

   | Apple profile name expected by the workflow | Explicit bundle ID | Capability to verify |
   | --- | --- | --- |
   | `Lumora_iOS_Production_2026` | `com.lumorastudy.app` | Sign in with Apple, including the `Default` entitlement |
   | `LumoraLIVE` | `com.lumorastudy.app.LiveActivity` | Existing Live Activity WidgetKit extension App ID |

3. If the certificate private key is unavailable, have an Apple **Account Holder or Admin** create an additional Apple Distribution certificate on the same team if there is an available certificate slot. On a Mac, generate a CSR via **Keychain Access → Certificate Assistant → Request a Certificate From a Certificate Authority**, select **Saved to disk**, then upload it under **Apple Developer → Certificates → + → Apple Distribution**. Download and install the certificate on that Mac and export the identity as a `.p12`. Under **Profiles → + → App Store Connect**, select each existing explicit App ID and the new distribution certificate, then generate and download both profiles. Use the table names where available. The archive script also accepts a uniquely installed profile for each bundle ID when the Apple profile names differ. If the team has no available certificate slot, recover an existing valid `.p12` with its password. [Apple distribution profiles](https://developer.apple.com/help/account/provisioning-profiles/create-an-app-store-provisioning-profile/) · [Codemagic signing](https://docs.codemagic.io/yaml-code-signing/signing-ios/)

The workflow installs matching profiles by bundle ID, including the extension, and checks the signed IPA. Keep the Apple team, App IDs, Sign in with Apple setup, In-App Purchase capability, and Live Activities configuration. Upload the signing files and private key only through their respective Codemagic settings.

## 4. Recreate the application environment variables

Open the Personal Lumora app’s **Environment variables** tab. Add the following variables using the exact group names. Use the same values as the working Team app or the existing service configuration.

| Group | Variable | Value |
| --- | --- | --- |
| `ios_release` | `APP_STORE_APPLE_ID` | Numeric **Apple ID** of the existing Lumora listing from step 2. |
| `firebase` | `VITE_FIREBASE_API_KEY` | Firebase web client `apiKey` |
| `firebase` | `VITE_FIREBASE_AUTH_DOMAIN` | Firebase web client `authDomain` |
| `firebase` | `VITE_FIREBASE_PROJECT_ID` | `lumora-c8437` |
| `firebase` | `VITE_FIREBASE_STORAGE_BUCKET` | Firebase web client `storageBucket` |
| `firebase` | `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase web client `messagingSenderId` |
| `firebase` | `VITE_FIREBASE_APP_ID` | Firebase web client `appId` |
| `firebase` | `LUMORA_IOS_GOOGLE_PLIST_BASE64` | Optional. Copy an existing override for this app if you use one. Otherwise the signed build uses the tracked Google OAuth IDs. |

Find the Firebase values under **Firebase Console → Project settings → General → Your apps → existing web app → SDK setup and configuration**. For a Google plist override, download `GoogleService-Info.plist` from the existing iOS app for `com.lumorastudy.app`. On macOS run `base64 -i GoogleService-Info.plist | pbcopy`, then paste it into Codemagic with **Secret** selected. Recreate any optional overrides you rely on in the Team `firebase` group, such as `VITE_LUMORA_PUBLIC_URL` or `VITE_LUMORA_AUTH_FUNCTIONS`. [Codemagic variable groups](https://docs.codemagic.io/yaml-basic-configuration/configuring-environment-variables/)

The signed workflow supplies both profile selectors, the Apple sign-in, launch functions, session saving and feedback flags, the public RevenueCat iOS SDK key, and the AdMob app and ad unit IDs in YAML. It uses `sandbox` by default, with Apple sandbox purchases and Google demo ads. For an intended production build, restore your established `VITE_LUMORA_MONETIZATION_MODE` and any production payment and advertising overrides in `ios_release`. Follow the existing [monetization release checks](MONETIZATION.md). Keep Firebase provider credentials, RevenueCat REST secrets, and AdMob server verification settings in their existing services.

## 5. Run and verify the upload

1. Commit and push the updated YAML and scripts to the GitHub branch you plan to build. In Personal, open the app, choose **Start new build**, select that branch and **Lumora signed iPhone beta** (`lumora-testflight`), and confirm the machine is **Mac mini M2**. Start with one signed build to use the free quota for the upload you need.
2. In the log, check the **Verify App Store Connect listing and set the build number** step. It verifies the Apple ID maps to `com.lumorastudy.app` and chooses a number above the highest iOS build returned across TestFlight and App Store versions. It passes the same number to both Xcode targets. Wait for each upload to appear in App Store Connect before starting another signed build, including uploads from the Team account or Xcode.
3. Confirm the signing step verifies the app and Live Activity profiles, and the publishing step uploads the IPA. In **App Store Connect → Apps → Lumora → TestFlight**, confirm the matching version and build number after Apple processing. If processing asks for export compliance details, complete them for that build.
4. For beta distribution, assign the processed build to the existing TestFlight group. For App Store release, choose the processed build on the intended version of the existing listing and submit it for review in App Store Connect. The workflow uploads the IPA and leaves review submission to you. The current Xcode marketing version is `1.0`. If Apple has closed that version for uploads, update `MARKETING_VERSION` for both the app and Live Activity targets to the next version you intend to ship.
