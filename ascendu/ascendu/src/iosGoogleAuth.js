import { registerPlugin } from "@capacitor/core";
import { GoogleAuthProvider } from "firebase/auth";

const NativeGoogleAuth = registerPlugin("LumoraGoogleAuth");

export async function getIOSGoogleCredential() {
  const { idToken, accessToken } = await NativeGoogleAuth.signIn();
  return GoogleAuthProvider.credential(idToken, accessToken);
}
