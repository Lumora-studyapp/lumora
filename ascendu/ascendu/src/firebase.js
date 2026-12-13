// Firebase initialization for Lumora.
// Config is read from Vite env vars (see .env.example). Fill in .env.local with
// your project's values from the Firebase console → Project settings → Your apps.

import { getApp, getApps, initializeApp } from "firebase/app";
import { initializeFirestore } from "firebase/firestore";
import { browserLocalPersistence, browserSessionPersistence, getAuth, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";
import { Capacitor } from "@capacitor/core";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";

import { readLumoraConfig } from "./firebaseConfig.js";
const firebaseConfig = readLumoraConfig(import.meta.env);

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
