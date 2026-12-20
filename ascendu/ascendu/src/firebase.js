// Firebase initialization for Lumora.
// Config is read from Vite env vars (see .env.example). Fill in .env.local with
// your project's values from the Firebase console → Project settings → Your apps.

import { getApp, getApps, initializeApp } from "firebase/app";
import { connectFirestoreEmulator, initializeFirestore } from "firebase/firestore";
import { browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, getAuth, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";
import { Capacitor } from "@capacitor/core";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
import { connectStorageEmulator, getStorage } from "firebase/storage";

import { readLumoraConfig } from "./firebaseConfig.js";
const localPreview = import.meta.env.DEV && import.meta.env.MODE === "full-preview";
const firebaseConfig = localPreview
  ? { projectId: "demo-lumora-preview", apiKey: "demo-lumora-preview", storageBucket: "demo-lumora-preview.appspot.com" }
  : readLumoraConfig(import.meta.env);

// Vite can re-evaluate this module during HMR. Reuse the existing Firebase app
// instead of throwing app/duplicate-app and leaving the login UI on stale code.
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
// Preserve StudyGrove's mobile-network reliability optimisation while using
// Lumora's independent Firestore project.
export const db = initializeFirestore(app, {
  experimentalAutoDetectLongPolling: true,
});
export const isIOSWebView = Capacitor.getPlatform() === "ios";
// The default browser resolver opens an auth iframe during iOS startup.
// Keep Firebase session persistence and load the resolver only for a popup action.
export const auth = isIOSWebView
  ? initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] })
  : getAuth(app);
export const functions = getFunctions(app);
export const storage = getStorage(app);

if (localPreview) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  connectStorageEmulator(storage, "127.0.0.1", 9199);
}
