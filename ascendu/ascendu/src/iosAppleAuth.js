import { CapacitorHttp, registerPlugin } from "@capacitor/core";
import { OAuthProvider } from "firebase/auth";

const NativeAppleAuth = registerPlugin("LumoraAppleAuth");
export const iosAppleSignInEnabled = import.meta.env.VITE_LUMORA_IOS_APPLE_SIGN_IN === "true";

export async function getIOSAppleSignIn() {
  if (!iosAppleSignInEnabled) throw new Error("Apple sign-in is not available in this iOS build.");
  const { idToken, rawNonce, authorizationCode } = await NativeAppleAuth.signIn();
  return { credential: new OAuthProvider("apple.com").credential({ idToken, rawNonce }), authorizationCode };
}

export async function revokeIOSAppleAuthorization(auth, user, authorizationCode) {
  if (!authorizationCode || auth.currentUser?.uid !== user.uid) {
    throw new Error("Verify the same Apple account again to revoke its sign-in access.");
  }
  const idToken = await user.getIdToken();
  const response = await CapacitorHttp.post({
    url: "https://identitytoolkit.googleapis.com/v2/accounts:revokeToken",
    params: { key: auth.app.options.apiKey },
    headers: { "Content-Type": "application/json" },
    // Native Firebase uses token type 3 for an Apple authorization code.
    data: { providerId: "apple.com", tokenType: "3", token: authorizationCode, idToken },
    connectTimeout: 10000, readTimeout: 20000, disableRedirects: true,
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error("Lumora could not revoke Apple sign-in access. Please try again or contact support.");
  }
}
