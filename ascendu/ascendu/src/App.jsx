import SlideOut from "./SlideOut.jsx";
import { SignOutConfirmation } from "./AccountConfirmation.jsx";
import DialogCloseButton from "./DialogCloseButton.jsx";
import { verifiedProfile, reviewDestination, uploadStudyRows } from "./studySync.js";
import { pendingStudy, putStudy, removeStudy, studyProfileKey } from "./iosStudyStore.js";
import "./studySetup.css";
import { DeleteAccountLink } from "./AccountDeletion.jsx";
import { accountRequest } from "./accountApi.js";
import { useMonetization } from "./useMonetization.js";
import PremiumPanel, {CoinRewardsPanel} from "./PremiumPanel.jsx";
import { getIOSGoogleCredential } from "./iosGoogleAuth.js";
import { getIOSAppleSignIn, iosAppleSignInEnabled } from "./iosAppleAuth.js";
import { OnboardingAgeStep, LAUNCH_SERVICES_ENABLED, CommunityAccess, GROUP_LABELS, ModerationQueue, UserSafety, launchCall, privacyPath } from "./LaunchSafety.jsx";
import {createPresenceSubscriptions} from "./presenceSubscriptions.js";
// STUDYGROVE PREMIUM SKINS BUILD: Moon Tree, Dragon Tree, King's Oak, Diamond Tree, Lion Tree
import { useState, useEffect, useLayoutEffect, useRef, useCallback, useId, useMemo, memo, Fragment } from "react";
import { createPortal } from "react-dom";
import ImageAsset from "./ImageAsset.jsx";
import AvatarArt from "./AvatarArt";
import {STUDIO,snapshotOf,stages as avatarStages} from "./avatarModel";
import ProfileAvatar from "./ProfileAvatar.jsx";
import StudyProfile from "./StudyProfile.jsx";
import SoundSettings from "./SoundSettings.jsx";
import NotificationSettings from "./NotificationSettings.jsx";
import {NativeApp,nativeNotificationsAvailable} from "./nativeNotifications.js";
import {useStudyNotifications} from "./useStudyNotifications.js";
import {emailCredentialError} from "./emailCredentialError.js";
import {applyStudyTimerCommands,makeStudyTimerState,onStudyTimerAction,onStudyTimerOpen,
  readStudyTimerCommands,scopeStudyTimer,syncStudyTimer} from "./studyTimerActivity.js";
import FeedbackPanel,{AdminFeedbackSection} from "./FeedbackPanel.jsx";
import {CharacterEditor,CharacterFullBody,DEFAULT_CHARACTER,normalizeCharacter} from "./CharacterAvatar.jsx";
import {TREE_SKINS,getCharacterCardImage,getCharacterProgressionImage} from "./characterCatalog.js";
import {CHARACTER_STAGE_RANGES,CHARACTER_STAGE_ENDS,characterStageIndex} from "./characterStages.js";
import {soundEffects,normalizeSoundPreferences} from "./soundEffects.js";
import {useOnboardingMotion} from "./useOnboardingMotion.js";
import FocusStageBadge, {useFocusStageAdvancement} from "./FocusStageBadge.jsx";
import SubjectColourPicker from "./SubjectColourPicker.jsx";
import {sessionPresenceSnapshot} from "./presenceSession.js";
import StudyPresenceStrip from "./StudyPresenceStrip.jsx";
import StatsPage from "./StatsDashboard.jsx";
import {cleanSessions,currentStudyStreak,studyDayTotals,personalBests,summarize} from "./statsModel.js";
import {sessionContributionRows,historyContributionRows,addSessionContributionDelta,sessionWithAdjustedDuration} from "./studyLeaderboard.js";
import {canSaveSession, MAX_SESSION_SECONDS, STANDARD_MAX_SESSION_SECONDS} from "./sessionDuration.js";
import {TASK_RECURRENCE_OPTIONS,cleanTaskRecurrence,normalizeTaskRecurrence,resolveTaskOccurrence,applyTaskOccurrencePatch,taskEditPatch} from "./taskRecurrence.js";
import PRIVACY_POLICY_HTML from "./privacyPolicy.html?raw";
import { auth, db, functions, isIOSWebView } from "./firebase.js";
import {
  POMODORO_PRESETS, advancePomodoroClock, createPomodoroState,
  pomodoroPhaseSeconds, sanitizePomodoroConfig, sanitizePomodoroState,
  startNextPomodoroFocus, validPomodoroFocusSeconds,
} from "./pomodoro.js";
import {
  formatStudyDate, getStudyDateKey, getPreviousStudyWeekKey, getPreviousStudyWeekStart,
  getStudyDayOfWeek, getStudyWeekKey,
  shiftStudyDay, shiftStudyWeek, startOfStudyDay, startOfStudyWeek,
} from "./studyWeek.js";
import { getWeeklyRewardMode } from "./rewardRotation.js";
import {activeBelongsToUser,getRecoverableSeconds,isLiveElsewhere} from "./sessionRecovery.js";
import {activeStudyKey,createActiveStudyStorage,LEGACY_ACTIVE_STUDY_KEY} from "./activeStudyStorage.js";
import {isAuthProviderLinked,providerLinkCollisionMessage} from "./authLink.js";
import {
  isAdminConsoleUsername, normalizeAnimationMode, shouldDisableAnimations,
} from "./accessSettings.js";
import {
  friendNetworkErrorMessage,
  friendNetworkFromConnections, normalizeFriendUsername, normalizePresenceRecord,
} from "./friendships.js";
import {
  GROUP_REWARD_MIN_PARTICIPANTS, groupCanReachRewards, groupRewardEligibility,
} from "./groupRewards.js";
import {
  BACKGROUND_CATALOGUE, BACKGROUND_CSS, BackgroundLayer, BackgroundShop,
  DEFAULT_BACKGROUND_ID, ShopCategoryTabs, backgroundCacheKey,
  canEquipBackground, evaluateBackgroundPurchase, getBackgroundAppearance, normalizeBackgroundId,
  normalizeOwnedBackgrounds, ownedBackgroundsCacheKey,
} from "./backgrounds.jsx";
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, arrayUnion,
  collection, getDocs, increment, runTransaction, onSnapshot,
  query, where, or, orderBy, limit, startAfter, startAt, endAt, documentId, serverTimestamp, FieldPath, deleteField
} from "firebase/firestore";
import {
  createUserWithEmailAndPassword, EmailAuthProvider,
  browserPopupRedirectResolver, getRedirectResult, GoogleAuthProvider, OAuthProvider,
  onAuthStateChanged, reauthenticateWithCredential,
  signInWithCredential, signInWithEmailAndPassword, signInWithCustomToken, signInWithPopup, linkWithCredential, linkWithPopup,
  signOut as firebaseSignOut, updatePassword, sendPasswordResetEmail,
} from "firebase/auth";
import { httpsCallable } from "firebase/functions";

const PRIVACY_POLICY_WITHOUT_BRANDING = PRIVACY_POLICY_HTML
  .replace(/<span style="display: block;margin: 0 auto 3\.125rem;[\s\S]*?<\/span>\s*(?=<div data-custom-class="body">)/i,"")
  .replace(/<div style="display: none;"><a class="privacy123"[\s\S]*?<\/a><\/div>/gi,"")
  .replace(/https:\/\/app\.termly\.io\/dsar\/[a-z0-9-]+/gi,"mailto:lumora.studyapp@gmail.com?subject=Data%20subject%20access%20request")
  .replace(/<br><div><span data-custom-class='body_text'>This Privacy Policy was created using Termly's[\s\S]*?<\/div>\s*$/i,"")
  .replace("</head>","<style>:root,html,body{background:transparent!important}</style></head>");

// ── Constants ─────────────────────────────────────────────────────────────────
const LS_USER     = "studygrove_username";
const LS_PASSWORD = "studygrove_password";
const LS_SUBJECT  = "studygrove_subject";
const LS_SUBJECTS = "studygrove_subjects";
const LS_MODE     = "studygrove_mode";
const LS_COINS    = "studygrove_coins";
const ADMIN_USERS = (import.meta.env.VITE_LUMORA_ADMIN_USERNAMES || "")
  .split(",").map(canon => canon.trim().normalize("NFC").toLowerCase()).filter(Boolean);
const TEST_COIN_USERS = Object.freeze(["phamalam","v2trapps"]);
const capitalizeSubjectLabel=value=>{
  const label=String(value||"").trim();
  return label?label.charAt(0).toLocaleUpperCase()+label.slice(1):label;
};
const FEEDBACK_ENABLED = import.meta.env.VITE_FEEDBACK_ENABLED === "true";
const APPLE_SIGN_IN_ENABLED = isIOSWebView ? iosAppleSignInEnabled : import.meta.env.VITE_LUMORA_APPLE_SIGN_IN === "true";
const AUTH_FUNCTIONS_ENABLED = import.meta.env.VITE_LUMORA_AUTH_FUNCTIONS === "true";
const ANNOUNCEMENT_ADMIN = ADMIN_USERS[0] || "";
const ANNOUNCEMENT_REACTIONS = ["🌱","👏","❤️","🎉"];
const LS_EXAMS    = "studygrove_exams";
const LS_SKIN     = "studygrove_skin";
const LS_ANIMATION_MODE = "lumora_animation_mode";
const LS_TARGETS  = "studygrove_targets";
const LS_DECOR    = "studygrove_decorations"; // owned garden decorations (account-level)
const LS_BADGES   = "studygrove_badges";      // unlocked achievement ids
const LS_GARDEN_LAYOUT = "studygrove_garden_layout"; // exact tree/decor tile positions
const LS_TIMER_STYLE = "studygrove_timer_style";
const LS_POMODORO = "studygrove_pomodoro";
const LS_SELECTED_TASK = "studygrove_selected_task";
const LS_RECAP    = "studygrove_recap_shown";
const LS_ONBOARDING_COMPLETE = "lumora_onboarding_complete";
const LS_ONBOARDING_ANSWERS = "lumora_onboarding_answers";
  // last week-key the recap auto-showed

const ONBOARDING_WELCOME_IMAGE = "/mascot/lumora-gorilla-3d-waving-transparent.webp";
const ONBOARDING_EDUCATION_IMAGE = "/mascot/lumora-gorilla-3d-uni-no-background.webp";
const ONBOARDING_REFERRAL_IMAGE = "/mascot/lumora-gorilla-3d-point-no-background.webp";
const ONBOARDING_PROGRESS_IMAGE = "/mascot/lumora-gorilla-3d-progress-no-background.webp";
const ONBOARDING_GOALS_IMAGE = "/mascot/lumora-gorilla-3d-head-scratch-no-background.webp";
const ONBOARDING_FINISH_IMAGE = "/mascot/lumora-gorilla-3d-finish-line-front.webp";
const ONBOARDING_ACCOUNT_IMAGE = "/mascot/lumora-auth-superhero-plum-v2.webp";
const LUMORA_LOGO_IMAGE = "/Logo/Lumora%20default%20logo.png";
const EDUCATION_OPTIONS = [
  "High school student",
  "University student",
  "Completing further studies",
  "Other",
];
const STUDY_HOUR_OPTIONS = [
  "5–10 hours",
  "10–15 hours",
  "15–25 hours",
  "25–40 hours",
  "40+ hours",
];
const STUDY_GOAL_OPTIONS = [
  "Increase study duration",
  "Increase motivation",
  "Decrease procrastination",
  "Improve focus and concentration",
  "Build a consistent study routine",
];
const REFERRAL_OPTIONS = [
  "Instagram",
  "TikTok",
  "Advertisements",
  "Word of mouth",
  "App/Play Store",
  "Other",
];

export const APP_CSS = `
.lumora-onboarding-stage { overflow-x:clip; background:#fff; }
.lumora-onboarding-slide { min-height:100dvh; }
.lumora-onboarding-slide :is(h1,h2,h3)[tabindex="-1"]:focus { outline:none; }
@media (prefers-reduced-motion: no-preference) {
  .lumora-onboarding-slide[data-motion="on"] button {
    transition:background-color 110ms ease-out,border-color 110ms ease-out,box-shadow 110ms ease-out,transform 95ms ease-out;
  }
  .lumora-onboarding-slide[data-motion="on"] button:enabled:active { transform:scale(.98); }
  .lumora-onboarding-slide[data-motion="on"] button:is([role="radio"],[role="checkbox"]) > span:last-child {
    transform:scale(.92);
    transition:transform 125ms ease-out,background-color 125ms ease-out,border-color 125ms ease-out;
  }
  .lumora-onboarding-slide[data-motion="on"] button[aria-checked="true"] > span:last-child { transform:scale(1); }
  .lumora-onboarding-slide[data-motion="on"] .lumora-onboarding-arrow { transition:transform 130ms ease-out; }
  .lumora-onboarding-slide[data-motion="on"] button:enabled:is(:hover,:focus-visible) .lumora-onboarding-arrow { transform:translateX(2px); }
  .lumora-onboarding-slide[data-motion="on"] button:enabled:is(:hover,:focus-visible) .lumora-onboarding-arrow.is-back { transform:translateX(-2px); }
  .lumora-onboarding-slide[data-motion="on"] .lumora-onboarding-illustration {
    animation:lumora-illustration-enter 240ms cubic-bezier(.2,.75,.25,1) both;
  }
  @keyframes lumora-illustration-enter {
    from { transform:translateY(6px); opacity:.82; }
    to { transform:translateY(0); opacity:1; }
  }
}
.lumora-auth-stage {
  position:relative;
  isolation:isolate;
  display:flex;
  align-items:flex-start;
  justify-content:center;
  width:100%;
  height:100dvh;
  box-sizing:border-box;
  overflow:hidden;
  padding:max(17px,calc(env(safe-area-inset-top) + 12px)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));
  background:linear-gradient(180deg,#faf7fc,#f4edf7 55%,#ebdff2);
  color:#342038;
}
.lumora-auth-art {
  position:absolute;
  z-index:0;
  left:50%;
  top:auto;
  bottom:0;
  width:min(100vw,51dvh,680px);
  max-width:none;
  height:auto;
  transform:translateX(-50%);
  pointer-events:none;
  user-select:none;
  filter:drop-shadow(0 12px 18px rgba(64,38,77,.12));
}
.lumora-auth-back {
  position:absolute;
  z-index:3;
  top:8px;
  left:8px;
  display:grid;
  place-items:center;
  width:44px;
  height:44px;
  padding:0;
  border:1px solid #dfcbe9;
  border-radius:14px;
  background:rgba(255,255,255,.87);
  color:#5b1b6b;
  font-size:23px;
  line-height:1;
  cursor:pointer;
}
.lumora-auth-panel {
  position:relative;
  z-index:2;
  width:min(100%,380px);
  flex-shrink:0;
  overflow-y:auto;
  overscroll-behavior:contain;
  max-height:calc(100dvh - max(29px,env(safe-area-inset-top) + env(safe-area-inset-bottom)));
  box-sizing:border-box;
  margin-top:clamp(5px,2.2dvh,25px);
  padding:clamp(15px,2.3dvh,23px) clamp(16px,3.5vw,25px);
  border:1px solid rgba(105,73,123,.15);
  border-radius:27px;
  background:rgba(255,253,255,.96);
  box-shadow:0 20px 60px rgba(65,36,82,.10),0 3px 12px rgba(65,36,82,.04);
  text-align:center;
  backdrop-filter:blur(12px);
  -webkit-backdrop-filter:blur(12px);
}
@media (min-width:900px) and (min-height:560px) {
  .lumora-auth-stage { align-items:center; }
  .lumora-auth-panel { margin-top:0; }
  .lumora-auth-art { left:50%; bottom:0; width:min(100%,51dvh,680px); }
}
.lumora-auth-panel:has(.lumora-auth-back) .lumora-auth-brand { min-height:35px; padding-inline:44px; }
.lumora-auth-brand {
  display:flex;
  align-items:center;
  justify-content:center;
  gap:8px;
  color:#48145e;
  font-size:18px;
  font-weight:850;
  letter-spacing:-.035em;
}
.lumora-auth-brand img { width:32px;height:32px;object-fit:contain; }
.lumora-auth-eyebrow {
  margin:10px 0 2px;
  color:#9253af;
  font-size:10px;
  font-weight:850;
  letter-spacing:.16em;
  text-transform:uppercase;
}
.lumora-auth-title {
  margin:0;
  color:#3b0a4a;
  font-size:clamp(23px,4.5vw,28px);
  font-weight:850;
  letter-spacing:-.04em;
  line-height:1.1;
}
.lumora-auth-subtitle {
  margin:6px 0 13px;
  color:#75677a;
  font-size:12px;
  line-height:1.35;
}
.lumora-auth-link-notice {
  margin:6px 0 10px;
  color:#63546b;
  font-size:11px;
  line-height:1.35;
}
.lumora-auth-fields { display:grid;gap:8px; }
.lumora-auth-input {
  width:100%;
  height:45px;
  box-sizing:border-box;
  padding:0 13px;
  border:1.5px solid #e4d4eb;
  border-radius:13px;
  outline:none;
  background:rgba(255,255,255,.9);
  color:#342738;
  font:inherit;
  font-size:14px;
}
.lumora-auth-input:focus-visible { border-color:#8d50ad;box-shadow:0 0 0 3px rgba(157,93,190,.16); }
.lumora-auth-input:disabled { color:#877c8a;background:#f4edf7; }
.lumora-auth-action {
  display:flex;
  align-items:center;
  justify-content:center;
  gap:8px;
  width:100%;
  min-height:46px;
  margin-top:9px;
  padding:8px 12px;
  border:0;
  border-radius:14px;
  background:linear-gradient(135deg,#5b1b6b,#7c3e8e);
  color:#fff;
  font:inherit;
  font-size:15px;
  font-weight:800;
  cursor:pointer;
  box-shadow:0 7px 17px rgba(91,27,107,.16);
}
.lumora-auth-action:disabled { opacity:.58;cursor:default;box-shadow:none; }
.lumora-auth-divider {
  display:flex;
  align-items:center;
  gap:9px;
  margin:12px 0 9px;
  color:#9b8e9e;
  font-size:11px;
  white-space:nowrap;
}
.lumora-auth-divider::before,.lumora-auth-divider::after {content:"";height:1px;flex:1;background:#e7dceb;}
.lumora-auth-provider {
  display:grid;
  grid-template-columns: 1.15em minmax(0, 1fr) 1.15em;
  align-items:center;
  gap:8px;
  text-align:center;
  width:100%;
  min-height:43px;
  padding:7px 12px;
  border:1px solid #e3d5e7;
  border-radius:13px;
  background:rgba(255,255,255,.91);
  color:#342738;
  font:inherit;
  font-size:14px;
  font-weight:750;
  cursor:pointer;
}
.lumora-auth-provider > :last-child { grid-column:2; }
.lumora-auth-provider + .lumora-auth-provider { margin-top:7px; }
.lumora-auth-provider.is-apple { background:#242629;border-color:#242629;color:#fff; }
.lumora-auth-provider:disabled { opacity:.58;cursor:default; }
.lumora-auth-footer-link {
  display:block;
  width:100%;
  min-height:27px;
  margin-top:9px;
  padding:4px 0;
  border:0;
  background:transparent;
  color:#88818d;
  font:inherit;
  font-size:11px;
  font-weight:600;
  cursor:pointer;
}
.lumora-auth-footer-link.is-auth-primary-link {
  min-height:34px;
  margin-top:11px;
  border-radius:11px;
  background:rgba(91,27,107,.08);
  color:#5b1b6b;
  font-size:12px;
  font-weight:800;
}
.lumora-auth-footer-link:disabled { opacity:.55;cursor:default; }
.lumora-auth-message { margin:8px 0 0;color:#735384;font-size:11px;line-height:1.35; }
.lumora-auth-message.is-error { color:#a53f5a; }
@media (max-height:760px) {
  .lumora-auth-panel { margin-top:2px;padding:9px 15px;border-radius:23px; }
  .lumora-auth-brand img { width:24px;height:24px; }
  .lumora-auth-brand { font-size:15px; }
  .lumora-auth-eyebrow,.lumora-auth-subtitle { display:none; }
  .lumora-auth-title { font-size:21px;margin:3px 0 7px; }
  .lumora-auth-fields { gap:5px; }
  .lumora-auth-input { height:38px; }
  .lumora-auth-action { min-height:39px;margin-top:5px;font-size:14px; }
  .lumora-auth-divider { margin:6px 0 5px; }
  .lumora-auth-provider { min-height:36px;font-size:13px; }
  .lumora-auth-provider + .lumora-auth-provider { margin-top:5px; }
  .lumora-auth-footer-link { min-height:23px;margin-top:3px;font-size:10px; }
}
@media (max-height:560px) {
  .lumora-auth-panel { padding:9px 13px; }
  .lumora-auth-eyebrow,.lumora-auth-subtitle { display:none; }
  .lumora-auth-title { font-size:21px;margin:3px 0 8px; }
  .lumora-auth-fields { gap:5px; }
  .lumora-auth-input { height:38px; }
  .lumora-auth-action { min-height:39px;margin-top:5px; }
  .lumora-auth-provider { min-height:38px; }
  .lumora-auth-divider { margin:5px 0; }
}
@media (max-width:699px) {
  .lumora-auth-stage {
    display:flex;
    flex-direction:column;
    align-items:center;
    justify-content:flex-start;
    gap:10px;
    overflow-y:auto;
  }
  .lumora-auth-panel { margin-top:0; max-height:none; overflow:visible; }
  .lumora-auth-art {
    position:relative;
    left:auto;
    order:1;
    transform:none;
    flex:0 1 auto;
    width:min(100%,290px);
    min-height:140px;
    max-height:290px;
    object-fit:contain;
  }
}
@keyframes sgpulse {
  0%   { box-shadow: 0 0 0 0 rgba(52,199,89,0.5); }
  70%  { box-shadow: 0 0 0 7px rgba(52,199,89,0); }
  100% { box-shadow: 0 0 0 0 rgba(52,199,89,0); }
}
.sg-shell {
  --sg-scrollbar-thumb:var(--sg-theme-accent,#2D6A4F);
  scrollbar-width:thin;
  scrollbar-color:var(--sg-scrollbar-thumb) transparent;
}
.sg-assessment-grid-icon { color:var(--sg-scrollbar-thumb)!important; }
.sg-shell * {
  scrollbar-width:thin;
  scrollbar-color:var(--sg-scrollbar-thumb) transparent;
}
/* Chromium must use the WebKit scrollbar below. Keeping the Firefox colour
   properties active here makes Windows render its native arrow buttons over
   our custom track, which is why sheets and editors differed from the shop. */
@supports selector(::-webkit-scrollbar) {
  .sg-shell,
  .sg-shell * {
    scrollbar-width:auto;
    scrollbar-color:auto;
  }
}
.sg-shell ::-webkit-scrollbar { height:7px; width:7px; background:transparent; }
.sg-shell ::-webkit-scrollbar-track,
.sg-shell ::-webkit-scrollbar-corner { background:transparent; }
.sg-shell ::-webkit-scrollbar-thumb {
  min-height:34px;
  border:0;
  border-radius:999px;
  background:var(--sg-scrollbar-thumb,var(--sg-theme-accent,#2D6A4F));
  background-clip:border-box;
}
.sg-shell ::-webkit-scrollbar:horizontal { height:8px; }
.sg-shell ::-webkit-scrollbar-track:horizontal {
  margin-inline:8px;
  border-radius:999px;
  background:color-mix(in srgb,var(--sg-theme-panel-solid,#fff) 46%,transparent);
}
.sg-shell ::-webkit-scrollbar-thumb:horizontal {
  border-radius:999px;
  background:linear-gradient(90deg,var(--sg-theme-accent,#2D6A4F),var(--sg-theme-accent-2,#56B68B));
  background-clip:padding-box;
}
.sg-shell .sg-subject-scroll::-webkit-scrollbar-track { margin-inline:17px; }
.sg-shell ::-webkit-scrollbar-button,
.sg-shell ::-webkit-scrollbar-button:single-button,
.sg-shell ::-webkit-scrollbar-button:vertical:decrement,
.sg-shell ::-webkit-scrollbar-button:vertical:increment,
.sg-shell ::-webkit-scrollbar-button:horizontal:decrement,
.sg-shell ::-webkit-scrollbar-button:horizontal:increment {
  display:none!important;
  width:0!important;
  height:0!important;
  background:transparent!important;
}
.sg-shell .sg-sheet-anim {
  box-sizing:border-box;
  overflow-x:hidden;
}
.sg-shell .sg-sheet-anim::-webkit-scrollbar-track { margin-block:26px 16px; }
.sg-shell .sg-assessment-editor,
.sg-shell .sg-pop-anim[role="dialog"] {
  box-sizing:border-box;
}
.sg-shell .sg-assessment-editor::-webkit-scrollbar-track,
.sg-shell .sg-pop-anim[role="dialog"]::-webkit-scrollbar-track { margin-block:18px; }
.sg-shell {
  overflow-x: hidden;
  isolation: isolate;
  position: relative;
  z-index: 1;
  background-color: transparent !important;
  backdrop-filter: blur(2px) saturate(.94);
  -webkit-backdrop-filter: blur(2px) saturate(.94);
  border-color: var(--sg-shell-border,rgba(255,255,255,.34)) !important;
  box-shadow:
    inset 1px 0 0 var(--sg-theme-accent-soft,rgba(110,155,114,.14)),
    inset -1px 0 0 var(--sg-theme-accent-soft,rgba(110,155,114,.14)),
    0 0 34px rgba(24,45,31,.1) !important;
}
.sg-shell::before {
  content:"";
  position:absolute;
  inset:0;
  z-index:-1;
  pointer-events:none;
  background:
    linear-gradient(90deg,rgba(255,255,255,.12),transparent 16%,transparent 84%,rgba(255,255,255,.12)),
    linear-gradient(180deg,rgba(255,255,255,.08),transparent 18%,transparent 82%,rgba(255,255,255,.06));
}
[data-theme="dark"] .sg-shell {
  backdrop-filter:blur(2px) saturate(.82);
  -webkit-backdrop-filter:blur(2px) saturate(.82);
  box-shadow:inset 1px 0 0 rgba(255,255,255,.08),inset -1px 0 0 rgba(255,255,255,.08),0 0 38px rgba(0,0,0,.32) !important;
}
[data-theme="dark"] .sg-shell::before {
  background:
    linear-gradient(90deg,rgba(255,255,255,.07),transparent 16%,transparent 84%,rgba(255,255,255,.07)),
    linear-gradient(180deg,rgba(255,255,255,.05),transparent 18%,transparent 82%,rgba(255,255,255,.04));
}
.sg-shell *, .sg-shell *::before, .sg-shell *::after { box-sizing: border-box; }
.sg-session-screen {
  background:
    linear-gradient(160deg, var(--sg-focus-accent, rgba(86,182,139,.11)) 0%,
    color-mix(in srgb,var(--sg-focus-surface,rgba(242,247,241,.91)) 78%,transparent) 100%) !important;
  backdrop-filter: blur(3px);
}

/* The selected learning-space background drives a complete, colourful interface.
   Each scene supplies a distinct two-colour palette while semantic tokens keep
   text, controls and focus states readable in light and dark appearance modes. */
.sg-shell[data-background] {
  --sg-theme-neutral:color-mix(in srgb,var(--sg-theme-accent) 16%,#f1f2ef);
  --sg-theme-sheet:linear-gradient(160deg,color-mix(in srgb,var(--sg-theme-accent) 24%,#f2f0ef),color-mix(in srgb,var(--sg-theme-accent-2) 18%,#f1f0ef));
  --sg-theme-control-track:color-mix(in srgb,var(--sg-theme-accent) 24%,#e9eae7);
  --sg-theme-accent-wash:color-mix(in srgb,var(--sg-theme-accent) 18%,#f2f4f1);
  --sg-theme-accent-2:color-mix(in srgb,var(--sg-theme-accent) 68%,#f4b96a);
  --sg-theme-highlight:color-mix(in srgb,var(--sg-theme-accent) 56%,#fff1b8);
  --sg-theme-accent-strong:color-mix(in srgb,var(--sg-theme-accent) 78%,#14251c);
  --sg-theme-accent-bright:color-mix(in srgb,var(--sg-theme-accent) 78%,white);
  --sg-theme-panel:color-mix(in srgb,rgba(255,255,255,.82) 72%,var(--sg-theme-accent) 28%);
  --sg-theme-panel-solid:color-mix(in srgb,#fff 80%,var(--sg-theme-accent) 20%);
  --sg-theme-panel-soft:color-mix(in srgb,rgba(255,255,255,.68) 67%,var(--sg-theme-accent-2) 33%);
  --sg-theme-border:color-mix(in srgb,var(--sg-theme-accent) 46%,rgba(255,255,255,.66));
  --sg-theme-text:color-mix(in srgb,var(--sg-theme-accent) 26%,#132219);
  --sg-theme-muted:color-mix(in srgb,var(--sg-theme-accent) 34%,#59675e);
  --sg-theme-shadow:color-mix(in srgb,var(--sg-theme-accent) 31%,transparent);
  --sg-theme-primary-gradient:linear-gradient(135deg,var(--sg-theme-accent),var(--sg-theme-accent-2));
  --sg-theme-soft-gradient:linear-gradient(145deg,var(--sg-theme-panel),var(--sg-theme-panel-soft));
  --sg-theme-nav-gradient:linear-gradient(180deg,color-mix(in srgb,var(--sg-theme-highlight) 20%,transparent),color-mix(in srgb,var(--sg-theme-accent-2) 28%,transparent));
  color:var(--sg-theme-text);
}
/* Scene-specific complementary colours make themes feel intentional rather
   than like one green tint was placed over every background. */
.sg-shell[data-background="classic-grove"]{--sg-theme-accent:#6e9b72;--sg-theme-accent-2:#e5a84e;--sg-theme-highlight:#dff29b}
.sg-shell[data-background="midnight-minimal"]{--sg-theme-accent:#527a8f;--sg-theme-accent-2:#5f78c9;--sg-theme-highlight:#9bd8d0}
.sg-shell[data-background="sunset-loft"]{--sg-theme-accent:#d78045;--sg-theme-accent-2:#8b72c7;--sg-theme-highlight:#ffd28a}
.sg-shell[data-background="sakura-lake"]{--sg-theme-accent:#d978a0;--sg-theme-accent-2:#8b78ce;--sg-theme-highlight:#ffd0df}
.sg-shell[data-background="rainfall-sanctuary"]{--sg-theme-accent:#4f8ba7;--sg-theme-accent-2:#65a88e;--sg-theme-highlight:#b9e2ee}
.sg-shell[data-background="ivybound-library"]{--sg-theme-accent:#8a6847;--sg-theme-accent-2:#719451;--sg-theme-highlight:#efc678}
.sg-shell[data-background="lantern-study-hall"]{--sg-theme-accent:#c54f3c;--sg-theme-accent-2:#e79736;--sg-theme-highlight:#ffd16d}
.sg-shell[data-background="violet-moonlands"]{--sg-theme-accent:#8064cf;--sg-theme-accent-2:#d173b6;--sg-theme-highlight:#c7b7ff}
.sg-shell[data-background="celestial-garden"]{--sg-theme-accent:#596dc4;--sg-theme-accent-2:#a363ca;--sg-theme-highlight:#f4c969}
.sg-shell[data-background="ocean-observatory"]{--sg-theme-accent:#288ea6;--sg-theme-accent-2:#45ad83;--sg-theme-highlight:#87e0df}
.sg-shell[data-background="starlight-planetarium"]{--sg-theme-accent:#5e69b8;--sg-theme-accent-2:#9a66c5;--sg-theme-highlight:#f1c768}
[data-theme="dark"] .sg-shell[data-background]{
  --sg-theme-panel:color-mix(in srgb,rgba(20,25,35,.8) 68%,var(--sg-theme-accent) 32%);
  --sg-theme-panel-solid:color-mix(in srgb,#171b22 73%,var(--sg-theme-accent) 27%);
  --sg-theme-panel-soft:color-mix(in srgb,rgba(17,21,29,.72) 68%,var(--sg-theme-accent-2) 32%);
  --sg-theme-border:color-mix(in srgb,var(--sg-theme-accent-bright) 50%,rgba(255,255,255,.2));
  --sg-theme-text:color-mix(in srgb,var(--sg-theme-highlight) 18%,#f7f5ef);
  --sg-theme-muted:color-mix(in srgb,var(--sg-theme-accent-bright) 35%,#c8cec9);
}
.sg-shell[data-background],
.sg-shell[data-background] button,
.sg-shell[data-background] input,
.sg-shell[data-background] select,
.sg-shell[data-background] textarea,
.sg-shell[data-background] .sg-card-anim,
.sg-shell[data-background] .sg-tap-card {
  transition:background-color .28s ease,border-color .28s ease,color .28s ease,box-shadow .28s ease,transform .18s cubic-bezier(.34,1.56,.64,1),filter .18s ease;
}
.sg-main-header .sg-main-menu-button,
.sg-timer-style,
.sg-shell[data-background] .sg-pomodoro-presets button,
.sg-shell[data-background] .sg-pomo-field input,
.sg-shell[data-background] .sg-pomo-field select,
.sg-shell[data-background] .sg-task-check,
.sg-shell[data-background] .sg-task-edit input,
.sg-shell[data-background] .sg-task-edit select,
.sg-shell[data-background] .sg-shop-sheet,
.sg-shell[data-background] .sg-pop-anim,
.sg-shell[data-background] .sg-assessment-editor,
.sg-shell[data-background] .sg-background-shop {
  background:var(--sg-theme-panel-solid)!important;
  border-color:var(--sg-theme-border)!important;
  box-shadow:0 9px 28px var(--sg-theme-shadow)!important;
  color:var(--sg-theme-text)!important;
}
.sg-main-header .sg-main-menu-button{background:transparent!important;border-color:transparent!important;box-shadow:none!important;color:#000!important}
.sg-notification-count{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  min-width:19px;
  height:19px;
  padding:0 4px;
  border:0;
  border-radius:999px;
  background:#E31B32;
  color:#fff;
  font:800 10px/1 'Inter','Segoe UI',sans-serif;
  letter-spacing:-.15px;
  box-shadow:0 2px 6px rgba(85,13,22,.26);
  white-space:nowrap;
}
.sg-main-menu-button .sg-notification-count{position:absolute;top:-3px;right:-5px}
.sg-notification-count.sg-friend-tab-count{
  box-sizing:border-box;
  flex:0 0 auto;
  min-width:16px;
  height:16px;
  padding:0 4px;
  font-size:9px;
  line-height:1;
  letter-spacing:0;
  box-shadow:none;
}
.sg-shell .sg-pop-anim.sg-add-subject-modal{
  background:color-mix(in srgb,#fff 80%,var(--sg-theme-accent,#56B68B) 20%)!important;
}
[data-theme="dark"] .sg-shell .sg-pop-anim.sg-add-subject-modal{
  background:color-mix(in srgb,#171b22 73%,var(--sg-theme-accent,#56B68B) 27%)!important;
}
.sg-main-header,
.sg-main-nav{
  position:relative;
  isolation:isolate;
  background:transparent!important;
}
.sg-main-header{
  min-height:64px;
  padding:14px 18px 12px!important;
  border-bottom:1px solid color-mix(in srgb,var(--sg-theme-accent,#56B68B) 22%,transparent);
  backdrop-filter:blur(9px) saturate(.9);
  -webkit-backdrop-filter:blur(9px) saturate(.9);
}
.sg-main-header::before,
.sg-main-nav::before{
  content:"";
  position:absolute;
  inset:0;
  z-index:-1;
  pointer-events:none;
}
.sg-main-header::before{
  background:linear-gradient(180deg,
    color-mix(in srgb,var(--sg-theme-accent) 17%,transparent) 0%,
    color-mix(in srgb,var(--sg-theme-accent-2) 10%,transparent) 68%,
    transparent 100%);
}
.sg-main-nav::before{
  background:linear-gradient(180deg,
    color-mix(in srgb,var(--sg-theme-accent-2) 10%,transparent) 0%,
    color-mix(in srgb,var(--sg-theme-accent) 7%,transparent) 65%,
    transparent 100%);
}
.sg-main-nav {
  border-bottom:1px solid color-mix(in srgb,var(--sg-theme-accent,#56B68B) 26%,transparent)!important;
  backdrop-filter:blur(7px) saturate(.9)!important;
  -webkit-backdrop-filter:blur(7px) saturate(.9)!important;
}
.sg-shell[data-background] .sg-assessment-summary{
  background:var(--sg-theme-neutral)!important;
}
.sg-shell[data-background] .sg-sheet-anim,
.sg-shell[data-background] .sg-sheet-theme-header,
.sg-shell[data-background] .sg-privacy-policy-frame{
  background:var(--sg-theme-sheet)!important;
}
/* A sticky header needs its own opaque surface while cards scroll under it. */
.sg-shell[data-background] .sg-shop-sheet > .lumora-sheet-header{
  background:var(--sg-theme-panel-solid,#faf7fc)!important;
  color:var(--sg-theme-text,#38274b);
}
[data-theme="dark"] .sg-shell[data-background] .sg-assessment-summary{
  --sg-assessment-fill:var(--sg-theme-panel-solid)!important;
}
.sg-main-nav .sg-main-nav-button {
  color:var(--sg-theme-muted)!important;
}
.sg-main-nav .sg-main-nav-button:hover {
  color:var(--sg-theme-accent-strong)!important;
  background:color-mix(in srgb,var(--sg-theme-highlight) 34%,transparent)!important;
}
.sg-main-nav .sg-main-nav-button.is-active {
  color:var(--sg-theme-accent-strong)!important;
  background:linear-gradient(145deg,color-mix(in srgb,var(--sg-theme-highlight) 58%,white),color-mix(in srgb,var(--sg-theme-accent-2) 30%,white))!important;
  box-shadow:inset 0 0 0 1px var(--sg-theme-border),0 6px 17px var(--sg-theme-shadow)!important;
}
[data-theme="dark"] .sg-main-nav .sg-main-nav-button.is-active{
  color:#fff!important;
  background:linear-gradient(145deg,color-mix(in srgb,var(--sg-theme-accent) 72%,#191d27),color-mix(in srgb,var(--sg-theme-accent-2) 72%,#191d27))!important;
}
.sg-main-header .sg-main-menu-avatar,
.sg-shell[data-background] .sg-background-primary-btn,
.sg-shell[data-background] .sg-background-card-action,
.sg-shell[data-background] .sg-background-done,
.sg-shell[data-background] .sg-task-check[data-checked="true"],
.sg-shell[data-background] .sg-plant-btn {
  background:var(--sg-theme-primary-gradient)!important;
  border-color:color-mix(in srgb,var(--sg-theme-highlight) 62%,white)!important;
  color:#fff!important;
  box-shadow:0 6px 18px var(--sg-theme-shadow),inset 0 1px 0 rgba(255,255,255,.32)!important;
}
.sg-shell[data-background] button:not(:disabled):hover{
  filter:saturate(1.12) brightness(1.035);
}
.sg-timer-style button[aria-pressed="true"],
.sg-shell[data-background] .sg-pomodoro-presets button[aria-pressed="true"],
.sg-shell[data-background] .sg-task-icon[aria-pressed="true"],
.sg-shell[data-background] .sg-background-collection-row>button.is-active,
.sg-shell[data-background] .sg-background-filter-row button.is-active {
  background:linear-gradient(145deg,color-mix(in srgb,var(--sg-theme-highlight) 72%,white),color-mix(in srgb,var(--sg-theme-accent-2) 36%,white))!important;
  border-color:var(--sg-theme-accent)!important;
  color:var(--sg-theme-accent-strong)!important;
  box-shadow:0 5px 14px var(--sg-theme-shadow)!important;
}
[data-theme="dark"] .sg-timer-style button[aria-pressed="true"],
[data-theme="dark"] .sg-shell[data-background] .sg-pomodoro-presets button[aria-pressed="true"],
[data-theme="dark"] .sg-shell[data-background] .sg-task-icon[aria-pressed="true"]{
  background:var(--sg-theme-primary-gradient)!important;color:#fff!important;
}
.sg-shell[data-background] .sg-card-anim,
.sg-shell[data-background] .sg-tap-card,
.sg-shell[data-background] .sg-task-card,
.sg-shell[data-background] .sg-assessment-card,
.sg-shell[data-background] .sg-announcement-panel,
.sg-shell[data-background] .sg-background-card,
.sg-shell[data-background] .sg-background-preview-panel {
  background-image:var(--sg-theme-soft-gradient)!important;
  border-color:var(--sg-theme-border)!important;
  box-shadow:0 8px 24px var(--sg-theme-shadow),inset 0 1px 0 rgba(255,255,255,.38)!important;
}
.sg-shell .sg-card-anim,
.sg-shell .sg-main-menu-sheet .sg-tap-card,
.sg-shell .sg-background-card{
  background-origin:border-box;
  background-clip:border-box;
  border-top-color:transparent!important;
}
.sg-shell[data-background] .sg-card-anim,
.sg-shell[data-background] .sg-main-menu-sheet .sg-tap-card,
.sg-shell[data-background] .sg-background-card{
  box-shadow:0 8px 24px var(--sg-theme-shadow)!important;
}
.sg-shell[data-background] input:not([type="range"]),
.sg-shell[data-background] select,
.sg-shell[data-background] textarea {
  background-color:var(--sg-theme-panel-solid)!important;
  border-color:var(--sg-theme-border)!important;
  color:var(--sg-theme-text)!important;
}
.sg-shell[data-background] input:focus,
.sg-shell[data-background] select:focus,
.sg-shell[data-background] textarea:focus,
.sg-shell[data-background] button:focus-visible {
  outline:3px solid color-mix(in srgb,var(--sg-theme-accent-2) 34%,transparent)!important;
  outline-offset:2px;
  border-color:var(--sg-theme-accent)!important;
}
.sg-shell[data-background] .sg-duration-slider{
  accent-color:var(--sg-theme-accent)!important;
}
.sg-shell[data-background] .sg-duration-slider::-webkit-slider-thumb {
  background:var(--sg-theme-highlight);
  border:2px solid var(--sg-theme-accent);
  box-shadow:0 2px 10px var(--sg-theme-shadow);
}
.sg-shell[data-background] .sg-background-shop-header {
  background:linear-gradient(180deg,var(--sg-theme-panel-solid) 78%,color-mix(in srgb,var(--sg-theme-panel-soft) 86%,transparent))!important;
}
.sg-shell[data-background] .sg-background-collection-row>button,
.sg-shell[data-background] .sg-background-filter-row button,
.sg-shell[data-background] .sg-background-round-btn,
.sg-shell[data-background] .sg-background-secondary-btn {
  background:linear-gradient(145deg,var(--sg-theme-panel-soft),color-mix(in srgb,var(--sg-theme-highlight) 28%,var(--sg-theme-panel-solid)))!important;
  border-color:var(--sg-theme-border)!important;
  color:var(--sg-theme-muted)!important;
}
.sg-shell[data-background] progress,
.sg-shell[data-background] [role="progressbar"]{
  accent-color:var(--sg-theme-accent)!important;
}
.sg-shell[data-background] ::selection{
  background:color-mix(in srgb,var(--sg-theme-accent-2) 46%,transparent);
  color:var(--sg-theme-text);
}
@media(max-width:600px){
  .sg-shell[data-background]{
    --sg-theme-panel:color-mix(in srgb,rgba(255,255,255,.79) 68%,var(--sg-theme-accent) 32%);
    --sg-theme-panel-soft:color-mix(in srgb,rgba(255,255,255,.58) 62%,var(--sg-theme-accent-2) 38%);
    --sg-theme-panel-solid:color-mix(in srgb,rgba(255,255,255,.9) 76%,var(--sg-theme-accent) 24%);
  }
  [data-theme="dark"] .sg-shell[data-background]{
    --sg-theme-panel:color-mix(in srgb,rgba(18,22,30,.76) 62%,var(--sg-theme-accent) 38%);
    --sg-theme-panel-soft:color-mix(in srgb,rgba(16,20,28,.68) 60%,var(--sg-theme-accent-2) 40%);
    --sg-theme-panel-solid:color-mix(in srgb,#171b22 68%,var(--sg-theme-accent) 32%);
  }
  .sg-main-header{padding-top:max(14px,env(safe-area-inset-top))!important}
  .sg-main-nav{backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px)}
  .sg-session-screen{
    background:linear-gradient(160deg,color-mix(in srgb,var(--sg-theme-accent) 20%,transparent),color-mix(in srgb,var(--sg-focus-surface,rgba(242,247,241,.91)) 66%,transparent))!important;
    backdrop-filter:blur(2px);
    -webkit-backdrop-filter:blur(2px);
  }
}

/* ── Motion system ──────────────────────────────────────────────────────────
   All transforms/opacity only — GPU-composited, no layout thrash, no JS. */

/* Tactile press feedback: every button gently scales down when held, springs
   back on release. The cubic-bezier overshoot gives it that Apple "give". */
.sg-shell button {
  transition: transform 0.18s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.18s ease, box-shadow 0.2s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.sg-shell button:active { transform: scale(0.94); filter: brightness(0.97); }
/* The big plant button presses a touch deeper for a satisfying "commit" feel */
.sg-plant-btn:active { transform: scale(0.97) translateY(1px); }
.sg-focus-ring:focus { border-color:var(--sg-theme-accent,#56B68B)!important;box-shadow:0 0 0 3px color-mix(in srgb,var(--sg-theme-accent,#56B68B) 15%,transparent); }

/* Entrance animations */
@keyframes sgFadeIn   { from { opacity: 0; } to { opacity: 1; } }
@keyframes sgSheetUp  { from { opacity: 0; transform: translate3d(0,56px,0); } to { opacity: 1; transform: translate3d(0,0,0); } }
@keyframes sgPopIn    { from { opacity: 0; transform: translate3d(0,10px,0) scale(.975); }
                        to   { opacity: 1; transform: translate3d(0,0,0) scale(1); } }
@keyframes sgSlideUp  { from { opacity: 0; transform: translateY(10px); }
                        to   { opacity: 1; transform: translateY(0); } }
@keyframes sgGrowIn   { from { opacity: 0; transform: scale(0.96); }
                        to   { opacity: 1; transform: scale(1); } }

/* Overlays fade their dim background in */
.sg-overlay-anim { animation: sgFadeIn 160ms ease-out both; will-change:opacity; }
/* Keep sheets close to their resting position. Starting a whole viewport away
   makes the browser rasterise the full panel while it moves over rich scenes. */
.sg-sheet-anim   { animation: sgSheetUp 240ms cubic-bezier(.22,1,.36,1) both; will-change:transform,opacity; transform:translateZ(0); backface-visibility:hidden; }
/* Centered dialogs use a small settle instead of a large elastic overshoot. */
.sg-pop-anim     { animation: sgPopIn 210ms cubic-bezier(.22,1,.36,1) both; will-change:transform,opacity; transform:translateZ(0); backface-visibility:hidden; }
/* Tab content eases up when switching screens */
.sg-view-anim    { animation: sgSlideUp 220ms cubic-bezier(.22,1,.36,1) both; will-change:transform,opacity; }
/* Grid cards grow in, lightly staggered via inline animation-delay */
.sg-card-anim    { animation: sgGrowIn 200ms cubic-bezier(.22,1,.36,1) both; will-change:transform,opacity; }

/* Shop/menu cards lift slightly on hover (desktop) and press in on tap */
.sg-tap-card { transition: transform 0.2s cubic-bezier(0.34,1.4,0.64,1), box-shadow 0.2s ease; }
.sg-tap-card:active { transform: scale(0.97); }

/* Focus-screen entrance — the whole study view fades + scales in calmly */
.sg-focus-anim { animation: sgGrowIn 0.4s cubic-bezier(0.22, 1, 0.36, 1) both; }

/* Active-session bubbles live only around the safe outer edge of the full-screen
   focus view. The symbol has its own slow motion so the bubble never feels like
   a rigid badge, but both layers remain transform/opacity-only. */
@keyframes sgSessionAtmosphereIn {
  from { opacity: 0; }
  to   { opacity: 1; }
}
@keyframes sgSessionBubbleDrift {
  0%,100% { opacity: var(--sg-opacity-low, .09); transform: translate3d(0, 5px, 0) rotate(-1.5deg) scale(.96); }
  46%     { opacity: var(--sg-opacity-high, .2); transform: translate3d(var(--sg-drift-x, 5px), var(--sg-drift-y, -8px), 0) rotate(var(--sg-drift-rotate, 2deg)) scale(1.02); }
  72%     { opacity: var(--sg-opacity-mid, .15); transform: translate3d(var(--sg-return-x, -2px), var(--sg-return-y, 3px), 0) rotate(-1deg) scale(.99); }
}
@keyframes sgSessionSymbolFloat {
  0%,100% { transform: translate3d(0, 1px, 0) rotate(-2deg); opacity: .78; }
  50%     { transform: translate3d(1px, -2px, 0) rotate(3deg); opacity: 1; }
}
.sg-session-atmosphere {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  animation: sgSessionAtmosphereIn .7s ease-out both;
}
.sg-session-bubble {
  position: absolute;
  display: grid;
  place-items: center;
  border-radius: 50%;
  pointer-events: none;
  user-select: none;
  border: 1px solid currentColor;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.5), 0 5px 18px rgba(40,70,52,.035);
  animation: sgSessionBubbleDrift var(--sg-drift-duration, 20s) ease-in-out var(--sg-drift-delay, 0s) infinite;
  will-change: transform, opacity;
}
.sg-session-bubble--glow { filter: blur(.15px); }
.sg-session-symbol-core {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  animation: sgSessionSymbolFloat var(--sg-symbol-duration, 9s) ease-in-out var(--sg-symbol-delay, 0s) infinite;
}
.sg-session-atmosphere.sg-session-paused .sg-session-bubble,
.sg-session-atmosphere.sg-session-paused .sg-session-symbol-core {
  animation-play-state: paused;
}

/* Compact assessment disclosure. Grid-row interpolation gives the open panel
   a height-and-fade transition without measuring content in React. */
.sg-assessment-card button:focus-visible,
.sg-assessment-editor input:focus-visible,
.sg-assessment-editor select:focus-visible,
.sg-assessment-editor textarea:focus-visible,
.sg-assessment-editor button:focus-visible {
  outline: 3px solid rgba(86,182,139,.24);
  outline-offset: 2px;
}
.sg-assessment-panel {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows .24s cubic-bezier(.22,1,.36,1), opacity .18s ease;
}
.sg-assessment-panel.sg-assessment-panel--open {
  grid-template-rows: 1fr;
  opacity: 1;
}
.sg-assessment-panel-inner {
  min-height: 0;
  overflow: hidden;
}
.sg-assessment-chevron {
  transition: transform .22s cubic-bezier(.22,1,.36,1);
}
.sg-assessment-chevron--open {
  transform: rotate(180deg);
}
.sg-assessment-name {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.sg-assessment-week {
  display: grid;
  grid-template-columns: repeat(7,minmax(0,1fr));
  gap: 5px;
  width: 100%;
  min-width: 0;
}
.sg-assessment-week > button:not(:last-child)::after {
  content: "";
  position: absolute;
  top: 10px;
  bottom: 10px;
  right: -3px;
  width: 1px;
  background: color-mix(in srgb,var(--sg-theme-border,#D7E2D8) 72%,transparent);
  pointer-events: none;
}
@media (max-width: 340px) {
  .sg-assessment-editor .sg-assessment-essential {
    grid-template-columns: minmax(0,1fr) !important;
  }
}

/* Announcements stay outside the 440px app column on roomy screens and become
   a safe-area-aware bottom drawer on phones. The panel overlays the app, so it
   never squeezes or reflows the focus, board or Stats views. */
.sg-announcement-launcher {
  position: fixed;
  z-index: 224;
  top: 82px;
  right: max(16px, calc(50vw - 380px));
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 154px;
  padding: 8px 10px;
  color: #42604B;
  background: rgba(255,255,255,.94);
  border: 1px solid #DDE7D9;
  border-radius: 13px;
  box-shadow: 0 3px 12px rgba(37,63,45,.08);
  cursor: pointer;
  backdrop-filter: blur(8px);
}
.sg-announcement-root {
  font-family: 'Inter','Segoe UI',sans-serif;
}
.sg-announcement-root *,
.sg-announcement-root *::before,
.sg-announcement-root *::after {
  box-sizing: border-box;
}
.sg-announcement-root button {
  font-family: inherit;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.sg-announcement-root--dark .sg-announcement-launcher,
.sg-announcement-root--dark .sg-announcement-panel {
  filter: invert(.93) hue-rotate(180deg);
}
.sg-announcement-launcher-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  font-weight: 750;
}
.sg-announcement-unread {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border-radius: 50%;
  background: #E07B54;
  box-shadow: 0 0 0 3px rgba(224,123,84,.13);
}
.sg-announcement-backdrop {
  position: fixed;
  inset: 0;
  z-index: 360;
  background: rgba(18,28,21,.28);
  animation: sgFadeIn .18s ease both;
}
.sg-announcement-panel {
  position: fixed;
  z-index: 361;
  inset: 0 0 0 auto;
  width: min(390px, 100vw);
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  color: #25352A;
  background: #F7FAF6;
  border-left: 1px solid #DFE8DC;
  box-shadow: -10px 0 34px rgba(20,38,26,.15);
  animation: sgAnnouncementSideIn .25s cubic-bezier(.22,1,.36,1) both;
}
@keyframes sgAnnouncementSideIn {
  from { opacity: 0; transform: translate3d(24px,0,0); }
  to { opacity: 1; transform: translate3d(0,0,0); }
}
.sg-announcement-scroll {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 16px calc(22px + env(safe-area-inset-bottom));
}
.sg-announcement-panel button:focus-visible,
.sg-announcement-panel textarea:focus-visible,
.sg-announcement-panel input:focus-visible,
.sg-announcement-panel select:focus-visible,
.sg-announcement-launcher:focus-visible {
  outline: 3px solid rgba(86,182,139,.28);
  outline-offset: 2px;
}
.sg-announcement-copy {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.sg-announcement-clamp {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 5;
  overflow: hidden;
}
.sg-announcement-title,
.sg-announcement-reply-user {
  min-width: 0;
  overflow-wrap: anywhere;
}
.sg-announcement-archive-row {
  display: grid;
  grid-template-columns: minmax(0,1fr) auto;
  gap: 9px;
  align-items: center;
}
.sg-announcement-composer textarea {
  resize: vertical;
  min-height: 118px;
  max-height: 320px;
}
@media (min-width: 701px) and (max-width: 820px) {
  .sg-announcement-launcher {
    top: 78px;
    right: 14px;
    width: 44px;
    height: 44px;
    justify-content: center;
    padding: 0;
    border-radius: 15px;
  }
  .sg-announcement-launcher-label { display: none; }
  .sg-announcement-unread {
    position: absolute;
    top: 8px;
    right: 8px;
  }
}
@media (max-width: 700px) {
  .sg-announcement-launcher {
    top: auto;
    right: max(12px, env(safe-area-inset-right));
    bottom: calc(14px + env(safe-area-inset-bottom));
    max-width: 48px;
    width: 44px;
    height: 44px;
    justify-content: center;
    padding: 0;
    border-radius: 15px;
  }
  .sg-announcement-launcher-label { display: none; }
  .sg-announcement-unread {
    position: absolute;
    top: 8px;
    right: 8px;
  }
  .sg-announcement-backdrop { background: rgba(18,28,21,.34); }
  .sg-announcement-panel {
    inset: auto 0 0;
    width: 100%;
    max-width: none;
    max-height: min(88dvh, 760px);
    border-left: 0;
    border-top: 1px solid #DFE8DC;
    border-radius: 22px 22px 0 0;
    box-shadow: 0 -10px 34px rgba(20,38,26,.16);
    animation-name: sgAnnouncementDrawerIn;
  }
  @keyframes sgAnnouncementDrawerIn {
    from { opacity: 0; transform: translate3d(0,28px,0); }
    to { opacity: 1; transform: translate3d(0,0,0); }
  }
}

/* Shop layout safeguards. Inline styles provide the default two-column grid;
   these classes handle genuinely narrow viewports without widening the sheet. */
.sg-shop-sheet { width:min(100%,440px)!important; max-width:100%!important; min-width:0; box-sizing:border-box; scrollbar-width:thin; }
@supports selector(::-webkit-scrollbar) {
  .sg-shop-sheet { scrollbar-width:auto; scrollbar-color:auto; }
}
.sg-shop-sheet::-webkit-scrollbar { width:6px; background:transparent; }
.sg-shop-sheet::-webkit-scrollbar-track { margin-block:26px 8px; background:transparent; }
.sg-shop-sheet::-webkit-scrollbar-thumb { background:var(--sg-scrollbar-thumb,var(--sg-theme-accent,#2D6A4F)); border-radius:8px; }
.sg-shop-sheet::-webkit-scrollbar-button { display:none; }
.sg-shop-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
.sg-shop-card { min-width: 0; overflow: hidden; }
@media (max-width: 370px) {
  .sg-shop-grid { grid-template-columns: minmax(0, 1fr) !important; }
}

/* Cards subtly lift on hover (desktop) — a quiet invitation, not a jump */
@media (hover: hover) {
  .sg-lift-card:hover { transform: translateY(-2px); box-shadow: 0 8px 22px rgba(26,42,32,0.10); }
  .sg-tap-card:hover  { transform: translateY(-1.5px); box-shadow: 0 6px 16px rgba(26,42,32,0.08); }
  .sg-shell button:hover:not(:disabled):not(:active) { filter: brightness(1.04); }
}
.sg-lift-card { transition: transform 0.25s cubic-bezier(0.22,1,0.36,1), box-shadow 0.25s ease, border-color 0.2s ease; }

/* Enhancement bloom — a soft ring of light that swells and dissolves */
@keyframes sgBloom {
  0%   { opacity: 0;   transform: scale(0.4); }
  30%  { opacity: 0.9; }
  100% { opacity: 0;   transform: scale(3.2); }
}
.sg-bloom { animation: sgBloom 0.9s cubic-bezier(0.22, 1, 0.36, 1) both; }

/* Preview settles into place when the tier changes — a gentle exhale */
@keyframes sgSettle {
  0%   { opacity: 0.4; transform: scale(0.94) translateY(4px); }
  60%  { transform: scale(1.015) translateY(-1px); }
  100% { opacity: 1;   transform: scale(1) translateY(0); }
}
.sg-preview-settle { animation: sgSettle 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; transform-origin: bottom center; }
.sg-preview-settle > svg, .sg-preview-settle > * { transform-origin: bottom center; }

/* Loading skeletons — shimmer instead of blank space or bare "Loading..." */
@keyframes sgShimmer { from { background-position: -200% 0; } to { background-position: 200% 0; } }
.sg-skeleton {
  background: linear-gradient(90deg, #EDF1EA 25%, #F7FAF5 50%, #EDF1EA 75%);
  background-size: 200% 100%;
  animation: sgShimmer 1.4s ease-in-out infinite;
  border-radius: 12px;
}



/* ── Celebration (session complete) ── */
@keyframes sgConfetti {
  0%   { opacity: 1; transform: translateY(-10px) rotate(0deg); }
  100% { opacity: 0; transform: translateY(150px) rotate(320deg); }
}
.sg-confetti { position: absolute; top: 0; width: 7px; height: 10px; border-radius: 2px;
  animation: sgConfetti 1.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) both; pointer-events: none; }
@keyframes sgBounceIn {
  0%   { opacity: 0; transform: scale(0.3); }
  55%  { opacity: 1; transform: scale(1.15); }
  75%  { transform: scale(0.95); }
  100% { transform: scale(1); }
}
.sg-bounce-in { animation: sgBounceIn 0.55s cubic-bezier(0.34, 1.56, 0.64, 1) both; }
@keyframes sgStreakPop {
  0%   { opacity: 0; transform: scale(0.6); }
  60%  { opacity: 1; transform: scale(1.12); }
  100% { transform: scale(1); }
}
.sg-streak-pop { animation: sgStreakPop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) 0.5s both; }

/* Honour users who prefer less motion */
@keyframes sgStormPulse{0%,100%{opacity:.46}50%{opacity:1}}
@keyframes sgStormArc{0%,82%,100%{opacity:.12}85%{opacity:.82}88%{opacity:.25}91%{opacity:.72}}
@keyframes sgStormOrb{0%,100%{transform:translateY(0);opacity:.5}50%{transform:translateY(-3px);opacity:.95}}
@keyframes sgStormFloat{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-2px) rotate(2deg)}}
.sg-energy-pulse{animation:sgStormPulse 3.8s ease-in-out infinite}.sg-storm-arc{animation:sgStormArc 7.5s ease-in-out infinite}.sg-storm-orb{animation:sgStormOrb 4.8s ease-in-out infinite}.sg-storm-float{animation:sgStormFloat 5.6s ease-in-out infinite}
.sg-duration-slider{width:100%;height:5px;border-radius:999px;appearance:none;-webkit-appearance:none;outline:none;cursor:pointer;background:linear-gradient(90deg,var(--sg-slider-color) 0 var(--sg-slider-progress),#E5EAE3 var(--sg-slider-progress) 100%)}
.sg-duration-slider::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:22px;height:22px;border-radius:50%;background:var(--sg-theme-neutral,#fff);border:3px solid var(--sg-slider-color);box-shadow:0 2px 8px rgba(30,50,35,.18)}
.sg-duration-slider::-moz-range-thumb{width:17px;height:17px;border-radius:50%;background:var(--sg-theme-neutral,#fff);border:3px solid var(--sg-slider-color);box-shadow:0 2px 8px rgba(30,50,35,.18)}
.sg-duration-slider:focus-visible{outline:3px solid color-mix(in srgb,var(--sg-slider-color) 28%,transparent);outline-offset:8px}
.sg-timer-style{display:grid;grid-template-columns:1fr 1fr;gap:0;padding:0;overflow:hidden;background:#EAF0E7;border-radius:13px;margin-bottom:14px}
.sg-timer-style button{min-height:54px;border:0;border-radius:13px;background:transparent;color:var(--sg-theme-muted,#788177);font-size:13px;font-weight:700;cursor:pointer}
.sg-timer-style button[aria-pressed="true"]{background:var(--sg-theme-neutral,#fff);color:var(--sg-theme-accent-strong,#2D6A4F);box-shadow:0 1px 4px var(--sg-theme-shadow,rgba(35,64,43,.1))}
.sg-pomodoro-presets{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;padding:1px 1px 5px;overscroll-behavior-inline:contain}
.sg-pomodoro-presets::-webkit-scrollbar{display:none}
.sg-shell[data-background] .sg-pomodoro-presets button{flex:0 0 auto;min-height:40px;padding:7px 12px;border:1px solid var(--sg-theme-border,#DDE7DA);border-radius:18px;background:transparent!important;box-shadow:none!important;color:var(--sg-theme-muted,#747D73);font-size:12px;font-weight:700;cursor:pointer}
.sg-shell[data-background] .sg-pomodoro-presets button[aria-pressed="true"]{border-color:var(--sg-theme-accent)!important;background:transparent!important;color:var(--sg-theme-accent-strong)!important;box-shadow:none!important}
.sg-pomo-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.sg-pomo-field label{display:block;font-size:9.5px;font-weight:750;letter-spacing:.35px;text-transform:uppercase;color:#929A91;margin:0 0 4px}
.sg-pomo-field input,.sg-pomo-field select{width:100%;min-height:38px;border:1px solid var(--sg-theme-border,#DDE5DB);border-radius:10px;background:var(--sg-theme-neutral,#fff);color:var(--sg-theme-text,#31443A);padding:7px 8px;font:600 12px/1.2 Inter,system-ui,sans-serif}
.sg-shell[data-background] .sg-pomo-field input,.sg-shell[data-background] .sg-pomo-field select{box-shadow:none!important}
.sg-task-card button:focus-visible,.sg-task-card input:focus-visible,.sg-task-card select:focus-visible,
.sg-timer-style button:focus-visible,.sg-pomodoro-presets button:focus-visible{outline:3px solid rgba(45,106,79,.2);outline-offset:2px}
.sg-centered-chevron{display:inline-flex;align-items:center;justify-content:center;line-height:1;vertical-align:middle}
.sg-task-row{display:grid;grid-template-columns:26px minmax(0,1fr) 40px 40px;gap:4px;align-items:center;padding:11px 0;border-top:1px solid #EDF1EB}
.sg-task-row:first-child{border-top:1px solid #EDF1EB}
.sg-task-row:last-child{border-bottom:1px solid #EDF1EB}
.sg-task-check{position:relative;width:24px;height:24px;justify-self:center;padding:0;border-radius:50%;border:1px solid var(--sg-theme-border,#DCE5D9);background:var(--sg-theme-neutral,#fff);color:var(--sg-theme-accent-strong,#2D6A4F);font-size:12px;line-height:1;cursor:pointer;transition:transform .16s ease,background .16s ease,border-color .16s ease}
.sg-shell[data-background] .sg-task-check[data-overdue="true"]{border:2px solid #D94B4B!important;background:color-mix(in srgb,var(--sg-theme-panel-solid,#FFF) 84%,#F6B9B9)!important;box-shadow:0 0 0 3px rgba(217,75,75,.16),0 3px 9px rgba(139,28,28,.22)!important}
.sg-task-check[data-checked="true"]{background:var(--sg-theme-accent-wash,#E6F3E8);border-color:var(--sg-theme-border,#94B99B);transform:scale(.94)}
.sg-task-title{min-width:0;padding-left:7px;color:var(--sg-theme-text,#34453B);font-size:12.5px;line-height:1.35;overflow-wrap:anywhere}
.sg-task-title[data-complete="true"]{color:#99A29A;text-decoration:line-through}
.sg-task-row[data-completing="true"] .sg-task-title{animation:sgTaskStrike .3s ease forwards}
.sg-task-row[data-completing="true"] .sg-task-check::after{content:"";position:absolute;inset:-1px;border:2px solid color-mix(in srgb,var(--sg-theme-accent,#2D6A4F) 48%,var(--sg-theme-neutral,#fff));border-radius:50%;pointer-events:none;animation:sgTaskRipple .48s ease-out forwards}
@keyframes sgTaskStrike{from{color:var(--sg-theme-text,#34453B);text-decoration-color:transparent}to{color:var(--sg-theme-muted,#99A29A);text-decoration:line-through;text-decoration-color:currentColor}}
@keyframes sgTaskRipple{0%{opacity:.7;transform:scale(.7)}100%{opacity:0;transform:scale(2.05)}}
.sg-task-icon{width:40px;height:40px;border:0;border-radius:10px;background:transparent;color:#8A948A;cursor:pointer}
.sg-task-icon[aria-pressed="true"]{background:var(--sg-theme-accent-wash,#E8F4EB);color:var(--sg-theme-accent-strong,#2D6A4F)}
.sg-task-edit{display:grid;grid-template-columns:minmax(0,1fr) minmax(92px,.55fr);gap:7px;margin-top:7px}
.sg-task-edit input,.sg-task-edit select{min-width:0;min-height:40px;border:1px solid var(--sg-theme-border,#DDE5DB);border-radius:10px;background:var(--sg-theme-neutral,#fff);padding:8px 10px;color:var(--sg-theme-text,#31443A);font-size:12px}
.sg-shell[data-background] .sg-task-edit select.sg-task-select{appearance:none;-webkit-appearance:none;padding-right:32px!important;background-color:var(--sg-theme-panel-solid,#fff)!important;background-image:linear-gradient(45deg,transparent 50%,var(--sg-theme-muted,#718078) 50%),linear-gradient(135deg,var(--sg-theme-muted,#718078) 50%,transparent 50%)!important;background-position:calc(100% - 16px) 17px,calc(100% - 11px) 17px!important;background-size:5px 5px,5px 5px!important;background-repeat:no-repeat!important;cursor:pointer}
.sg-task-card:has(.sg-task-dropdown-trigger[aria-expanded="true"]){position:relative;z-index:35;overflow:visible!important}
.sg-task-dropdown{min-width:0;position:relative}
.sg-task-dropdown:has(.sg-task-dropdown-trigger[aria-expanded="true"]){z-index:45}
.sg-task-dropdown.sg-task-recurrence{grid-column:1/-1}
.sg-task-dropdown-trigger{width:100%;min-height:42px;display:grid;grid-template-columns:25px minmax(0,1fr) 18px;align-items:center;gap:8px;border:1px solid var(--sg-theme-border,#DDE5DB);border-radius:12px;background:var(--sg-theme-panel-solid,var(--sg-theme-neutral,#fff));color:var(--sg-theme-text,#31443A);padding:7px 10px;font:600 12px/1.2 Inter,system-ui,sans-serif;text-align:left;cursor:pointer;transition:border-color .16s ease,box-shadow .16s ease,background .16s ease}
.sg-task-dropdown-trigger:hover,.sg-task-dropdown-trigger[aria-expanded="true"]{border-color:color-mix(in srgb,var(--sg-theme-accent,#56B68B) 58%,var(--sg-theme-border,#DDE5DB));background:color-mix(in srgb,var(--sg-theme-highlight,#EEF6F0) 20%,var(--sg-theme-panel-solid,#fff));box-shadow:0 0 0 3px color-mix(in srgb,var(--sg-theme-accent,#56B68B) 12%,transparent)}
.sg-task-dropdown-leading{width:25px;height:25px;display:grid;place-items:center;border-radius:8px;background:var(--sg-theme-accent-wash,#E8F5EE);font-size:14px;line-height:1}
.sg-task-dropdown-chevron{justify-self:end;color:var(--sg-theme-muted,#718078);font-size:11px;transition:transform .18s ease}
.sg-task-dropdown-trigger[aria-expanded="true"] .sg-task-dropdown-chevron{transform:rotate(180deg)}
.sg-task-dropdown-menu{position:absolute;top:calc(100% + 6px);left:0;right:0;z-index:50;display:flex;flex-direction:column;gap:3px;padding:6px;border:1px solid var(--sg-theme-border,#DDE5DB);border-radius:14px;background:var(--sg-theme-panel-solid,var(--sg-theme-neutral,#fff));box-shadow:0 9px 24px var(--sg-theme-shadow,rgba(25,45,31,.14));max-height:min(260px,52dvh);overflow-y:auto}
.sg-task-dropdown-option{width:100%;min-height:38px;display:grid;grid-template-columns:27px minmax(0,1fr) 20px;align-items:center;gap:8px;border:0;border-radius:10px;background:transparent;color:var(--sg-theme-text,#31443A);padding:6px 8px;font:600 12px/1.2 Inter,system-ui,sans-serif;text-align:left;cursor:pointer}
.sg-task-dropdown-option:hover{background:color-mix(in srgb,var(--sg-theme-highlight,#E8F5EE) 35%,transparent)}
.sg-task-dropdown-option[aria-selected="true"]{background:var(--sg-theme-accent-wash,#E8F5EE);color:var(--sg-theme-accent-strong,#2D6A4F);font-weight:800}
.sg-task-dropdown-option-icon{width:27px;height:27px;display:grid;place-items:center;border-radius:8px;background:color-mix(in srgb,var(--sg-theme-highlight,#EEF6F0) 55%,transparent);font-size:14px}
.sg-task-dropdown-check{justify-self:end;color:var(--sg-theme-accent-strong,#2D6A4F);font-size:13px}
.sg-time-picker{position:relative;min-width:0}
.sg-time-picker-trigger{width:100%;min-height:42px;display:grid;grid-template-columns:25px minmax(0,1fr) 18px;align-items:center;gap:8px;border:1.5px solid var(--sg-theme-border,#DDE6DA);border-radius:11px;background:var(--sg-theme-panel-solid,var(--sg-theme-neutral,#fff));color:var(--sg-theme-text,#26362C);padding:7px 9px;font:600 12px/1.2 Inter,system-ui,sans-serif;text-align:left;cursor:pointer}
.sg-time-picker-trigger[aria-expanded="true"]{border-color:var(--sg-theme-accent,#56B68B);box-shadow:0 0 0 3px color-mix(in srgb,var(--sg-theme-accent,#56B68B) 14%,transparent)}
.sg-time-picker-icon{width:25px;height:25px;display:grid;place-items:center;border-radius:8px;background:var(--sg-theme-accent-wash,#E8F5EE);color:var(--sg-theme-accent-strong,#2D6A4F)}
.sg-time-picker-panel{position:absolute;top:calc(100% + 6px);right:0;z-index:70;width:min(250px,calc(100vw - 52px));padding:10px;border:1px solid var(--sg-theme-border,#DDE6DA);border-radius:14px;background:var(--sg-theme-panel-solid,var(--sg-theme-neutral,#fff));box-shadow:0 10px 28px var(--sg-theme-shadow,rgba(25,45,31,.16))}
.sg-time-picker-fields{display:grid;grid-template-columns:minmax(0,1fr) 8px minmax(0,1fr);align-items:center;gap:5px}
.sg-time-picker-fields input{width:100%;min-width:0;height:40px;border:1px solid var(--sg-theme-border,#DDE6DA);border-radius:10px;background:var(--sg-theme-panel-soft,#F7FAF6);color:var(--sg-theme-text,#26362C);font:750 14px/1 Inter,system-ui,sans-serif;text-align:center;padding:6px!important}
.sg-time-picker-period{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:7px}
.sg-time-picker-period button,.sg-time-picker-actions button{min-height:34px;border:0;border-radius:9px;background:var(--sg-theme-accent-wash,#E8F5EE);color:var(--sg-theme-accent-strong,#2D6A4F);font-size:10.5px;font-weight:800;cursor:pointer}
.sg-time-picker-period button[aria-pressed="true"]{background:var(--sg-theme-accent,#56B68B);color:#fff}
.sg-time-picker-actions{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:8px}.sg-time-picker-actions button:last-child{background:var(--sg-theme-accent,#56B68B);color:#fff}
.sg-task-date-picker{grid-column:1/-1;position:relative;min-width:0}
.sg-task-date-picker:has(.sg-task-calendar){z-index:70}
.sg-task-date-button{width:100%;min-height:42px;display:flex;align-items:center;gap:9px;border:1px solid var(--sg-theme-border,#DDE5DB);border-radius:11px;background:var(--sg-theme-neutral,#fff);color:var(--sg-theme-text,#31443A);padding:8px 11px;font-size:12px;text-align:left;cursor:pointer}
.sg-task-date-button>span:first-child{width:25px;height:25px;display:grid;place-items:center;border-radius:8px;background:var(--sg-theme-accent-wash,#E8F5EE);color:var(--sg-theme-accent-strong,#2D6A4F);font-size:17px;line-height:1}
.sg-task-date-button>span:nth-child(2){flex:1}.sg-task-date-button>span:last-child{color:var(--sg-theme-muted,#718078);font-size:10px}
.sg-task-calendar{position:absolute;top:calc(100% + 6px);right:0;z-index:70;width:min(350px,calc(100vw - 36px));box-sizing:border-box;margin:0;padding:12px;border:1px solid var(--sg-theme-border,#DDE5DB);border-radius:14px;background:var(--sg-theme-panel-solid,#fff);box-shadow:0 10px 28px var(--sg-theme-shadow,rgba(25,45,31,.16))}
.sg-task-card .sg-task-calendar{position:relative;top:auto;right:auto;width:100%;max-width:350px;margin:6px auto 0}
.sg-task-calendar-header{display:grid;grid-template-columns:30px 1fr 30px;align-items:center;gap:6px;margin-bottom:7px}.sg-task-calendar-header strong{text-align:center;font-size:12px;color:var(--sg-theme-text,#31443A)}
.sg-task-calendar-header button{width:30px;height:30px;display:grid;place-items:center;border:0;border-radius:9px;background:var(--sg-theme-accent-wash,#E8F5EE);color:var(--sg-theme-accent-strong,#2D6A4F);font-size:17px;line-height:1;cursor:pointer}
.sg-task-calendar-weekdays,.sg-task-calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px}.sg-task-calendar-weekdays span{text-align:center;color:var(--sg-theme-muted,#89938C);font-size:8.5px;font-weight:800;padding:3px 0}
.sg-task-calendar-day{aspect-ratio:1;border:0;border-radius:9px;background:transparent;color:var(--sg-theme-text,#31443A);font-size:10.5px;font-weight:650;cursor:pointer}.sg-task-calendar-day[data-outside="true"]{opacity:.35}.sg-task-calendar-day[data-today="true"]{box-shadow:inset 0 0 0 1px var(--sg-theme-border,#BFDAC8)}.sg-task-calendar-day[data-selected="true"]{background:var(--sg-theme-accent)!important;color:#fff!important;font-weight:800}
.sg-task-calendar-footer{display:flex;justify-content:space-between;gap:7px;margin-top:8px}.sg-task-calendar-footer button{border:0;border-radius:9px;background:var(--sg-theme-accent-wash,#E8F5EE);color:var(--sg-theme-accent-strong,#2D6A4F);padding:7px 10px;font-size:10.5px;font-weight:750;cursor:pointer}
.sg-task-schedule{grid-column:1/-1}
.sg-task-recurrence{grid-column:1/-1;cursor:pointer}
.sg-task-actions{display:flex;flex-wrap:wrap;gap:7px;justify-content:flex-end;margin-top:7px}
.sg-task-actions button{min-height:38px;border:0;border-radius:10px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer}
.sg-break-screen{background:linear-gradient(160deg,#EAF4EF 0%,#F7F2E9 100%)!important}
.sg-focus-task{position:relative;z-index:3;max-width:320px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;color:#68766D;background:rgba(255,255,255,.68);border:1px solid rgba(255,255,255,.85);border-radius:16px;padding:6px 11px;margin:0 0 10px}
@media (max-width:380px){
  .sg-pomo-grid{grid-template-columns:1fr 1fr}
  .sg-pomo-field:last-child{grid-column:1/-1}
  .sg-task-edit{grid-template-columns:1fr}
  .sg-task-schedule,.sg-task-recurrence{grid-column:auto}
}
@media (max-height:720px){
  .sg-session-screen{padding-bottom:max(14px,env(safe-area-inset-bottom))!important}
  .sg-session-top{padding-top:max(18px,calc(env(safe-area-inset-top) + 8px))!important}
  .sg-session-tree{min-height:120px}
  .sg-session-tree > svg{max-height:220px}
  .sg-session-time{font-size:54px!important;margin-bottom:3px!important}
  .sg-session-mode{margin-bottom:10px!important;font-size:13px!important}
  .sg-session-progress-label{margin-bottom:12px!important}
  .sg-session-warning{margin-top:8px!important}
}
html[data-animation-disabled="true"] .sg-shell * {
  animation: none !important;
  transition: none !important;
  scroll-behavior: auto !important;
}
html[data-animation-disabled="true"] .sg-session-atmosphere { opacity: 1; }
html[data-animation-disabled="true"] .sg-session-bubble { opacity: .13; transform: none; will-change: auto; }
@media (max-width:520px){
  .sg-milestone-layout{
    grid-template-columns:repeat(3,minmax(0,1fr))!important;
  }
}
@media (max-width:350px){
  .sg-milestone-layout{grid-template-columns:repeat(3,minmax(0,1fr))!important}
}
@keyframes sgMilestoneSlideNext{
  from{opacity:.2;transform:translateX(18px) scale(.97)}
  to{opacity:1;transform:translateX(0) scale(1)}
}
@keyframes sgMilestoneSlidePrev{
  from{opacity:.2;transform:translateX(-18px) scale(.97)}
  to{opacity:1;transform:translateX(0) scale(1)}
}
@keyframes sgMilestoneDetails{
  from{opacity:0;transform:translateY(7px)}
  to{opacity:1;transform:translateY(0)}
}
.sg-milestone-art-next{animation:sgMilestoneSlideNext .38s cubic-bezier(.22,1,.36,1) both}
.sg-milestone-art-prev{animation:sgMilestoneSlidePrev .38s cubic-bezier(.22,1,.36,1) both}
.sg-milestone-details{animation:sgMilestoneDetails .32s ease-out both}
`;
const activeStudyStorage = createActiveStudyStorage(localStorage, isIOSWebView ? action => Promise.resolve().then(action) : undefined);
const TAB_HEARTBEAT_MS = 4000;  // how often the running tab refreshes its heartbeat
const TAB_STALE_MS     = 12000; // beyond this with no heartbeat, treat the owner as dead
// The ONE function every username comparison/storage key should go through.
// .toLowerCase() alone is NOT enough: accented text (Vietnamese, French,
// Spanish, etc.) can be encoded as either precomposed characters (NFC) or a
// base letter + separate combining marks (NFD) — the two render pixel-
// identical but are different strings at the code-point level, so two
// people typing what looks like the exact same name on different devices/
// keyboards/OSes can still fork into two Firestore documents even after
// lowercasing. Normalizing to NFC first closes that gap for every script,
// not just ASCII case.
const canonUsername = (raw) => (raw||"").trim().normalize("NFC").toLowerCase();

function withTimeout(promise,ms,message="The request took too long."){
  let timer;
  const timeout=new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error(message)),ms);
  });
  return Promise.race([promise,timeout]).finally(()=>clearTimeout(timer));
}

const genTabId = () => (crypto?.randomUUID ? crypto.randomUUID() : `t${Date.now()}_${Math.random().toString(36).slice(2)}`);


const DEFAULT_SUBJECTS = [
  { id:"math",    label:"Mathematics", emoji:"📐", color:"#5B8DEF" },
  { id:"english", label:"English",     emoji:"📖", color:"#E07B54" },
];

// Subject scenery is matched against both ids and user-editable labels, so
// custom names such as "Maths Methods", "HPE" and "English Literature" work
// without creating a second subject system. Four marked bubbles is the hard
// scene cap; unrecognised subjects use the calm general-study family.
const subjectVisual = (value,kind="emoji") => ({ value,kind });
const SUBJECT_BACKDROP_FAMILIES = [
  { id:"math", match:/\b(math|maths|mathematics|numeracy|algebra|calculus|geometry|statistics|methods|specialist)\b/,
    visuals:[subjectVisual("+","glyph"),subjectVisual("−","glyph"),subjectVisual("×","glyph"),subjectVisual("÷","glyph")] },
  { id:"pe", match:/\b(pe|hpe|sport|sports|physical education|health and physical)\b/,
    visuals:[subjectVisual("💪"),subjectVisual("⚽"),subjectVisual("🏀"),subjectVisual("dumbbell","dumbbell")] },
  { id:"english", match:/\b(english|literature|writing|language arts|creative writing)\b/,
    visuals:[subjectVisual("✏️"),subjectVisual("🖊️"),subjectVisual("📖"),subjectVisual("💬")] },
  { id:"biology", match:/\b(biology|bio|life science|anatomy)\b/,
    visuals:[subjectVisual("🧬"),subjectVisual("◉","glyph"),subjectVisual("🌿"),subjectVisual("🔬")] },
  { id:"chemistry", match:/\b(chemistry|chem)\b/,
    visuals:[subjectVisual("⚛️"),subjectVisual("⚗️"),subjectVisual("H₂O","glyph"),subjectVisual("C","glyph")] },
  { id:"physics", match:/\b(physics|mechanics)\b/,
    visuals:[subjectVisual("🧲"),subjectVisual("⚡"),subjectVisual("🪐"),subjectVisual("∿","glyph")] },
  { id:"history", match:/\b(history|ancient|modern history)\b/,
    visuals:[subjectVisual("📜"),subjectVisual("🏛️"),subjectVisual("🕰️"),subjectVisual("🗺️")] },
  { id:"geography", match:/\b(geography|geo|earth science)\b/,
    visuals:[subjectVisual("🌍"),subjectVisual("🧭"),subjectVisual("⛰️"),subjectVisual("🗺️")] },
  { id:"computing", match:/\b(computing|computer science|software|coding|programming|digital technology|information technology|it)\b/,
    visuals:[subjectVisual("</>","glyph"),subjectVisual("01","glyph"),subjectVisual("▣","glyph"),subjectVisual("_","glyph")] },
  { id:"art", match:/\b(art|visual arts|design)\b/,
    visuals:[subjectVisual("🎨"),subjectVisual("🖌️"),subjectVisual("◆","glyph"),subjectVisual("○","glyph")] },
  { id:"music", match:/\b(music|instrumental)\b/,
    visuals:[subjectVisual("♪","glyph"),subjectVisual("♫","glyph"),subjectVisual("🎹"),subjectVisual("🎧")] },
  { id:"languages", match:/\b(language|languages|french|spanish|german|italian|japanese|chinese|mandarin|latin)\b/,
    visuals:[subjectVisual("💬"),subjectVisual("🌐"),subjectVisual("Aa","glyph"),subjectVisual("文","glyph")] },
  { id:"business", match:/\b(economics|economy|business|commerce|accounting|finance)\b/,
    visuals:[subjectVisual("📊"),subjectVisual("🧮"),subjectVisual("🪙"),subjectVisual("📄")] },
  { id:"psychology", match:/\b(psychology|psych)\b/,
    visuals:[subjectVisual("🧠"),subjectVisual("💭"),subjectVisual("◇","glyph"),subjectVisual("?","glyph")] },
  { id:"legal", match:/\b(legal|law|politics|civics)\b/,
    visuals:[subjectVisual("⚖️"),subjectVisual("📄"),subjectVisual("🏛️"),subjectVisual("✓","glyph")] },
  { id:"science", match:/\b(science|stem)\b/,
    visuals:[subjectVisual("🔬"),subjectVisual("🧪"),subjectVisual("⚛️"),subjectVisual("🧬")] },
];

function getSubjectBackdropFamily(subject) {
  const key=`${subject?.id||""} ${subject?.label||""}`.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  return SUBJECT_BACKDROP_FAMILIES.find(family=>family.match.test(key)) || {
    id:"general",
    visuals:[subjectVisual("📖"),subjectVisual("💡"),subjectVisual("📝"),subjectVisual("⭐")],
  };
}

// Fixed edge-only positions form a clear central lane for the tree, timer and
// controls at phone, tablet and desktop widths. Values are deterministic so a
// timer re-render never makes the atmosphere jump, while timings remain varied.
const SESSION_SYMBOL_LAYOUT = [
  {top:"16%",left:"4%",size:42,dx:"8px",dy:"-10px",rx:"-3px",ry:"4px",rot:"3deg",dur:22,delay:-2,opacityLow:.08,opacityMid:.14,opacityHigh:.2},
  {top:"27%",right:"5%",size:35,dx:"-7px",dy:"-13px",rx:"3px",ry:"5px",rot:"-4deg",dur:25,delay:-11,opacityLow:.07,opacityMid:.13,opacityHigh:.18},
  {bottom:"25%",left:"5%",size:38,dx:"10px",dy:"-7px",rx:"-4px",ry:"3px",rot:"4deg",dur:27,delay:-17,opacityLow:.07,opacityMid:.12,opacityHigh:.17},
  {bottom:"29%",right:"1%",size:40,dx:"-3px",dy:"-11px",rx:"1px",ry:"4px",rot:"-3deg",dur:24,delay:-7,opacityLow:.06,opacityMid:.12,opacityHigh:.18},
];
const SESSION_GLOW_LAYOUT = [
  {top:"40%",left:"2%",size:22,dx:"7px",dy:"-16px",rx:"-2px",ry:"5px",dur:29,delay:-19,opacityLow:.04,opacityMid:.08,opacityHigh:.12},
  {top:"48%",right:"3%",size:27,dx:"-8px",dy:"-12px",rx:"3px",ry:"5px",dur:31,delay:-4,opacityLow:.04,opacityMid:.08,opacityHigh:.11},
  {bottom:"23%",left:"17%",size:18,dx:"6px",dy:"-9px",rx:"-2px",ry:"3px",dur:26,delay:-13,opacityLow:.03,opacityMid:.07,opacityHigh:.1},
];

const EMOJI_OPTIONS = ["📐","📖","🔬","🏛️","📊","🎨","✏️","💻","🎵","🏃","🧪","📝","🌍","🔭","💡","📚","🧠","⚙️","🎯","🍎"];
const COLOR_OPTIONS = ["#FF0000","#FF4700","#FFB100","#E8FF00","#006B35","#00FF8E","#00FFED","#00CFFF","#003399","#C400FF","#FF69B4","#FFB6D9","#AD1457","#808080","#000000"];
const COINS_PER_MIN = 1;
const WEEKLY_PODIUM_REWARDS = [300, 150, 100];

// Collections power the shop's filter chips. Order here = chip order.
const SKIN_COLLECTIONS = [
  { id:"all",      label:"All",      icon:"🏫" },
  { id:"characters",label:"Characters",icon:"🧑‍🎓" },
];

// Every character skin supplies five source stages for its preview and for
// minute-by-minute progression on the Focus screen.

const FOCUS_STAGE_RANGES = CHARACTER_STAGE_RANGES;
const FOCUS_STAGE_ENDS = CHARACTER_STAGE_ENDS;
const STARTER_SKIN_IDS = ["lumora-scholar-man","lumora-scholar-woman"];
const DEFAULT_STARTER_SKIN = STARTER_SKIN_IDS[0];
const SKIN_TAGS = Object.freeze({
  "lebron-james":["Sport"],
  "lionel-messi":["Sport"],
  "michael-jackson":["Music","Performance"],
  "tiger-woods":["Sport"],
  "william-shakespeare":["Literature","Performance"],
  "marie-curie":["Science","Physics"],
  "pythagoras":["Mathematics","Philosophy"],
  "jk-rowling":["Literature"],
  "ludwig-van-beethoven":["Music"],
  "neil-armstrong":["Space","Engineering"],
  "henry-ford":["Engineering","Business","Invention"],
  "michelangelo":["Art","Architecture"],
  "christopher-columbus":["History"],
  "elon-musk":["Technology","Engineering","Business","Space"],
  "bill-gates":["Technology","Business"],
  "cristiano-ronaldo":["Sport"],
  "einstein":["Science","Physics"],
  "davinci":["Art","Engineering","Invention"],
  "edison":["Engineering","Invention"],
  "gallileo":["Science","Physics","Space"],
});
const SKIN_TAG_FILTERS = Object.freeze([...new Set(Object.values(SKIN_TAGS).flat())].sort());
const SKIN_TAG_EMOJIS = Object.freeze({
  Architecture:"🏛️", Art:"🎨", Business:"💼", Engineering:"⚙️",
  History:"📜", Invention:"💡", Literature:"📚", Mathematics:"📐",
  Music:"🎵", Performance:"🎭", Philosophy:"💭", Physics:"🍎",
  Science:"🔬", Space:"🚀", Sport:"⚽", Technology:"💻",
});



const TREE_SHOP_RARITY_ORDER = Object.freeze({
  characters:0,
});
const TREE_SHOP_CATALOGUE = Object.freeze(TREE_SKINS.filter(skin=>!skin.hidden).sort((left,right)=>
  (TREE_SHOP_RARITY_ORDER[left.collection] ?? Number.MAX_SAFE_INTEGER)
    - (TREE_SHOP_RARITY_ORDER[right.collection] ?? Number.MAX_SAFE_INTEGER)
  || Number(left.cost||0)-Number(right.cost||0)
  || left.name.localeCompare(right.name)
));



// Focus stages advance at the shared character milestones. Keeping this
// calculation in one place makes the Focus screen,
// saved session and classroom snapshot agree exactly.
const getCharacterStageIndexForSeconds = characterStageIndex;

const getCompletedCharacterStageMeta = (skinId, focusSeconds) => {
  const skin=TREE_SKINS.find(entry=>entry.id===skinId);
  if(skinId===STUDIO){
    const characterStageIndex=getCharacterStageIndexForSeconds(focusSeconds);
    return {characterStageIndex,characterStageName:avatarStages[characterStageIndex]};
  }
  if(!skin?.progressionStages?.length)return {};
  const characterStageIndex=getCharacterStageIndexForSeconds(focusSeconds,skin.progressionStages.length);
  return {characterStageIndex,characterStageName:skin.progressionStages[characterStageIndex]};
};

const normalizeSessionSubjectSegments = (raw, fallbackSubject, totalSecs) => {
  const requested={};
  (Array.isArray(raw)?raw:[]).forEach(segment=>{
    const id=typeof segment?.subject==="string"?segment.subject:"";
    const secs=Math.max(0,Math.round(Number(segment?.secs)||0));
    if(id&&secs)requested[id]=(requested[id]||0)+secs;
  });
  let segments=Object.entries(requested).map(([subject,secs])=>({subject,secs}));
  const total=Math.max(0,Math.round(Number(totalSecs)||0));
  const requestedTotal=segments.reduce((sum,segment)=>sum+segment.secs,0);
  if(!segments.length)return fallbackSubject&&total?[{subject:fallbackSubject,secs:total}]:[];
  if(requestedTotal===total)return segments;
  segments=segments.map(segment=>({...segment,secs:Math.floor(segment.secs*total/requestedTotal)}));
  const remainder=total-segments.reduce((sum,segment)=>sum+segment.secs,0);
  segments[segments.length-1].secs+=remainder;
  return segments.filter(segment=>segment.secs>0);
};

const subjectSegmentsFromMarkers = (markers, fallbackSubject, totalSecs) => {
  const valid=(Array.isArray(markers)?markers:[]).filter(marker=>
    typeof marker?.subject==="string"&&Number.isFinite(Number(marker?.startElapsed)));
  const starts=valid.length?valid:[{subject:fallbackSubject,startElapsed:0}];
  const raw=starts.map((marker,index)=>({
    subject:marker.subject,
    secs:Math.max(0,Math.round((index<starts.length-1?starts[index+1].startElapsed:totalSecs)-marker.startElapsed)),
  }));
  return normalizeSessionSubjectSegments(raw,starts[starts.length-1]?.subject||fallbackSubject,totalSecs);
};

// ── Tree Enhancements ─────────────────────────────────────────────────────────
// Three permanent tiers per skin, rendered by ONE parameterized layer engine
// (not hand-drawn variants) — each skin contributes only its palette + particle
// type; the engine applies the tier effects. A tier applies retroactively to
// every tree of that skin already in the forest AND all future ones, because
// tier is stored per-skin on the account (prefs.enhancements), not per-tree.
// Central visual-footprint metadata is shared by placement and rendering.
// Existing skin ids and saved tile keys stay untouched.
const TREE_SHAPE_STANDARDS = {
  round:{width:1.04,height:1.02,visualScale:1,canopyScale:1,trunkScale:1,gardenGap:.08,effectBounds:1.18,motionIntensity:.72,particleDensity:2},
  blossom:{width:1.17,height:1.06,visualScale:.99,canopyScale:1.03,trunkScale:1,gardenGap:.13,effectBounds:1.22,motionIntensity:.62,particleDensity:3},
  pine:{width:1.06,height:1.18,visualScale:.98,canopyScale:.95,trunkScale:1.08,gardenGap:.1,effectBounds:1.12,motionIntensity:.45,particleDensity:2},
  willow:{width:1.27,height:1.08,visualScale:.98,canopyScale:1.02,trunkScale:1.02,gardenGap:.2,effectBounds:1.22,motionIntensity:.5,particleDensity:2},
  maple:{width:1.15,height:1.06,visualScale:.99,canopyScale:1.03,trunkScale:.98,gardenGap:.12,effectBounds:1.18,motionIntensity:.68,particleDensity:3},
  bamboo:{width:.94,height:1.17,visualScale:1,canopyScale:.96,trunkScale:1.08,gardenGap:.07,effectBounds:1.05,motionIntensity:.8,particleDensity:2},
  banana:{width:1.16,height:1.08,visualScale:.99,canopyScale:1.02,trunkScale:.98,gardenGap:.12,effectBounds:1.14,motionIntensity:.72,particleDensity:2},
  palm:{width:1.26,height:1.16,visualScale:.98,canopyScale:1,trunkScale:1.08,gardenGap:.18,effectBounds:1.18,motionIntensity:.78,particleDensity:2},
  muffin:{width:.94,height:.9,visualScale:1,canopyScale:.96,trunkScale:.9,gardenGap:.06,effectBounds:1.05,motionIntensity:.42,particleDensity:2},
  cupcake:{width:.96,height:.92,visualScale:1,canopyScale:.98,trunkScale:.9,gardenGap:.07,effectBounds:1.06,motionIntensity:.42,particleDensity:2},
  cake:{width:1.08,height:1,visualScale:.99,canopyScale:1,trunkScale:.92,gardenGap:.1,effectBounds:1.08,motionIntensity:.36,particleDensity:2},
};
const TREE_COLLECTION_STANDARDS = {
  starter:{rarity:"Starter",highlightIntensity:.15,shadowOpacity:.13,tierStep:.03},
  classic:{rarity:"Classic",highlightIntensity:.17,shadowOpacity:.14,tierStep:.035},
  shapes:{rarity:"Distinct",highlightIntensity:.18,shadowOpacity:.15,tierStep:.045},
  tropical:{rarity:"Distinct",highlightIntensity:.18,shadowOpacity:.15,tierStep:.045},
  mystical:{rarity:"Mythical",highlightIntensity:.2,shadowOpacity:.16,tierStep:.06},
  premium:{rarity:"Flagship",highlightIntensity:.22,shadowOpacity:.17,tierStep:.08},
  treats:{rarity:"Playful",highlightIntensity:.2,shadowOpacity:.14,tierStep:.04},
};
const TREE_VISUAL_OVERRIDES = {
  default:{gardenGap:.1},
  cherry:{particleDensity:3,gardenGap:.12},
  pine:{canopyScale:.98,motionIntensity:.48},
  autumn:{particleDensity:3,gardenGap:.12},
  copperbeech:{particleDensity:2,gardenGap:.12},
  enchanted:{width:1.22,gardenGap:.18,effectBounds:1.25},
  moonlit:{width:1.18,gardenGap:.16,effectBounds:1.24},
  starlight:{width:1.31,gardenGap:.22,effectBounds:1.24},
  celestial:{width:1.23,gardenGap:.2,effectBounds:1.27},
  rainbow:{width:1.18,gardenGap:.16,effectBounds:1.22},
  lightning:{width:1.42,height:1.18,visualScale:.96,gardenGap:.25,effectBounds:1.28,motionIntensity:.4,tierStep:.1},
  moontree:{width:1.32,height:1.18,visualScale:.97,gardenGap:.22,effectBounds:1.28},
  dragontree:{width:1.36,height:1.16,visualScale:.97,gardenGap:.22,effectBounds:1.26},
  kingsoak:{width:1.34,height:1.14,visualScale:.97,gardenGap:.22,effectBounds:1.25},
  diamondtree:{width:1.38,height:1.2,visualScale:.96,gardenGap:.24,effectBounds:1.3,tierStep:.09,motionIntensity:.42},
  liontree:{width:1.55,height:1.28,visualScale:.94,gardenGap:.3,effectBounds:1.34,tierStep:.12,motionIntensity:.38},
  blossom:{particleDensity:3,gardenGap:.17},
  frostedpine:{gardenGap:.13,effectBounds:1.16,motionIntensity:.4},
  willow:{width:1.28,height:1.05,gardenGap:.22,tierStep:.05},
  wisteria:{width:1.3,height:1.08,gardenGap:.24,tierStep:.05,particleDensity:3},
  ginkgo:{particleDensity:3,gardenGap:.15},
  coconutpalm:{width:1.26,height:1.16,gardenGap:.2,tierStep:.04},
};
const getTreeVisualProfile=(skinOrId,tier=0)=>{
  const skin=typeof skinOrId==="string"
    ? TREE_SKINS.find(entry=>entry.id===skinOrId)||TREE_SKINS[0]
    : skinOrId||TREE_SKINS[0];
  const shape=TREE_SHAPE_STANDARDS[skin.shape]||TREE_SHAPE_STANDARDS.round;
  const collection=TREE_COLLECTION_STANDARDS[skin.collection]||TREE_COLLECTION_STANDARDS.classic;
  const override=TREE_VISUAL_OVERRIDES[skin.id]||{};
  const base={...shape,...collection,...override};
  const safeTier=Math.max(0,Math.min(3,Number(tier)||0));
  const step=safeTier*(base.tierStep||.035);
  return {
    ...base,
    width:(base.width||1)+step,
    height:(base.height||1)+step,
    scale:base.visualScale||1,
    tier:safeTier,
  };
};

const ENHANCE_TIERS = [
  { tier:1, name:"Flourish", icon:"🌿", blurb:"A fuller, deeper canopy — richer colour, denser growth, new side branches." },
  { tier:2, name:"Living",   icon:"🍃", blurb:"The tree comes alive — the crown breathes in the breeze and softly sheds." },
  { tier:3, name:"Radiant",  icon:"✨", blurb:"Small visitors arrive, motes drift by, and it glows gently after dusk." },
];
// Cost scales with each skin's base price (25% / 50% / 100% per tier — so
// fully maxing a tree costs about as much as buying it once more), floored
// so the free Oak still has a meaningful path (100-coin base → 20/50/100).
const enhanceBase = skin => Math.max(skin.cost||0, 100);
const enhanceCost = (skin, tier) => {
  const mult = [0.25, 0.5, 1.0][tier-1] || 0;
  return Math.max(10, Math.round(enhanceBase(skin)*mult/10)*10);
};
// What falls / floats around an enhanced tree — derived from the skin so every
// species sheds something that belongs to it.
const enhanceParticle = (skin) => {
  if(!skin) return { kind:"leaf", color:"#7FB86A" };
  if(skin.id==="wisteria")                          return { kind:"petal",  color:"#9B7EDE" };
  if(skin.id==="enchanted")                         return { kind:"sparkle",color:"#8FE0A0" };
  if(skin.id==="rainbow")                           return { kind:"star",   color:"#FF6F91" };
  if(skin.id==="lightning")                         return { kind:"sparkle",color:"#7FA8FF" };
  if(skin.id==="moontree")                           return { kind:"star",   color:"#D9EEFF" };
  if(skin.id==="dragontree")                         return { kind:"sparkle",color:"#FF9A47" };
  if(skin.id==="kingsoak")                           return { kind:"star",   color:"#E7C455" };
  if(skin.id==="diamondtree")                        return { kind:"sparkle",color:"#EAFBFF" };
  if(skin.id==="liontree")                           return { kind:"star",   color:"#F2C94C" };
  if(skin.frosted)                                  return { kind:"sparkle",color:"#FFFFFF" };
  if(skin.shape==="blossom" || skin.id==="cherry")  return { kind:"petal",  color:"#F7B7CE" };
  if(skin.magic)                                    return { kind:"star",  color:"#FFD34D" };
  if(["muffin","cupcake","cake"].includes(skin.shape)) return { kind:"sparkle", color:"#FFFFFF" };
  if(skin.shape==="maple")                          return { kind:"leaf",  color: skin.canopy || "#E0533A" };
  if(skin.shape==="palm")                           return { kind:"leaf",  color: skin.canopy || "#4CAE72" };
  if(skin.shape==="banana")                         return { kind:"leaf",  color:"#F2C744" };
  if(skin.shape==="bamboo")                         return { kind:"leaf",  color: skin.canopy || "#7FAE52" };
  return { kind:"leaf", color: skin.canopy || "#7FB86A" };
};

// Where a Radiant-tier "visitor" rests, per silhouette. Returns a point ON the
// tree's actual surface (not the rough canopy centre), a facing direction, and
// the KIND of visitor that suits the shape — foliage trees get a perched bird,
// food skins get a drifting garnish instead (a bird on a cake reads wrong).
// px/py are expressed as multipliers of (canopyR, and offsets from a supplied
// canopy anchor) so both the large TreeSVG and the tiny garden trees can reuse
// the same intent at their own scale.
function perchFor(shape) {
  switch(shape) {
    // narrow spire — the bird sits at the very tip, facing out
    case "pine":     return { kind:"bird", ax:0.06,  ay:-1.05, face:1 };
    // drooping crown — perch tucked on the upper-left curve
    case "willow":   return { kind:"bird", ax:-0.52, ay:-0.55, face:-1 };
    // soft cloud — rest lightly on the right shoulder, lower so it sinks in
    case "blossom":  return { kind:"bird", ax:0.5,   ay:-0.5,  face:1 };
    // full rounded crowns — classic shoulder perch
    case "maple":
    case "round":    return { kind:"bird", ax:0.52,  ay:-0.62, face:1 };
    // leaning palm — the bird rides the base of the fronds, on the lean side
    case "palm":     return { kind:"bird", ax:0.4,   ay:-1.02, face:1 };
    // banana — tucked among the paddle leaves, away from the hanging bunch
    case "banana":   return { kind:"bird", ax:-0.45, ay:-0.85, face:-1 };
    // bamboo — perches on the tallest stalk's leaf tuft
    case "bamboo":   return { kind:"bird", ax:0.06,  ay:-1.12, face:1 };
    // treats — no bird; a garnish sparkle hovers just above the frosting
    case "muffin":
    case "cupcake":
    case "cake":     return { kind:"garnish", ax:0.0, ay:-0.9,  face:1 };
    default:         return { kind:"bird", ax:0.52,  ay:-0.62, face:1 };
  }
}

// Ten of the newer skins get a companion suited to THEM specifically rather
// than the generic songbird — a parrot for the palm, a panda for the bamboo,
// and so on. Everything not listed here keeps the shape-based bird/garnish
// from perchFor above. "ground" ones sit at the base of the trunk instead of
// up in the canopy (a fox doesn't belong on a branch).
const SKIN_COMPANIONS = {
  coconutpalm:  { kind:"parrot"    },
  bananatree:   { kind:"monkey"    },
  goldenbamboo: { kind:"panda",    ground:true },
  enchanted:    { kind:"frog",     ground:true },
  rainbow:      { kind:"butterfly" },
  lightning:    { kind:"owl"       },
  frostedpine:  { kind:"squirrel"  },
  copperbeech:  { kind:"fox",      ground:true },
  wisteria:     { kind:"bee"       },
  ginkgo:       { kind:"hedgehog", ground:true },
};

// Draws a Radiant-tier companion of the given kind, centred on (px,py),
// facing `f` (+1 right / -1 left), at scale B. Shared by every TreeSVG
// instance so the shop, focus screen and complete screen all agree on what
// each skin's visitor looks like. `bob*` picks the idle animation (perched
// creatures bob gently; ground ones barely move; fliers move more).
function renderCompanion(kind, px, py, f, B, opacity) {
  const bobTiny  = "0 0; 0 -0.5; 0 0";
  const bobSmall = "0 0; 0 -0.8; 0 0";
  const bobFly   = "0 0; 1.4 -2.4; 0 0; -1 -1.2; 0 0";
  switch(kind) {
    case "garnish": {
      const gc = "#FFD34D";
      return (
        <g>
          <animateTransform attributeName="transform" type="translate" values="0 0; 0 -2.2; 0 0" dur="4s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
          {[0,90,180,270].map(a=>(
            <ellipse key={a} cx={px} cy={py} rx={2.4*B} ry={1.1*B} fill={gc} opacity={0.92} transform={`rotate(${a} ${px} ${py})`}/>
          ))}
          <circle cx={px} cy={py} r={1.3*B} fill="#FFF3C4"/>
          <circle cx={px} cy={py} r={3.6*B} fill={gc} opacity={0.18}>
            <animate attributeName="opacity" values="0.10;0.28;0.10" dur="3s" repeatCount="indefinite"/>
          </circle>
        </g>
      );
    }
    case "bird": return (
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobSmall} dur="3.2s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
        <ellipse cx={px} cy={py} rx={5*B} ry={3.4*B} fill="#4A4458"/>
        <ellipse cx={px - f*0.6*B} cy={py+0.4*B} rx={3.2*B} ry={2.2*B} fill="#5B5468"/>
        <circle cx={px + f*4.3*B} cy={py - 2.4*B} r={2.4*B} fill="#4A4458"/>
        <polygon points={`${px+f*6.4*B},${py-2.4*B} ${px+f*8.8*B},${py-1.9*B} ${px+f*6.4*B},${py-1.2*B}`} fill="#E8A24B"/>
        <circle cx={px + f*4.9*B} cy={py - 2.9*B} r={0.6*B} fill="#fff"/>
        <path d={`M${px - f*4.4*B} ${py} q${-f*4*B} ${1.3*B} ${-f*6*B} ${3*B}`} stroke="#4A4458" strokeWidth={2*B} fill="none" strokeLinecap="round"/>
        <path d={`M${px} ${py+3*B} l0 ${2.2*B} M${px+f*1.6*B} ${py+3*B} l0 ${2.2*B}`} stroke="#C98A3A" strokeWidth={0.9*B} strokeLinecap="round"/>
      </g>
    );
    case "parrot": return ( // Coconut Palm — bold tropical colour, long tail streamers
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobSmall} dur="3s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
        <path d={`M${px-f*3.6*B} ${py-0.4*B} q${-f*5*B} ${-1.4*B} ${-f*7.2*B} ${-3.2*B}`} stroke="#2D9A57" strokeWidth={2.2*B} fill="none" strokeLinecap="round"/>
        <path d={`M${px-f*3.6*B} ${py+0.6*B} q${-f*5*B} ${1.2*B} ${-f*7.2*B} ${3.2*B}`} stroke="#2E5FD8" strokeWidth={1.8*B} fill="none" strokeLinecap="round"/>
        <ellipse cx={px} cy={py} rx={4.4*B} ry={3.1*B} fill="#3FA65C"/>
        <ellipse cx={px-f*0.3*B} cy={py+1*B} rx={2.4*B} ry={1.7*B} fill="#F2C744"/>
        <circle cx={px+f*3.8*B} cy={py-2.5*B} r={2.2*B} fill="#2E5FD8"/>
        <path d={`M${px+f*5.6*B} ${py-2.5*B} q${f*2.2*B} 0.3 ${f*1.4*B} 1.8`} stroke="#2A2A2A" strokeWidth={1.5*B} fill="none" strokeLinecap="round"/>
        <circle cx={px+f*4.4*B} cy={py-3*B} r={0.5*B} fill="#fff"/>
        <path d={`M${px} ${py+2.9*B} l0 ${2*B} M${px+f*1.3*B} ${py+2.9*B} l0 ${2*B}`} stroke="#C98A3A" strokeWidth={0.85*B} strokeLinecap="round"/>
      </g>
    );
    case "monkey": return ( // Banana Tree — sitting among the leaves with a snack
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobTiny} dur="3.6s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
        <path d={`M${px-f*3*B} ${py+2*B} q${-f*4*B} 0 ${-f*4*B} ${-3*B} q0 ${-2.2*B} ${f*2*B} ${-1.8*B}`} stroke="#8A5A3C" strokeWidth={1.3*B} fill="none" strokeLinecap="round"/>
        <ellipse cx={px} cy={py+1*B} rx={3.3*B} ry={2.9*B} fill="#8A5A3C"/>
        <ellipse cx={px} cy={py+1.7*B} rx={1.9*B} ry={1.8*B} fill="#E8C99B"/>
        <circle cx={px-f*1.9*B} cy={py-3.4*B} r={1*B} fill="#8A5A3C"/>
        <circle cx={px+f*2.7*B} cy={py-3.4*B} r={1*B} fill="#8A5A3C"/>
        <circle cx={px+f*0.4*B} cy={py-2.5*B} r={2.5*B} fill="#8A5A3C"/>
        <ellipse cx={px+f*0.6*B} cy={py-2*B} rx={1.6*B} ry={1.4*B} fill="#E8C99B"/>
        <circle cx={px-f*0.1*B} cy={py-2.5*B} r={0.35*B} fill="#2A2A2A"/>
        <circle cx={px+f*1.5*B} cy={py-2.5*B} r={0.35*B} fill="#2A2A2A"/>
        <path d={`M${px+f*2.5*B} ${py+0.8*B} Q${px+f*4*B} ${py+1.3*B} ${px+f*3.4*B} ${py+2.6*B}`} stroke="#F2C744" strokeWidth={1.4*B} fill="none" strokeLinecap="round"/>
      </g>
    );
    case "panda": return ( // Golden Bamboo — sitting at the base, hugging a stalk
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobTiny} dur="4s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
        <ellipse cx={px} cy={py+1*B} rx={3.6*B} ry={3*B} fill="#fff" stroke="#00000012" strokeWidth={0.5*B}/>
        <circle cx={px-f*2.6*B} cy={py-3.4*B} r={1.3*B} fill="#2A2A2A"/>
        <circle cx={px+f*2.6*B} cy={py-3.4*B} r={1.3*B} fill="#2A2A2A"/>
        <circle cx={px+f*0.3*B} cy={py-1.6*B} r={2.6*B} fill="#fff"/>
        <ellipse cx={px-f*1.1*B} cy={py-1.6*B} rx={1*B} ry={1.3*B} fill="#2A2A2A"/>
        <ellipse cx={px+f*1.5*B} cy={py-1.6*B} rx={1*B} ry={1.3*B} fill="#2A2A2A"/>
        <circle cx={px-f*1*B} cy={py-1.5*B} r={0.32*B} fill="#fff"/>
        <circle cx={px+f*1.6*B} cy={py-1.5*B} r={0.32*B} fill="#fff"/>
        <ellipse cx={px+f*0.3*B} cy={py-0.3*B} rx={0.5*B} ry={0.35*B} fill="#2A2A2A"/>
        <path d={`M${px-f*3*B} ${py+1*B} q${-f*1.6*B} ${1.6*B} 0 ${3.2*B}`} stroke="#2A2A2A" strokeWidth={1.5*B} fill="none" strokeLinecap="round"/>
        <ellipse cx={px-f*1.6*B} cy={py+3.6*B} rx={1.3*B} ry={1*B} fill="#2A2A2A"/>
        <ellipse cx={px+f*1.8*B} cy={py+3.6*B} rx={1.3*B} ry={1*B} fill="#2A2A2A"/>
      </g>
    );
    case "frog": return ( // Enchanted Tree — sitting by the toadstool ring
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobTiny} dur="3.4s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
        <ellipse cx={px-f*3*B} cy={py+1.7*B} rx={1.3*B} ry={0.9*B} fill="#6FBF6A"/>
        <ellipse cx={px+f*3*B} cy={py+1.7*B} rx={1.3*B} ry={0.9*B} fill="#6FBF6A"/>
        <ellipse cx={px} cy={py+0.4*B} rx={3.6*B} ry={2.4*B} fill="#6FBF6A"/>
        <ellipse cx={px} cy={py+1.7*B} rx={2.8*B} ry={1.3*B} fill="#C8E8AE"/>
        <circle cx={px-f*1.6*B} cy={py-1.8*B} r={1.2*B} fill="#6FBF6A"/>
        <circle cx={px+f*0.6*B} cy={py-1.8*B} r={1.2*B} fill="#6FBF6A"/>
        <circle cx={px-f*1.6*B} cy={py-2*B} r={0.5*B} fill="#2A2A2A"/>
        <circle cx={px+f*0.6*B} cy={py-2*B} r={0.5*B} fill="#2A2A2A"/>
      </g>
    );
    case "butterfly": return ( // Rainbow Tree — flutters near the canopy
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobFly} dur="2.4s" repeatCount="indefinite"/>
        <ellipse cx={px} cy={py} rx={0.7*B} ry={2.6*B} fill="#3A2A44"/>
        <ellipse cx={px-f*2.6*B} cy={py-1.6*B} rx={2.6*B} ry={2*B} fill="#FF7BA8">
          <animate attributeName="rx" values={`${2.6*B};${1.5*B};${2.6*B}`} dur="1s" repeatCount="indefinite"/>
        </ellipse>
        <ellipse cx={px+f*2.6*B} cy={py-1.6*B} rx={2.6*B} ry={2*B} fill="#7B9CFF">
          <animate attributeName="rx" values={`${2.6*B};${1.5*B};${2.6*B}`} dur="1s" repeatCount="indefinite"/>
        </ellipse>
        <ellipse cx={px-f*2.2*B} cy={py+1.3*B} rx={1.8*B} ry={1.4*B} fill="#FFD34D">
          <animate attributeName="rx" values={`${1.8*B};${1*B};${1.8*B}`} dur="1s" repeatCount="indefinite"/>
        </ellipse>
        <ellipse cx={px+f*2.2*B} cy={py+1.3*B} rx={1.8*B} ry={1.4*B} fill="#7BE0A0">
          <animate attributeName="rx" values={`${1.8*B};${1*B};${1.8*B}`} dur="1s" repeatCount="indefinite"/>
        </ellipse>
        <path d={`M${px} ${py-2.4*B} q-1 -1 -1.6 -1.6 M${px} ${py-2.4*B} q1 -1 1.6 -1.6`} stroke="#3A2A44" strokeWidth={0.5*B} fill="none"/>
      </g>
    );
    case "owl": return ( // Lightning Tree — a watchful, storm-toned owl
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobTiny} dur="4.2s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
        <ellipse cx={px-f*2.6*B} cy={py+1*B} rx={1.8*B} ry={2.6*B} fill="#4A3B5E"/>
        <ellipse cx={px+f*2.6*B} cy={py+1*B} rx={1.8*B} ry={2.6*B} fill="#4A3B5E"/>
        <ellipse cx={px} cy={py} rx={4.2*B} ry={4*B} fill="#5A4A6E"/>
        <path d={`M${px-2.2*B} ${py-3.6*B} l${-1*B} ${-2*B} l${1.8*B} ${0.6*B} Z`} fill="#5A4A6E"/>
        <path d={`M${px+2.2*B} ${py-3.6*B} l${1*B} ${-2*B} l${-1.8*B} ${0.6*B} Z`} fill="#5A4A6E"/>
        <circle cx={px} cy={py-0.8*B} r={2.6*B} fill="#7A6A94"/>
        <circle cx={px-1.1*B} cy={py-1*B} r={1.1*B} fill="#FFE9A8"/>
        <circle cx={px+1.1*B} cy={py-1*B} r={1.1*B} fill="#FFE9A8"/>
        <circle cx={px-1.1*B} cy={py-1*B} r={0.5*B} fill="#2A2A2A"/>
        <circle cx={px+1.1*B} cy={py-1*B} r={0.5*B} fill="#2A2A2A"/>
        <polygon points={`${px-0.5*B},${py-0.1*B} ${px+0.5*B},${py-0.1*B} ${px},${py+0.9*B}`} fill="#E8A24B"/>
        <path d={`M${px-1*B} ${py+3.8*B} l0 ${1.6*B} M${px+1*B} ${py+3.8*B} l0 ${1.6*B}`} stroke="#E8A24B" strokeWidth={0.9*B} strokeLinecap="round"/>
      </g>
    );
    case "squirrel": return ( // Frosted Pine — bushy tail, tucked on a branch tip
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobSmall} dur="3.2s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
        <path d={`M${px-f*2*B} ${py+1*B} q${-f*5*B} ${-1*B} ${-f*4*B} ${-6*B} q${f*0.5*B} ${-2.2*B} ${f*3*B} ${-1.6*B}`}
          stroke="#B5651D" strokeWidth={2.6*B} fill="none" strokeLinecap="round"/>
        <ellipse cx={px} cy={py+0.6*B} rx={3*B} ry={2.6*B} fill="#B5651D"/>
        <ellipse cx={px} cy={py+1.4*B} rx={1.8*B} ry={1.6*B} fill="#F0DDBB"/>
        <circle cx={px+f*3*B} cy={py-1.4*B} r={2*B} fill="#B5651D"/>
        <circle cx={px+f*3.8*B} cy={py-3*B} r={0.9*B} fill="#B5651D"/>
        <circle cx={px+f*3.7*B} cy={py-1.6*B} r={0.4*B} fill="#2A2A2A"/>
        <ellipse cx={px+f*1.4*B} cy={py+0.4*B} rx={1*B} ry={1.2*B} fill="#8A5A2A"/>
      </g>
    );
    case "fox": return ( // Copper Beech — curled up at the base, tail around its paws
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobTiny} dur="4s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
        <path d={`M${px-f*3*B} ${py+1.6*B} q${-f*5*B} ${0.6*B} ${-f*4*B} ${-3.6*B}`} stroke="#D4722A" strokeWidth={2.4*B} fill="none" strokeLinecap="round"/>
        <circle cx={px-f*7*B} cy={py-2*B} r={1.2*B} fill="#fff"/>
        <ellipse cx={px} cy={py} rx={3.6*B} ry={2.8*B} fill="#D4722A"/>
        <ellipse cx={px} cy={py+1.4*B} rx={2*B} ry={1.6*B} fill="#FBEFDD"/>
        <polygon points={`${px+f*1.8*B},${py-3.6*B} ${px+f*2.6*B},${py-5.6*B} ${px+f*3.4*B},${py-3.8*B}`} fill="#D4722A"/>
        <polygon points={`${px+f*3.4*B},${py-3.6*B} ${px+f*4.4*B},${py-5.4*B} ${px+f*4.8*B},${py-3.4*B}`} fill="#D4722A"/>
        <circle cx={px+f*3*B} cy={py-2.2*B} r={2*B} fill="#D4722A"/>
        <ellipse cx={px+f*4.6*B} cy={py-1.6*B} rx={1.1*B} ry={0.8*B} fill="#FBEFDD"/>
        <circle cx={px+f*5.3*B} cy={py-1.7*B} r={0.35*B} fill="#2A2A2A"/>
        <circle cx={px+f*3.3*B} cy={py-2.6*B} r={0.4*B} fill="#2A2A2A"/>
      </g>
    );
    case "bee": return ( // Wisteria — hovers near the drooping clusters
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobFly} dur="2.6s" repeatCount="indefinite"/>
        <ellipse cx={px-f*0.6*B} cy={py-2*B} rx={1.6*B} ry={1.1*B} fill="#EAF2FF" opacity={0.85}/>
        <ellipse cx={px+f*1.6*B} cy={py-2*B} rx={1.6*B} ry={1.1*B} fill="#EAF2FF" opacity={0.85}/>
        <ellipse cx={px} cy={py} rx={2.6*B} ry={1.8*B} fill="#2A2A2A"/>
        <ellipse cx={px} cy={py} rx={1.9*B} ry={1.5*B} fill="#F2C744"/>
        <path d={`M${px-1.5*B} ${py-1*B} l0 ${2*B} M${px} ${py-1.3*B} l0 ${2.6*B} M${px+1.5*B} ${py-1*B} l0 ${2*B}`} stroke="#2A2A2A" strokeWidth={0.8*B}/>
        <polygon points={`${px-f*2.6*B},${py} ${px-f*3.6*B},${py-0.4*B} ${px-f*3.6*B},${py+0.4*B}`} fill="#2A2A2A"/>
      </g>
    );
    case "hedgehog": return ( // Golden Ginkgo — snuffling through the fallen leaves
      <g opacity={opacity}>
        <animateTransform attributeName="transform" type="translate" values={bobTiny} dur="3.6s" repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
        {Array.from({length:9}).map((_,i)=>{
          const ang = (-160 + i*20)*Math.PI/180;
          const r1=3.2*B, r2=4.6*B;
          return <path key={i} d={`M${px+Math.cos(ang)*r1} ${py+0.6*B+Math.sin(ang)*r1*0.85} L${px+Math.cos(ang)*r2} ${py+0.6*B+Math.sin(ang)*r2*0.85}`} stroke="#6B5A4A" strokeWidth={0.8*B} strokeLinecap="round"/>;
        })}
        <ellipse cx={px} cy={py+0.6*B} rx={3.4*B} ry={2.6*B} fill="#8A7A6A"/>
        <ellipse cx={px+f*3.2*B} cy={py+1*B} rx={1.4*B} ry={1.1*B} fill="#D9C9B4"/>
        <circle cx={px+f*4*B} cy={py+1.1*B} r={0.35*B} fill="#2A2A2A"/>
        <circle cx={px+f*2.6*B} cy={py-0.2*B} r={0.4*B} fill="#2A2A2A"/>
      </g>
    );
    default: return null;
  }
}

// Darken (negative) or lighten (positive) a hex colour by pct — powers the
// tier-1 "richer colour" accents without hand-picking a palette per skin.
function shade(hex, pct) {
  try {
    const n = parseInt(hex.slice(1), 16);
    const f = c => Math.max(0, Math.min(255, Math.round(c + (pct<0 ? c*pct : (255-c)*pct))));
    const r = f((n>>16)&255), g = f((n>>8)&255), b = f(n&255);
    return `#${((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1)}`;
  } catch { return hex; }
}
const DAY_LABELS    = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const MONTH_LABELS  = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ── Achievements / badges ─────────────────────────────────────────────────────
// Each badge has a check(ctx) that returns true when earned. ctx is built once
// from the user's full history + current stats. tier sets the coin reward.
const BADGE_REWARDS = { easy:25, mid:50, hard:100 };
const BADGES = [
  { id:"first_tree",   name:"First Growth",      emoji:"🌱", tier:"easy", desc:"Complete your first learner growth session",
    check:c=>c.totalSessions>=1 },
  { id:"first_5h_day", name:"Deep Work",         emoji:"🔥", tier:"mid",  desc:"Focus 5h in a single day",
    check:c=>c.maxDaySecs>=5*3600 },
  { id:"streak_7",     name:"Week Warrior",      emoji:"📅", tier:"mid",  desc:"Hit a 7-day streak",
    check:c=>c.streak>=7 },
  { id:"streak_30",    name:"Unstoppable",       emoji:"🏆", tier:"hard", desc:"Hit a 30-day streak",
    check:c=>c.streak>=30 },
  { id:"all_subjects", name:"Well Rounded",      emoji:"🎯", tier:"mid",  desc:"Study every subject in one week",
    check:c=>c.allSubjectsThisWeek },
  { id:"trees_100",    name:"Study Century",     emoji:"💯", tier:"hard", desc:"Complete 100 focused growth sessions",
    check:c=>c.totalSessions>=100 },
  { id:"first_decor",  name:"Collector",         emoji:"🎁", tier:"easy", desc:"Earn a collection item",
    check:c=>c.decorCount>=1 },
  { id:"night_owl",    name:"Night Owl",         emoji:"🦉", tier:"easy", desc:"Finish a session after midnight",
    check:c=>c.hasNightOwl },
  { id:"early_bird",   name:"Early Bird",        emoji:"🌅", tier:"easy", desc:"Finish a session before 6am",
    check:c=>c.hasEarlyBird },
];

// Build the context object the badge checks run against.
function buildBadgeCtx({ history, streak, decorCount, subjects }) {
  const now=Date.now(),hist=cleanSessions(history,now);
  const records=personalBests(hist,now);
  let hasNightOwl = false, hasEarlyBird = false;
  hist.forEach(s=>{
    const hr = new Date(s.endTs||s.ts).getHours();
    if(hr>=0 && hr<5) hasNightOwl = true;
    if(hr>=4 && hr<6) hasEarlyBird = true;
  });
  const weekSubjects=summarize(hist,startOfStudyWeek(now),now+1).subjects;
  return {totalSessions:records.count,maxDaySecs:records.bestDay,streak,
    allSubjectsThisWeek:subjects.length>0&&subjects.every(subject=>weekSubjects[subject.id]>0),
    decorCount,hasNightOwl,hasEarlyBird};
}



// ── Helpers ───────────────────────────────────────────────────────────────────
// Keep the long-standing helper names inside App.jsx, but route all of them to
// the single Melbourne Monday 04:00 contract in studyWeek.js.

const getWeekKey = () => getStudyWeekKey();
const getPreviousCompletedWeek = getPreviousStudyWeekStart;
const getPreviousWeekKey = getPreviousStudyWeekKey;
const pad = n => String(n).padStart(2,"0");
const fmt = s => {
  const h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sec=s%60;
  return h>0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
};
const fmtMins = s => {
  const h=Math.floor(s/3600), m=Math.floor((s%3600)/60);
  return h>0 ? `${h}h ${m}m` : `${m}m`;
};
const fmtHrs = s => {
  const h = s/3600;
  return h >= 1 ? `${h.toFixed(1)}h` : `${Math.floor(s/60)}m`;
};
// Format a remaining duration (given in hours) as "Xh Ym" / "Xh" / "Ym".
const fmtRemaining = hours => {
  const mins = Math.max(0, Math.round(hours*60));
  const h = Math.floor(mins/60), m = mins%60;
  return h>0 && m>0 ? `${h}h ${m}m` : h>0 ? `${h}h` : `${m}m`;
};
const lsGet  = (k,fb) => { try{const v=localStorage.getItem(k);return v?JSON.parse(v):fb;}catch{return fb;} };
const lsSet  = (k,v)  => { try{localStorage.setItem(k,JSON.stringify(v));}catch{} };
const lsRaw  = (k,fb) => { try{return localStorage.getItem(k)||fb;}catch{return fb;} };
const lsSetR = (k,v)  => { try{localStorage.setItem(k,v);}catch{} };
const lsRemove = k    => { try{localStorage.removeItem(k);}catch{} };

// Carry forward only Lumora cache entries whose shapes match StudyGrove's.
// Firestore remains authoritative; incompatible avatar/class/session state is
// intentionally left under its old keys instead of being guessed or erased.
const migrateLumoraCache = () => {
  const compatibleKeys={
    ascendU_username:LS_USER,
    ascendu_username:LS_USER,
    ascendu_subject:LS_SUBJECT,
    ascendu_subjects:LS_SUBJECTS,
    ascendu_mode:LS_MODE,
    ascendu_coins:LS_COINS,
    ascendu_targets:LS_TARGETS,
    ascendu_badges:LS_BADGES,
  };
  try{
    Object.entries(compatibleKeys).forEach(([oldKey,newKey])=>{
      if(localStorage.getItem(newKey)==null && localStorage.getItem(oldKey)!=null){
        localStorage.setItem(newKey,localStorage.getItem(oldKey));
      }
    });
    localStorage.removeItem(LS_PASSWORD);
    localStorage.removeItem("ascendu_password");
  }catch{}
};
migrateLumoraCache();

const startOfDay   = d => { const x=new Date(d); x.setHours(0,0,0,0); return x; };
const startOfWeek  = startOfStudyWeek;

const getWeeklyRewardPlan = date => {
  const mode = getWeeklyRewardMode(date);
  if(mode==="classroom") return [
    { place:"1st", medal:"🥇", type:"background", coins:0 },
    { place:"2nd", medal:"🥈", type:"decoration", coins:0 },
    { place:"3rd", medal:"🥉", type:"coins", coins:WEEKLY_PODIUM_REWARDS[2] },
  ];
  const skinWeek = mode==="skin";
  return [
    { place:"1st", medal:"🥇", type:skinWeek?"skin":"coins", coins:skinWeek?0:WEEKLY_PODIUM_REWARDS[0] },
    { place:"2nd", medal:"🥈", type:"coins", coins:WEEKLY_PODIUM_REWARDS[1] },
    { place:"3rd", medal:"🥉", type:"coins", coins:WEEKLY_PODIUM_REWARDS[2] },
  ];
};
// Shared time-of-day palette — drives the garden ambiance so
// the world stays in sync (study at dusk → golden garden AND golden window).
function getTimeOfDay(date) {
  const hour = (date || new Date()).getHours();
  if(hour < 6)  return { name:"night", sky1:"#1d2b4a", sky2:"#33406b", sun:"#9fb4e8", sunGlow:0.20, amb:"#1c2c52", ambA:0.45, star:true };
  if(hour < 9)  return { name:"dawn",  sky1:"#ffd9a8", sky2:"#ffeccd", sun:"#ffd27a", sunGlow:0.42, amb:"#ffcaa0", ambA:0.20, star:false };
  if(hour < 17) return { name:"day",   sky1:"#bfe8ff", sky2:"#e8f8ec", sun:"#fff4c2", sunGlow:0.55, amb:"#ffffff", ambA:0.0,  star:false };
  if(hour < 20) return { name:"dusk",  sky1:"#ffb27a", sky2:"#ffe0c0", sun:"#ff9d5c", sunGlow:0.50, amb:"#ff9e5e", ambA:0.22, star:false };
  return { name:"night", sky1:"#1d2b4a", sky2:"#33406b", sun:"#9fb4e8", sunGlow:0.20, amb:"#1c2c52", ambA:0.45, star:true };
}

const startOfYear  = d => new Date(d.getFullYear(), 0, 1);

// ── Firebase helpers ──────────────────────────────────────────────────────────

async function fbSaveSession(usernameRaw, subjId, secs, skin, meta) {
  const m=meta||{};
  const subjectSegments=normalizeSessionSubjectSegments(m.subjectSegments,subjId,secs);
  const endTs=Number.isFinite(Number(m.endTs))&&Number(m.endTs)>0
    ? Number(m.endTs)
    : Date.now();
  // The session remains one history entry. Weekly totals below split its focus
  // time at Monday 04:00 if it crosses the host account's reset boundary.
  const requestedStart=Number(m.startTs);
  const sessionTs=Number.isFinite(requestedStart)&&requestedStart>0&&requestedStart<=endTs
    ? requestedStart
    : Math.max(0,endTs-Math.max(0,Number(secs)||0)*1000);
  const entry={
    subject:subjId,secs,ts:sessionTs,endTs,
    ...(subjectSegments.length?{subjectSegments}:{}),
    sessionId:m.sessionId||`legacy-${sessionTs}`,
    ...(skin&&skin!=="default"?{skin}:{}),
    ...(skin===STUDIO?{avatar:snapshotOf(m.avatar),characterStageIndex:getCharacterStageIndexForSeconds(secs)}:{}),
    startTs:sessionTs,
    ...(typeof m.pauses==="number"?{pauses:m.pauses}:{}),
    ...(typeof m.goalSecs==="number"&&m.goalSecs>0?{goalSecs:m.goalSecs}:{}),
    ...(m.mode?{mode:m.mode}:{}),
    ...(m.timerMode?{timerMode:m.timerMode}:{}),
    ...(Number.isFinite(Number(m.characterStageIndex))?{characterStageIndex:Math.max(0,Math.trunc(Number(m.characterStageIndex)))}:{}),
    ...(typeof m.characterStageName==="string"&&m.characterStageName?{characterStageName:m.characterStageName.slice(0,80)}:{}),
    ...(Number.isFinite(Number(m.completedRounds))?{completedRounds:Math.max(0,Math.trunc(Number(m.completedRounds)))}:{}),
    ...(Number.isFinite(Number(m.plannedRounds))?{plannedRounds:Math.max(1,Math.trunc(Number(m.plannedRounds)))}:{}),
    ...(Number.isFinite(Number(m.focusLengthMinutes))?{focusLengthMinutes:Math.max(1,Math.trunc(Number(m.focusLengthMinutes)))}:{}),
    ...(Number.isFinite(Number(m.breakLengthMinutes))?{breakLengthMinutes:Math.max(1,Math.trunc(Number(m.breakLengthMinutes)))}:{}),
    ...(m.taskId?{taskId:String(m.taskId).slice(0,80)}:{}),
    ...(m.taskTitle?{taskTitle:cleanTaskTitle(m.taskTitle)}:{}),
  };
  const uid=auth.currentUser?.uid;
  if(!uid || (m.ownerUid && m.ownerUid!==uid))throw new Error("Study account changed");
  if(isIOSWebView){
    const profile=lsGet(studyProfileKey(uid),null);
    if(!profile||profile.username!==canonUsername(usernameRaw))throw new Error("Study account changed");
  }
  await putStudy(uid,entry);
  return {ok:true,queued:true,uid,id:entry.sessionId};
}

async function fbSendFriendRequest(code){
  return launchCall("sendLaunchFriendRequest",{code});
}

async function fbRespondFriendRequest(currentUsernameRaw,connectionId,accept){
  const currentUsername=canonUsername(currentUsernameRaw),currentUid=auth.currentUser?.uid;
  if(!currentUid)return {ok:false,error:"Sign in again to respond."};
  try{
    await runTransaction(db,async tx=>{
      const ref=doc(db,"friend_connections",connectionId),snap=await tx.get(ref);
      if(!snap.exists())throw new Error("That request is no longer available.");
      const connection=snap.data();
      if(connection.status!=="pending"||connection.recipientUid!==currentUid)throw new Error("That request can't be changed.");
      if(!accept){tx.delete(ref);return;}
      const now=Date.now();
      tx.update(ref,{status:"accepted",acceptedAt:now,updatedAt:now});
      tx.set(doc(db,"friend_access",currentUsername,"viewers",connection.requesterUid),{
        connectionId,ownerUsername:currentUsername,viewerUid:connection.requesterUid,
        viewerUsername:connection.requesterUsername,createdAt:now,
      });
      tx.set(doc(db,"friend_access",connection.requesterUsername,"viewers",currentUid),{
        connectionId,ownerUsername:connection.requesterUsername,viewerUid:currentUid,
        viewerUsername:currentUsername,createdAt:now,
      });
    });
    return {ok:true};
  }catch(e){return {ok:false,error:e.message||"Couldn't update that request."};}
}

async function fbCancelFriendRequest(connectionId){
  const currentUid=auth.currentUser?.uid;
  if(!currentUid)return {ok:false,error:"Sign in again to cancel this request."};
  try{
    await runTransaction(db,async tx=>{
      const ref=doc(db,"friend_connections",connectionId),snap=await tx.get(ref);
      if(!snap.exists())return;
      const connection=snap.data();
      if(connection.status!=="pending"||connection.requesterUid!==currentUid)throw new Error("That request can't be cancelled.");
      tx.delete(ref);
    });
    return {ok:true};
  }catch(e){return {ok:false,error:e.message||"Couldn't cancel that request."};}
}

async function fbRemoveFriend(currentUsernameRaw,friend){
  const currentUsername=canonUsername(currentUsernameRaw),currentUid=auth.currentUser?.uid;
  if(!currentUid||!friend?.id)return {ok:false,error:"That friendship couldn't be found."};
  try{
    await runTransaction(db,async tx=>{
      const ref=doc(db,"friend_connections",friend.id),snap=await tx.get(ref);
      if(!snap.exists())return;
      const connection=snap.data();
      if(connection.status!=="accepted"||!(connection.userUids||[]).includes(currentUid))throw new Error("That friendship can't be removed.");
      const otherUsername=connection.requesterUid===currentUid?connection.recipientUsername:connection.requesterUsername;
      const otherUid=connection.requesterUid===currentUid?connection.recipientUid:connection.requesterUid;
      tx.delete(ref);
      tx.delete(doc(db,"friend_access",currentUsername,"viewers",otherUid));
      tx.delete(doc(db,"friend_access",otherUsername,"viewers",currentUid));
    });
    return {ok:true};
  }catch(e){return {ok:false,error:e.message||"Couldn't remove that friend."};}
}

// Load a leaderboard for a specific (past) week key
const GROUP_MAX_PER_USER=3;
const PRESENCE_TTL=120*1000;

async function fbLoadGroups(){
  return launchCall("getLaunchGroups");
}

async function fbLoadGroupBoard(group,view="weekly",weekKey=getWeekKey()){
  return launchCall("getLaunchGroupBoard",{groupId:group.id,view,weekKey});
}

async function loadSharedStudyStats(username){
  const target=canonUsername(username);
  const result=await fbLoadGroups();
  if(!result.ok)throw new Error(result.error);
  const sharedGroups=result.groups.filter(group=>group.members.includes(target));
  let failed=false;
  for(const group of sharedGroups){
    const board=await fbLoadGroupBoard(group,"allTime");
    const row=board.rows?.find(entry=>entry.username===target);
    if(board.ok&&row)return {totalSecs:row.totalSecs,sessions:row.sessions,periodLabel:"All time"};
    failed ||= !board.ok;
  }
  if(failed)throw new Error("Shared stats could not be loaded.");
  return null;
}

async function fbClaimPreviousWeekReward(){
  return launchCall("claimLaunchGroupReward");
}

async function fbHeartbeat(username, status="online") {
  try {
    const activeStatus=status==="studying"||status==="paused";
    await setDoc(doc(db, "presence", username), {
      username,status:activeStatus?status:"online",
      ts:Date.now()
    });
  } catch(e) {}
}
async function fbClearPresence(username) {
  try { await deleteDoc(doc(db, "presence", username)); } catch(e) {}
}
// Simple hash — not cryptographic but fine for a study app
async function simpleHash(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,"0")).join("");
}

const getRecoveryQuestion = httpsCallable(functions,"getRecoveryQuestion");
const resetUsernamePassword = httpsCallable(functions,"resetUsernamePassword");
const setRecoveryQuestion = httpsCallable(functions,"setRecoveryQuestion");

const callableError = (error, fallback) => {
  const message=String(error?.message||"").replace(/^Firebase:\s*/i,"").replace(/\s*\(functions\/[^)]+\)\.?$/i,"");
  return message||fallback;
};

const usernameAuthEmail = username => `${canonUsername(username)}@users.lumora.invalid`;
const isEmailLogin = value => String(value||"").trim().includes("@");

const directAuthError = error => {
  const code=String(error?.code||"");
  if(code.includes("invalid-credential")||code.includes("wrong-password"))return "That password isn't correct.";
  if(code.includes("too-many-requests"))return "Too many attempts. Wait a moment and try again.";
  if(code.includes("weak-password"))return "Password must be at least 6 characters.";
  if(code.includes("operation-not-allowed"))return "Lumora email/password sign-in is not enabled in Firebase.";
  if(code.includes("unauthorized-domain"))return `This site address (${window.location.hostname}) is not authorised in Firebase yet. Add it under Authentication → Settings → Authorised domains.`;
  if(code.includes("network-request-failed"))return "Couldn't reach Firebase. Check your connection and try again.";
  return `Couldn't sign in: ${code||error?.message||"unknown Firebase error"}`;
};

async function authenticateEmailDirect(email,password){
  const normalizedEmail=String(email||"").trim().toLowerCase();
  if(!normalizedEmail||normalizedEmail.length>254||!/^\S+@\S+\.\S+$/.test(normalizedEmail)){
    return {ok:false,error:"Enter a valid email address."};
  }
  try{
    await signInWithEmailAndPassword(auth,normalizedEmail,password);
  }catch(error){
    const code=String(error?.code||"");
    return {ok:false,error:emailCredentialError(code) || directAuthError(error)};
  }
  return {ok:true};
}

async function fbSendEmailPasswordReset(email){
  const normalizedEmail=String(email||"").trim().toLowerCase();
  if(!normalizedEmail||normalizedEmail.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)){
    return {ok:false,error:"Enter the email address used for this account."};
  }
  try{
    await sendPasswordResetEmail(auth,normalizedEmail);
    return {ok:true};
  }catch(error){
    const code=String(error?.code||"");
    if(code.includes("user-not-found"))return {ok:true};
    if(code.includes("operation-not-allowed"))return {ok:false,error:"Email/password sign-in is not enabled for this Firebase project."};
    return {ok:false,error:directAuthError(error)};
  }
}

async function fbSavePassword(identifier,password) {
  if (isEmailLogin(identifier)) return authenticateEmailDirect(identifier,password);
  const username=canonUsername(identifier);
  if (!/^[a-z0-9_]{2,20}$/.test(username)) return {ok:false,error:"Enter your username or email address."};
  const result=await authenticateEmailDirect(usernameAuthEmail(username),password);
  if (!result.ok) return {...result,error:result.error+" If you registered with an email address, use it to sign in."};
  return result;
}

async function fbCreateEmailAccount(email,password){
  const normalizedEmail=String(email||"").trim().toLowerCase();
  if(!normalizedEmail||normalizedEmail.length>254||!/^\S+@\S+\.\S+$/.test(normalizedEmail)){
    return {ok:false,error:"Enter a valid email address."};
  }
  try{
    await createUserWithEmailAndPassword(auth,normalizedEmail,password);
    return {ok:true};
  }catch(error){
    if(String(error?.code||"").includes("email-already-in-use")){
      return {ok:false,error:"An account with this email already exists. Choose ‘I already have an account’ to sign in."};
    }
    return {ok:false,error:directAuthError(error)};
  }
}

const socialAuthError = error => {
  const code=String(error?.code||"");
  if(code.startsWith("NATIVE_GOOGLE_")||code.startsWith("NATIVE_APPLE_"))return error.message;
  if(code.includes("popup-closed-by-user"))return "The sign-in window was closed.";
  if(code.includes("popup-blocked"))return "Your browser blocked the sign-in window. Allow pop-ups and try again.";
  if(code.includes("account-exists-with-different-credential"))return "Sign in using your existing method, then link this provider from your Lumora account settings.";
  if(code.includes("operation-not-allowed"))return "This sign-in method has not been enabled in Firebase yet.";
  return directAuthError(error);
};

async function fbSignInWithSocialProvider(kind) {
  const provider = kind==="google" ? new GoogleAuthProvider() : new OAuthProvider("apple.com");
  if(kind==="apple"){
    provider.addScope("email");
    provider.addScope("name");
  }
  try{
    // Popups keep the app on its own origin and avoid losing the credential
    // when browsers partition the Firebase redirect helper's storage.
    if(isIOSWebView){
      const credential=kind==="google"?await getIOSGoogleCredential():(await getIOSAppleSignIn()).credential;
      await signInWithCredential(auth,credential);
    }else await signInWithPopup(auth,provider,browserPopupRedirectResolver);
    return {ok:true};
  }catch(error){
    localStorage.removeItem("lumora_social_redirect_pending");
    return {ok:false,error:socialAuthError(error)};
  }
}

// Cache redirect consumption so React Strict Mode cannot consume the same
// Firebase result twice during development's mount/unmount check.
let socialRedirectResultPromise=null;
function fbGetSocialRedirectResult(){
  if(!socialRedirectResultPromise){
    socialRedirectResultPromise=getRedirectResult(auth)
      .then(async credential=>{
        localStorage.removeItem("lumora_social_redirect_pending");
        // Firebase can legitimately return null after auth state has already
        // been restored (and on ordinary reloads). That is not an auth error;
        // onAuthStateChanged is responsible for routing the restored user.
        if(!credential)return {ok:true,noRedirect:true};
        return {ok:true};
      })
      .catch(error=>{
        localStorage.removeItem("lumora_social_redirect_pending");
        console.error("Lumora social redirect sign-in failed:",error);
        return {ok:false,error:socialAuthError(error)};
      });
  }
  return socialRedirectResultPromise;
}

// Providers must be attached to the *current* Firebase user. Signing in with
// a provider from the login screen creates (or selects) a separate identity;
// it cannot safely merge that identity's data on the client.
async function fbLinkSocialProvider(kind) {
  const currentUser=auth.currentUser;
  const providerId=kind==="google"?"google.com":"apple.com";
  const providerName=kind==="google"?"Google":"Apple";
  if(!currentUser)return {ok:false,error:`Sign in again before linking ${providerName}.`};
  if(isAuthProviderLinked(currentUser.providerData,providerId)){
    return {ok:true,alreadyLinked:true};
  }
  try{
    const provider=kind==="google"?new GoogleAuthProvider():new OAuthProvider("apple.com");
    if(kind==="apple"){
      provider.addScope("email");
      provider.addScope("name");
    }
    if(isIOSWebView){
      const credential=kind==="google"?await getIOSGoogleCredential():(await getIOSAppleSignIn()).credential;
      if(auth.currentUser?.uid!==currentUser.uid)return {ok:false,error:"The signed-in account changed. Try again."};
      await linkWithCredential(currentUser,credential);
    }else await linkWithPopup(currentUser,provider,browserPopupRedirectResolver);
    return {ok:true};
  }catch(error){
    const code=String(error?.code||"");
    const collision=providerLinkCollisionMessage(providerName,code);
    if(collision)return {ok:false,error:collision};
    return {ok:false,error:socialAuthError(error)};
  }
}

async function fbLinkEmailProvider(email,password) {
  const currentUser=auth.currentUser;
  const normalizedEmail=String(email||"").trim().toLowerCase();
  if(!currentUser)return {ok:false,error:"Sign in again before adding email sign-in."};
  if(isAuthProviderLinked(currentUser.providerData,"password"))return {ok:true,alreadyLinked:true};
  if(!normalizedEmail||normalizedEmail.length>254||!/^\S+@\S+\.\S+$/.test(normalizedEmail)){
    return {ok:false,error:"Enter a valid email address."};
  }
  if(String(password||"").length<6)return {ok:false,error:"Password must be at least 6 characters."};
  try{
    await linkWithCredential(currentUser,EmailAuthProvider.credential(normalizedEmail,password));
    await currentUser.getIdToken(true);
    const username=canonUsername(localStorage.getItem(LS_USER));
    if(username){
      try{
        await updateDoc(doc(db,"usernames",username),{email:normalizedEmail});
        return {ok:true};
      }catch(error){
        console.error("Email provider linked, but the username mapping could not be refreshed:",error);
        return {ok:true,mappingWarning:true};
      }
    }
    return {ok:true};
  }catch(error){
    const code=String(error?.code||"");
    const collision=providerLinkCollisionMessage("email",code);
    if(collision)return {ok:false,error:collision};
    if(code.includes("requires-recent-login"))return {ok:false,error:"For security, sign out and sign back in before adding email sign-in."};
    return {ok:false,error:directAuthError(error)};
  }
}

async function fbClaimSocialUsername(firebaseUser, usernameRaw) {
  if(auth.currentUser?.uid!==firebaseUser.uid)return {ok:false,error:"The signed-in account changed. Try again."};
  try { return await accountRequest(firebaseUser,"claimUsername",{username:canonUsername(usernameRaw)}); }
  catch (error) { return {ok:false,error:error.message}; }
}

// Fetch the recovery question for a username (for the forgot-password flow)
async function fbGetRecoveryQuestion(username) {
  if(!AUTH_FUNCTIONS_ENABLED)return {ok:false,error:"Password recovery requires Lumora Cloud Functions, which are not enabled yet."};
  try {
    const response=await getRecoveryQuestion({username:canonUsername(username)});
    return response.data||{ok:false,error:"Recovery isn't available for this account."};
  } catch(error) {
    return {ok:false,error:callableError(error,"Something went wrong, try again")};
  }
}

// Verify the recovery answer and set a new password
async function fbResetPassword(username, answer, newPassword) {
  if(!AUTH_FUNCTIONS_ENABLED)return {ok:false,error:"Password recovery requires Lumora Cloud Functions, which are not enabled yet."};
  try {
    const response=await resetUsernamePassword({
      username:canonUsername(username),answer,newPassword,
    });
    const result=response.data||{};
    if(!result.ok||!result.customToken)return {ok:false,error:result.error||"Recovery isn't available for this account"};
    await signInWithCustomToken(auth,result.customToken);
    return {ok:true};
  } catch(error) {
    return {ok:false,error:callableError(error,"Something went wrong, try again")};
  }
}

// ── Account management (logged-in user) ──
// Read which recovery question (if any) is set on the account.
async function fbGetAccountInfo(username) {
  if(!AUTH_FUNCTIONS_ENABLED)return {ok:true,recoveryQuestion:null,recoveryAvailable:false};
  try {
    const response=await getRecoveryQuestion({username:canonUsername(username)});
    const result=response.data||{};
    return result.ok?{ok:true,recoveryQuestion:result.question||null}:result;
  } catch(error) {
    return {ok:false,error:callableError(error,"Couldn't load account")};
  }
}

// Change password: verify the current password hash first, then set the new one.
async function fbChangePassword(username, currentPassword, newPassword) {
  try {
    const activeUser=auth.currentUser;
    if(!activeUser?.email)return {ok:false,error:"Your session needs to be refreshed. Please sign in again."};
    const credential=EmailAuthProvider.credential(activeUser.email,currentPassword);
    await reauthenticateWithCredential(activeUser,credential);
    await updatePassword(activeUser,newPassword);
    return {ok:true};
  } catch(error) {
    if(String(error?.code||"").includes("invalid-credential"))return {ok:false,error:"Your current password isn't correct"};
    return {ok:false,error:"Something went wrong, try again"};
  }
}

// Set or update the recovery question + hashed answer.
async function fbSetRecovery(username, question, answer) {
  if(!AUTH_FUNCTIONS_ENABLED)return {ok:false,error:"Password recovery requires Lumora Cloud Functions, which are not enabled yet."};
  try {
    const response=await setRecoveryQuestion({username:canonUsername(username),question,answer});
    return response.data||{ok:false,error:"Something went wrong, try again"};
  } catch(error) {
    return {ok:false,error:callableError(error,"Something went wrong, try again")};
  }
}

async function fbLoadHistory(usernameRaw) {
  const username = canonUsername(usernameRaw);
  try {
    const snap = await getDoc(doc(db, "history", username));
    return snap.exists() ? (snap.data().sessions || []) : [];
  } catch(e) {
    console.error("Firebase history error:", e);
    const error=new Error("Could not load study history. The data was left unchanged.");
    error.code=e?.code||"firebase/history-read-failed";
    throw error;
  }
}

// User preferences (subjects, exams, etc.) — synced across devices
async function fbLoadPrefs(usernameRaw) {
  const username = canonUsername(usernameRaw);
  try {
    const snap = await getDoc(doc(db, "prefs", username));
    return snap.exists() ? snap.data() : null;
  } catch(e) {
    console.error("Firebase prefs load error:", e);
    const error=new Error("Could not load account preferences. Existing local and cloud settings were left unchanged.");
    error.code=e?.code||"firebase/prefs-read-failed";
    throw error;
  }
}

async function fbSavePrefs(usernameRaw, patch) {
  const username = canonUsername(usernameRaw);
  try {
    const ref = doc(db, "prefs", username);
    const ownedPatch={...patch,...(auth.currentUser?.uid?{ownerUid:auth.currentUser.uid}:{})};
    // Avatar Studio sends a complete draft. Replace its map so removed layers
    // do not reappear when the account reopens the editor.
    const mergeOptions=Object.hasOwn(patch,"avatarStudio")?{mergeFields:Object.keys(ownedPatch)}:{merge:true};
    await setDoc(ref, ownedPatch,mergeOptions);
    if(patch.activeSkin||patch.characterAvatar)window.dispatchEvent(new CustomEvent("lumora-character-updated",{detail:username}));
    return true;
  } catch(e) {
    console.error("Firebase prefs save error:", e);
    if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("lumora-cloud-save-failed"));
    return false;
  }
}

async function fbClaimMilestoneReward(usernameRaw,index) {
  return launchCall("updateLaunchWallet",{action:"milestone",index});
}

// ── Private checklist ────────────────────────────────────────────────────────
// Tasks live outside prefs so the preferences document never grows into an
// unbounded array. Firebase Auth is re-verified against the username mapping
// for every write, and Firestore rules enforce the same ownership boundary.
const taskCacheKey=username=>`studygrove_tasks_${canonUsername(username)}`;
const newTaskId=()=>`task_${genTabId().replace(/[^a-zA-Z0-9_-]/g,"").slice(0,42)}`;
const cleanTaskTitle=value=>{
  const title=String(value||"").trim().replace(/\s+/g," ");
  return title ? `${title.charAt(0).toLocaleUpperCase()}${title.slice(1)}`.slice(0,180) : "";
};
const cleanTaskSubject=value=>String(value||"").trim().slice(0,80);
const cleanTaskDueDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||""))?String(value):"";
const taskRecurrenceLabel=value=>TASK_RECURRENCE_OPTIONS.find(option=>option.value===value)?.label||"";
const taskDateKey=date=>{
  const local=new Date(date.getFullYear(),date.getMonth(),date.getDate());
  return `${local.getFullYear()}-${String(local.getMonth()+1).padStart(2,"0")}-${String(local.getDate()).padStart(2,"0")}`;
};
const taskDateFromShortcut=(value,now=new Date())=>{
  const text=String(value||"").trim().toLowerCase().replace(/\.$/,"");
  if(!text)return "";
  const date=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  if(["today","tdy","tod"].includes(text))return taskDateKey(date);
  if(["tomorrow","tmr","tomo"].includes(text)){date.setDate(date.getDate()+1);return taskDateKey(date);}
  const days=["sun","mon","tue","wed","thu","fri","sat"];
  const day=days.findIndex(name=>text===name||text===`${name}s`||text===`${name}day`);
  if(day<0)return "";
  date.setDate(date.getDate()+((day-date.getDay()+7)%7));
  return taskDateKey(date);
};
const taskRef=(username,id)=>doc(db,"tasks",canonUsername(username),"items",String(id));
const normalizeTask=(id,data={},now=Date.now())=>{
  const recurrence=normalizeTaskRecurrence(data);
  return resolveTaskOccurrence({
    id:String(id),
    title:cleanTaskTitle(data.title),
    completed:data.completed===true,
    subject:cleanTaskSubject(data.subject),
    dueDate:cleanTaskDueDate(data.dueDate),
    recurrence,
    recurring:!!recurrence,
    order:Number.isFinite(Number(data.order))?Number(data.order):Number(data.createdAtMs)||Date.now(),
    createdAtMs:Number(data.createdAtMs)||Date.now(),
    updatedAtMs:Number(data.updatedAtMs)||Number(data.createdAtMs)||Date.now(),
    completedAtMs:Number(data.completedAtMs)||0,
    recurrenceAnchor:cleanTaskDueDate(data.recurrenceAnchor),
    occurrenceDate:cleanTaskDueDate(data.occurrenceDate),
    completedOccurrence:cleanTaskDueDate(data.completedOccurrence),
  },now);
};

async function fbLoadTasks(usernameRaw,password){
  const username=canonUsername(usernameRaw);
  try{
    const {passwordHash}=await verifiedSessionHash(username,password);
    const accountSnap=await getDoc(doc(db,"usernames",username));
    if(!accountSnap.exists()||accountSnap.data().uid!==passwordHash)
      throw new Error("Your session could not be verified. Please sign in again.");
    const snap=await getDocs(query(collection(db,"tasks",username,"items"),orderBy("order","asc")));
    return {ok:true,tasks:snap.docs.map(item=>normalizeTask(item.id,item.data())).filter(item=>item.title)};
  }catch(e){
    console.error("Checklist load error:",e);
    return {ok:false,error:e.message,tasks:[]};
  }
}

async function fbCreateTask(usernameRaw,password,id,input){
  const username=canonUsername(usernameRaw),title=cleanTaskTitle(input?.title);
  if(!title)return {ok:false,error:"Add a task title first."};
  try{
    const {passwordHash}=await verifiedSessionHash(username,password);
    const now=Date.now();
    const task=normalizeTask(id,{
      title,completed:false,subject:cleanTaskSubject(input?.subject),
      dueDate:cleanTaskDueDate(input?.dueDate),recurrence:cleanTaskRecurrence(input?.recurrence),order:Number(input?.order)||now,
      createdAtMs:now,updatedAtMs:now,
    });
    await runTransaction(db,async tx=>{
      await assertVerifiedSessionTx(tx,username,passwordHash);
      tx.set(taskRef(username,id),{
        ...task,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),
      });
    });
    return {ok:true,task};
  }catch(e){console.error("Checklist create error:",e);return {ok:false,error:e.message};}
}

async function fbUpdateTask(usernameRaw,password,id,patch){
  const username=canonUsername(usernameRaw);
  try{
    const {passwordHash}=await verifiedSessionHash(username,password);
    const now=Date.now();
    return await runTransaction(db,async tx=>{
      await assertVerifiedSessionTx(tx,username,passwordHash);
      const ref=taskRef(username,id),snap=await tx.get(ref);
      if(!snap.exists())throw new Error("That task no longer exists.");
      const current=normalizeTask(id,snap.data(),now);
      const next=applyTaskOccurrencePatch(current,{
        ...(Object.prototype.hasOwnProperty.call(patch||{},"title")?{title:cleanTaskTitle(patch.title)}:{}),
        ...(Object.prototype.hasOwnProperty.call(patch||{},"subject")?{subject:cleanTaskSubject(patch.subject)}:{}),
        ...(Object.prototype.hasOwnProperty.call(patch||{},"dueDate")?{dueDate:cleanTaskDueDate(patch.dueDate)}:{}),
        ...(Object.prototype.hasOwnProperty.call(patch||{},"recurrence")?{recurrence:cleanTaskRecurrence(patch.recurrence),recurring:false}:{}),
        ...(Object.prototype.hasOwnProperty.call(patch||{},"completed")?{completed:patch.completed===true}:{}),
        expectedOccurrence:patch.expectedOccurrence,
        updatedAtMs:now,
      },now);
      if(!next.title)throw new Error("Task titles cannot be empty.");
      tx.set(ref,{
        title:next.title,completed:next.completed,subject:next.subject,dueDate:next.dueDate,recurrence:next.recurrence,recurring:next.recurring,
        order:next.order,createdAtMs:next.createdAtMs,updatedAtMs:now,
        completedAtMs:next.completedAtMs,recurrenceAnchor:next.recurrenceAnchor,
        occurrenceDate:next.occurrenceDate,completedOccurrence:next.completedOccurrence,
        updatedAt:serverTimestamp(),
        ...(next.completed?{completedAt:serverTimestamp()}:{completedAt:null}),
      },{merge:true});
      return {ok:true,task:next};
    });
  }catch(e){console.error("Checklist update error:",e);return {ok:false,error:e.message};}
}

async function fbDeleteTask(usernameRaw,password,id){
  const username=canonUsername(usernameRaw);
  try{
    const {passwordHash}=await verifiedSessionHash(username,password);
    await runTransaction(db,async tx=>{
      await assertVerifiedSessionTx(tx,username,passwordHash);
      tx.delete(taskRef(username,id));
    });
    return {ok:true};
  }catch(e){console.error("Checklist delete error:",e);return {ok:false,error:e.message};}
}

// ── Announcements + chronological community discussion ───────────────────────
// Lumora retains Firebase Authentication. Privileged announcement mutations
// verify the active Firebase uid against the username mapping inside the same
// transaction as the write, so a client-supplied author cannot impersonate
// another account or gain admin access by merely
// changing UI state. Moving to Firebase Auth would be required for identity-
// aware Firestore security rules, and is deliberately outside this feature.
const announcementMetaRef = () => doc(db,"announcementSystem","current");
const announcementRef = id => doc(db,"announcements",id);
const announcementReplyRef = (announcementId,replyId) =>
  doc(db,"announcements",announcementId,"replies",replyId);
const safeIdentityDocId = raw => encodeURIComponent(canonUsername(raw));
const announcementReactionRef = (announcementId,replyId,username) => replyId
  ? doc(db,"announcements",announcementId,"replies",replyId,"reactions",safeIdentityDocId(username))
  : doc(db,"announcements",announcementId,"reactions",safeIdentityDocId(username));

const cleanAnnouncementInput = input => {
  const title=(input?.title||"").trim().slice(0,100);
  const message=(input?.message||"").trim().slice(0,5000);
  const category=(input?.category||"").trim().slice(0,24);
  if(!title)throw new Error("Add a short announcement title.");
  if(!message)throw new Error("Add an announcement message.");
  return {title,message,category};
};
const cleanReplyMessage = raw => {
  const message=(raw||"").trim().slice(0,800);
  if(!message)throw new Error("Write a reply first.");
  return message;
};
const announcementData = snap => {
  if(!snap?.exists())return null;
  const data=snap.data()||{};
  return {
    id:snap.id,
    ...data,
    publishedAtMs:Number(data.publishedAtMs)||data.publishedAt?.toMillis?.()||0,
    createdAtMs:Number(data.createdAtMs)||data.createdAt?.toMillis?.()||0,
  };
};
async function verifiedSessionHash(usernameRaw,password){
  const username=canonUsername(usernameRaw);
  const uid=auth.currentUser?.uid;
  if(!username||!uid)throw new Error("Your session needs to be refreshed. Please sign in again.");
  return {username,passwordHash:uid};
}
async function assertVerifiedSessionTx(tx,username,passwordHash,{admin=false}={}){
  if(admin && (!ANNOUNCEMENT_ADMIN||username!==ANNOUNCEMENT_ADMIN))throw new Error("Only a configured Lumora administrator can manage announcements.");
  const accountSnap=await tx.get(doc(db,"usernames",username));
  if(!accountSnap.exists()||accountSnap.data().uid!==passwordHash)
    throw new Error("Your session could not be verified. Please sign in again.");
}
async function fbPublishAnnouncement(usernameRaw,password,input){
  const clean=cleanAnnouncementInput(input);
  const {username,passwordHash}=await verifiedSessionHash(usernameRaw,password);
  const nextRef=doc(collection(db,"announcements"));
  const metaRef=announcementMetaRef();
  const now=Date.now();
  await runTransaction(db,async tx=>{
    await assertVerifiedSessionTx(tx,username,passwordHash,{admin:true});
    const metaSnap=await tx.get(metaRef);
    const currentId=metaSnap.exists()?metaSnap.data().currentId:null;
    if(currentId){
      const currentRef=announcementRef(currentId);
      const currentSnap=await tx.get(currentRef);
      if(currentSnap.exists()&&currentSnap.data().status!=="deleted"){
        tx.set(currentRef,{
          status:"archived",archivedAt:serverTimestamp(),archivedAtMs:now,
          updatedAt:serverTimestamp(),updatedAtMs:now,
        },{merge:true});
      }
    }
    tx.set(nextRef,{
      ...clean,status:"published",authorUsername:ANNOUNCEMENT_ADMIN,
      createdAt:serverTimestamp(),createdAtMs:now,
      publishedAt:serverTimestamp(),publishedAtMs:now,
      updatedAt:serverTimestamp(),updatedAtMs:now,
      replyCount:0,reactionCounts:{},
    });
    tx.set(metaRef,{
      currentId:nextRef.id,publishedAt:serverTimestamp(),publishedAtMs:now,
      updatedBy:ANNOUNCEMENT_ADMIN,
    },{merge:true});
  });
  return nextRef.id;
}
async function fbEditAnnouncement(usernameRaw,password,id,input){
  const clean=cleanAnnouncementInput(input);
  const {username,passwordHash}=await verifiedSessionHash(usernameRaw,password);
  const ref=announcementRef(id),now=Date.now();
  await runTransaction(db,async tx=>{
    await assertVerifiedSessionTx(tx,username,passwordHash,{admin:true});
    const snap=await tx.get(ref);
    if(!snap.exists()||snap.data().status==="deleted")throw new Error("That announcement is no longer available.");
    tx.set(ref,{
      ...clean,editedAt:serverTimestamp(),editedAtMs:now,
      updatedAt:serverTimestamp(),updatedAtMs:now,updatedBy:ANNOUNCEMENT_ADMIN,
    },{merge:true});
  });
}
async function fbFindAnnouncementReplacement(excludeId){
  const snap=await getDocs(query(collection(db,"announcements"),orderBy("publishedAtMs","desc"),limit(16)));
  const match=snap.docs.find(item=>item.id!==excludeId&&item.data().status!=="deleted");
  return match?.id||null;
}
async function fbSetAnnouncementStatus(usernameRaw,password,id,nextStatus){
  const {username,passwordHash}=await verifiedSessionHash(usernameRaw,password);
  const replacementId=await fbFindAnnouncementReplacement(id);
  const ref=announcementRef(id),metaRef=announcementMetaRef(),now=Date.now();
  await runTransaction(db,async tx=>{
    await assertVerifiedSessionTx(tx,username,passwordHash,{admin:true});
    const replacementRef=replacementId?announcementRef(replacementId):null;
    const [targetSnap,metaSnap,replacementSnap]=await Promise.all([
      tx.get(ref),tx.get(metaRef),replacementRef?tx.get(replacementRef):Promise.resolve(null),
    ]);
    if(!targetSnap.exists()||targetSnap.data().status==="deleted")throw new Error("That announcement is no longer available.");
    const deleting=nextStatus==="deleted";
    const hasReplacement=!!(replacementRef&&replacementSnap?.exists()&&replacementSnap.data().status!=="deleted");
    tx.set(ref,{
      status:nextStatus,
      ...(deleting?{deletedAt:serverTimestamp(),deletedAtMs:now,deletedBy:ANNOUNCEMENT_ADMIN}:{archivedAt:serverTimestamp(),archivedAtMs:now}),
      updatedAt:serverTimestamp(),updatedAtMs:now,
    },{merge:true});
    if(metaSnap.exists()&&metaSnap.data().currentId===id){
      if(hasReplacement)
        tx.set(replacementRef,{status:"published",updatedAt:serverTimestamp(),updatedAtMs:now},{merge:true});
      tx.set(metaRef,{
        currentId:hasReplacement?replacementId:null,publishedAtMs:hasReplacement?now:0,
        updatedAt:serverTimestamp(),updatedBy:ANNOUNCEMENT_ADMIN,
      },{merge:true});
    }
  });
}
const fbArchiveAnnouncement=(username,password,id)=>fbSetAnnouncementStatus(username,password,id,"archived");
const fbDeleteAnnouncement=(username,password,id)=>fbSetAnnouncementStatus(username,password,id,"deleted");

function fbWatchCurrentAnnouncement(onValue,onError){
  let stopCurrent=()=>{};
  const stopMeta=onSnapshot(announcementMetaRef(),metaSnap=>{
    stopCurrent();
    const id=metaSnap.exists()?metaSnap.data().currentId:null;
    if(!id){onValue(null);return;}
    stopCurrent=onSnapshot(announcementRef(id),snap=>{
      const value=announcementData(snap);
      onValue(value?.status==="deleted"?null:value);
    },onError);
  },onError);
  return ()=>{stopCurrent();stopMeta();};
}
async function fbLoadAnnouncementArchive(cursor=null,batchSize=5){
  const base=[collection(db,"announcements"),orderBy("publishedAtMs","desc")];
  const q=cursor
    ? query(...base,startAfter(cursor),limit(batchSize))
    : query(...base,limit(batchSize));
  const snap=await getDocs(q);
  return {
    items:snap.docs.map(announcementData).filter(item=>item&&item.status==="archived"),
    cursor:snap.docs.at(-1)||null,
    hasMore:snap.docs.length===batchSize,
  };
}
function fbWatchAnnouncement(id,onValue,onError){
  return onSnapshot(announcementRef(id),snap=>onValue(announcementData(snap)),onError);
}
async function fbPurchaseSkin(usernameRaw,id){
  const result=await launchCall("updateLaunchWallet",{action:"purchase",type:"skin",id});
  return result.ok?{...result,skin:TREE_SHOP_CATALOGUE.find(item=>item.id===id)}:result;
}

async function fbUpgradeSkin(usernameRaw,id,expectedTier=null){
  const result=await launchCall("updateLaunchWallet",{action:"upgrade",id,expectedTier});
  return result.ok?{...result,skin:TREE_SKINS.find(item=>item.id===id)}:result;
}

async function fbPurchaseBackground(usernameRaw,id){
  return launchCall("updateLaunchWallet",{action:"purchase",type:"background",id});
}

async function fbGrantTestCoins(usernameRaw,amount=1000){
  return launchCall("updateLaunchWallet",{action:"test-grant",amount});
}

async function fbEquipBackground(usernameRaw,backgroundId){
  const username=canonUsername(usernameRaw);
  const background=BACKGROUND_CATALOGUE.find(item=>item.id===backgroundId);
  if(!background)return {ok:false,reason:"missing"};
  const prefsRef=doc(db,"prefs",username);
  try{
    return await runTransaction(db,async tx=>{
      const snap=await tx.get(prefsRef);
      const prefs=snap.exists()?snap.data():{};
      const ownedBackgrounds=normalizeOwnedBackgrounds(prefs.ownedBackgrounds);
      if(!canEquipBackground(backgroundId,ownedBackgrounds)){
        return {ok:false,reason:"locked",ownedBackgrounds};
      }
      tx.set(prefsRef,{activeBackground:backgroundId},{merge:true});
      return {ok:true,activeBackground:backgroundId,ownedBackgrounds,background};
    });
  }catch(e){
    console.error("Background equip error:",e);
    return {ok:false,reason:"network",error:e.message};
  }
}

async function fbAwardBadges(){
  const result=await launchCall("updateLaunchWallet",{action:"badges",timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
  return result.ok?{...result,newlyEarned:BADGES.filter(badge=>result.newlyEarned.includes(badge.id))}:result;
}

// ── Admin operations ──────────────────────────────────────────────────────────
// The console is shown only after roles/{uid}.admin is verified. Firestore
// rules remain authoritative for each protected write, and actions are logged
// to `adminLog/{admin}` for a lightweight audit trail.
async function fbAdminLog(admin, action, target, detail) {
  try {
    const ref = doc(db, "adminLog", admin);
    const snap = await getDoc(ref);
    const entry = { ts: Date.now(), action, target: target||"", detail: detail||"" };
    if (snap.exists()) await updateDoc(ref, { entries: [...(snap.data().entries||[]), entry].slice(-500) });
    else await setDoc(ref, { entries: [entry] });
  } catch(e) { console.error("adminLog error:", e); }
}

// Read a full snapshot of any user (for the lookup panel).
async function fbAdminInspect(username) {
  try {
    const uname = canonUsername(username);
    const [uSnap, prefs, hist] = await Promise.all([
      getDoc(doc(db, "usernames", uname)),
      fbLoadPrefs(uname),
      fbLoadHistory(uname),
    ]);
    if (!uSnap.exists()) return { ok:false, error:"No such user" };
    const sessions = Array.isArray(hist) ? hist : [];
    const totalSecs = sessions.reduce((a,s)=>a+(s.secs||0), 0);
    return { ok:true, username:uname,
      coins: (prefs && typeof prefs.coins==="number") ? prefs.coins : 0,
      sessions: sessions.length, totalSecs,
      hasRecovery: null,
    };
  } catch(e) { return { ok:false, error:"Lookup failed" }; }
}

// Set a user's coin balance directly (syncs their prefs).
async function fbAdminSetUserCoins(admin, username, coins) {
  const uname = canonUsername(username);
  const uSnap = await getDoc(doc(db, "usernames", uname));
  if (!uSnap.exists()) return { ok:false, error:"No such user" };
  const saved=await fbSavePrefs(uname, { coins });
  if(!saved)return {ok:false,error:"Coin balance could not be saved. No success was recorded."};
  fbAdminLog(admin, "setCoins", uname, String(coins));
  return { ok:true };
}

// Apply a signed seconds/sessions/subjects delta to one leaderboard doc.
// Clamps at zero and prunes the user's row entirely if they end up at 0s —
// so an over-correction can never leave negative or ghost entries.
async function fbBoardApplyDelta(ref, username, dSecs, dSessions, dSubjects) {
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    if(!snap.exists()&&dSecs<=0&&dSessions<=0)return;
    const previous=snap.data()?.[username]||{totalSecs:0,sessions:0,subjects:{}};
    const row={
      totalSecs:Math.max(0,(previous.totalSecs||0)+dSecs),
      sessions:Math.max(0,(previous.sessions||0)+dSessions),
      subjects:{...(previous.subjects||{})},
    };
    for(const [sid,ds] of Object.entries(dSubjects||{})){
      const total=Math.max(0,(row.subjects[sid]||0)+ds);
      if(total>0)row.subjects[sid]=total;else delete row.subjects[sid];
    }
    if(snap.exists())tx.update(ref,new FieldPath(username),row.totalSecs||row.sessions?row:deleteField());
    else tx.set(ref,{[username]:row});
  });
}

// Rebuild one canonical leaderboard row from history. This is used inside
// session-edit transactions so history remains the source of truth even when
// an old board still contains casing/Unicode variants of the same username.
function boardWithHistoryRow(data, username, row) {
  const next={...(data||{})};
  for(const key of Object.keys(next)){
    if(canonUsername(key)===username)delete next[key];
  }
  if(row&&(row.totalSecs||row.sessions))next[username]=row;
  return next;
}

// Self-service: a person reduces their OWN over-recorded session (left the
// stopwatch running by accident, etc). REDUCE ONLY — enforced here server-
// side too, never trusting the client, since allowing an increase would be a
// trivial coins/leaderboard exploit. Scoped to the last SESSION_EDIT_WINDOW_
// DAYS so this stays a quick self-correction, not a tool to rewrite already-
// settled leaderboard weeks (the same reasoning myLearners caps how many
// manual driving-log entries a learner can add — self-reported corrections
// need a limit or the log stops meaning anything). Reusing fbBoardApplyDelta
// keeps this on the exact same leaderboard-sync path the admin tools use.
const SESSION_EDIT_WINDOW_DAYS = 7;

async function fbUserEditSession(usernameRaw,ts,requestedSecs) {
  return launchCall("editLaunchSession",{ts,secs:Math.max(0,Math.round(requestedSecs))});
}

// Grant or remove study time by writing/removing a synthetic history session,
// AND propagate the same delta into the weekly + all-time leaderboard docs.
// The boards are pre-aggregated at session-save time, so history edits alone
// silently desync them — this keeps every derived surface (streaks, garden,
// badges, boards) telling the same story. Negative corrections trim the newest
// sessions first and route each trimmed chunk to the week it was earned in.
async function fbAdminAdjustTime(admin, username, minutes, subjId, forDate) {
  const uname = canonUsername(username);
  const hRef = doc(db, "history", uname);
  const hSnap = await getDoc(hRef);
  let sessions = hSnap.exists() ? (hSnap.data().sessions||[]) : [];
  const secs = Math.round(minutes*60);

  const deltas=new Map();

  if (secs >= 0) {
    // Noon in the shared Melbourne study day keeps a dated correction in
    // the intended day, regardless of the administrator's local timezone.
    let ts=Date.now();
    if(forDate){
      const [y,m,d]=forDate.split("-").map(Number);
      const date=Date.UTC(y,m-1,d);
      if(Number.isFinite(date))ts=Math.min(+startOfStudyDay(date)+12*3600000,Date.now());
    }
    const added={subject:subjId||"admin",secs,ts,admin:true,aggregationVersion:2};
    sessions=[...sessions,added].slice(-2000);
    addSessionContributionDelta(deltas,null,added);
  } else {
    // remove |secs| worth from the newest sessions, tracking exactly which
    // week + subject each removed chunk belonged to
    let toRemove = -secs;
    const kept = [];
    for (let i=sessions.length-1; i>=0; i--) {
      const s = sessions[i];
      if (toRemove<=0) { kept.unshift(s); continue; }
      if (s.secs <= toRemove) {
        toRemove -= s.secs;
        addSessionContributionDelta(deltas,s,null);
      } else {
        const reduced=sessionWithAdjustedDuration(s,s.secs-toRemove);
        kept.unshift(reduced);
        addSessionContributionDelta(deltas,s,reduced);
        toRemove=0;
      }
    }
    sessions = kept;
  }
  await setDoc(hRef, { sessions });

  // Propagate exactly the changed contribution to every touched board.
  for(const [key,delta] of deltas){
    const ref=key==="all"?doc(db,"leaderboard_alltime","data"):doc(db,"leaderboard_weekly",key);
    if(delta.totalSecs||delta.sessions||Object.keys(delta.subjects).length){
      await fbBoardApplyDelta(ref,uname,delta.totalSecs,delta.sessions,delta.subjects);
    }
  }
  const weeks=[...deltas.keys()].filter(key=>key!=="all");
  fbAdminLog(admin,"adjustTime",uname,`${minutes}min${forDate?` (dated ${forDate})`:""} · boards: ${weeks.join(",")||"none"}`);
  return {ok:true,weeks};
}

// Wipe a user's session history (resets streak, garden, stats). Destructive.
// Also removes them from every weekly board their sessions touched + the
// all-time board, so no phantom standings survive the wipe.
// Merge a stray case-variant identity (e.g. "Daisy") into the canonical
// lowercase account (e.g. "daisy"). This exists because usernames were, for
// a period, keyed by whatever case was typed at login for `history`/`prefs`/
// leaderboards — only the `users` auth doc was ever properly lowercased —
// so one real person could accidentally fork their sessions, coins, skins,
// and enhancements across two different-cased documents. handleLogin now
// canonicalizes on every future login, but existing forks need a one-time
// merge. Refuses to run unless source/target are case-variants of the SAME
// name, so it can never accidentally combine two different people.
// Scans `history` + `prefs` for any doc whose canonicalized key matches
// `target` but whose exact key differs — i.e. every stray variant of one
// person's identity, found by what it CANONICALIZES to rather than by
// asking an admin to reproduce an exact byte sequence. This matters because
// exact-match lookup is fragile for accented names: even copy-pasting a
// name can carry a different Unicode normalization than whatever's actually
// stored as the Firestore key, depending on the browser/OS in between.
async function fbFindStrayVariants(target) {
  const found = new Set();
  for (const col of ["history", "prefs"]) {
    const snap = await getDocs(collection(db, col));
    snap.forEach(d => { if (d.id !== target && canonUsername(d.id) === target) found.add(d.id); });
  }
  return [...found];
}

async function fbAdminMergeIdentity(admin, sourceRaw, targetRaw) {
  const target = canonUsername(targetRaw);
  const tSnap = await getDoc(doc(db, "usernames", target));
  if (!tSnap.exists()) return { ok:false, error:`No canonical account "${target}" exists` };

  let source = (sourceRaw||"").trim();
  let autoDetected = false;
  if (source) {
    // Safety guard: whatever was typed/pasted must at least CANONICALIZE to
    // the same target, or this could merge two genuinely different people.
    if (canonUsername(source) !== target) return { ok:false, error:"Source and target must be the same name in different casing" };
    if (source === target) {
      source = ""; // typed value IS the canonical key already — nothing distinct to reference, try auto-detect
    } else {
      // Does that exact string actually exist as a doc? If not, the typed/
      // pasted value carries a different Unicode form than what's really
      // stored — fall through to auto-discovery rather than silently no-op.
      const [sh, sp] = await Promise.all([getDoc(doc(db,"history",source)), getDoc(doc(db,"prefs",source))]);
      if (!sh.exists() && !sp.exists()) source = "";
    }
  }
  if (!source) {
    const candidates = await fbFindStrayVariants(target);
    if (candidates.length === 0) return { ok:false, error:`No stray variant of "${target}" found — nothing to merge` };
    if (candidates.length > 1) return { ok:false, error:`Found ${candidates.length} variants — be specific: ${candidates.join(", ")}` };
    source = candidates[0];
    autoDetected = true;
  }

  // ── History: concatenate real sessions from both, then dedupe on the tiny
  // chance the same navigator wrote the exact same session twice ──
  const [srcH, tgtH] = await Promise.all([getDoc(doc(db,"history",source)), getDoc(doc(db,"history",target))]);
  const srcSessions = srcH.exists() ? (srcH.data().sessions||[]) : [];
  const tgtSessions = tgtH.exists() ? (tgtH.data().sessions||[]) : [];
  if (srcSessions.length===0 && !srcH.exists()) {
    // still might have prefs to merge even with no history — keep going
  }
  const seen = new Set();
  const merged = [...tgtSessions, ...srcSessions]
    .sort((a,b)=>a.ts-b.ts)
    .filter(s => { const k = `${s.ts}|${s.secs}|${s.subject}`; if(seen.has(k)) return false; seen.add(k); return true; })
    .slice(-2000);
  await setDoc(doc(db,"history",target), { sessions: merged });
  if (srcH.exists()) await deleteDoc(doc(db,"history",source));

  // ── Prefs: combine conservatively — never discard earned progress ──
  const [srcP, tgtP] = await Promise.all([getDoc(doc(db,"prefs",source)), getDoc(doc(db,"prefs",target))]);
  if (srcP.exists()) {
    const sp = srcP.data(), tp = tgtP.exists() ? tgtP.data() : {};
    const mergedEnh = { ...(sp.enhancements||{}) };
    for (const [sk,t] of Object.entries(tp.enhancements||{})) mergedEnh[sk] = Math.max(mergedEnh[sk]||0, t);
    const unionArr = (a=[],b=[]) => [...new Set([...(a||[]),...(b||[])])];
    const unionById = (a=[],b=[]) => { const m=new Map(); [...(a||[]),...(b||[])].forEach(x=>m.set(x.id,x)); return [...m.values()]; };
    // Legacy assessments predate stable IDs. Keying those records by their
    // original name/date/subject keeps every old countdown during an account
    // merge instead of collapsing all id-less records into one Map entry.
    const unionAssessments = (a=[],b=[]) => {
      const m=new Map();
      [...(a||[]),...(b||[])].forEach((x,i)=>{
        const key=x?.id||`legacy:${x?.name||""}|${x?.date||""}|${x?.subject||""}|${i}`;
        m.set(key,x);
      });
      return [...m.values()];
    };
    const mergedOwnedBackgrounds=normalizeOwnedBackgrounds(unionArr(sp.ownedBackgrounds,tp.ownedBackgrounds));
    const preferredBackground=normalizeBackgroundId(tp.activeBackground||sp.activeBackground);
    const mergedPrefs = {
      ...sp, ...tp, // target's simple/single-value fields (activeSkin, theme, etc.) win by default
      coins: (sp.coins||0) + (tp.coins||0),
      ownedSkins: unionArr(sp.ownedSkins, tp.ownedSkins),
      ownedBackgrounds: mergedOwnedBackgrounds,
      activeBackground: canEquipBackground(preferredBackground,mergedOwnedBackgrounds)
        ? preferredBackground:DEFAULT_BACKGROUND_ID,
      enhancements: mergedEnh,
      subjects: unionById(sp.subjects, tp.subjects).length ? unionById(sp.subjects, tp.subjects) : (tp.subjects||sp.subjects),
      exams: unionAssessments(sp.exams, tp.exams),
      badges: unionById(sp.badges, tp.badges),
      decorations: unionArr(sp.decorations, tp.decorations),
      targets: { ...(sp.targets||{}), ...(tp.targets||{}) }, // target's per-subject value wins on conflict
    };
    await setDoc(doc(db,"prefs",target), mergedPrefs);
    await deleteDoc(doc(db,"prefs",source));
  }

  // ── Leaderboards: recompute target's row from the MERGED history for every
  // week the stray identity touched (not delta arithmetic on old numbers —
  // this guarantees the history-total === board-total invariant regardless
  // of whatever drift existed before) ──
  const rows=historyContributionRows(merged);
  const weeks=[...new Set([...historyContributionRows(srcSessions).keys(),...historyContributionRows(tgtSessions).keys()])].filter(key=>key!=="all");
  for(const key of [...weeks,"all"]){
    const ref=key==="all"?doc(db,"leaderboard_alltime","data"):doc(db,"leaderboard_weekly",key);
    const row=rows.get(key);
    const snap=await getDoc(ref);
    if(snap.exists())await updateDoc(ref,new FieldPath(source),deleteField(),new FieldPath(target),row||deleteField());
    else if(row)await setDoc(ref,{[target]:row},{merge:true});
  }

  fbAdminLog(admin, "mergeIdentity", target, `merged "${source}"${autoDetected?" (auto-detected)":""} → "${target}" · ${merged.length} sessions · ${weeks.length} weeks`);
  return { ok:true, source, autoDetected, sessions: merged.length, weeks: weeks.length, coinsGained: srcP.exists() ? (srcP.data().coins||0) : 0 };
}

// Admin-only: edit or delete ANY specific session for ANY user, in either
// direction, at any age — including sessions the admin previously added via
// "Adjust study time" (e.g. fixing a fat-fingered correction). Deliberately
// more permissive than the self-service My Sessions tool, which is reduce-
// only and time-windowed for good reason on a person's own account — an
// admin fixing a real mistake needs full control, not those guardrails.
//
// Coins only move for genuine, user-recorded sessions (s.admin is falsy).
// Synthetic admin-added sessions never granted coins in the first place —
// that's deliberately what "Set coins" is for, kept separate — so editing
// one shouldn't suddenly start touching currency as a side effect; that
// would be a surprising, inconsistent rule depending on which tool made it.
const ADMIN_SESSION_MAX_SECS = MAX_SESSION_SECONDS;

async function fbAdminEditSession(admin, usernameRaw, sessionTs, requestedSecs) {
  const username = canonUsername(usernameRaw);
  const newSecs = Math.max(0, Math.round(requestedSecs));
  if (newSecs > ADMIN_SESSION_MAX_SECS) return { ok:false, error:`That's over ${ADMIN_SESSION_MAX_SECS/3600}h for one session — double check the value` };
  const hRef = doc(db, "history", username);
  if (newSecs > 0 && newSecs < 60) return { ok:false, error:"Reduce to at least 1 minute, or remove the session entirely" };
  try{
    const result=await runTransaction(db,async tx=>{
      const hSnap=await tx.get(hRef);
      if(!hSnap.exists())return {ok:false,error:"No session history found"};
      const sessions=hSnap.data().sessions||[];
      const idx=sessions.findIndex(s=>s.ts===sessionTs);
      if(idx===-1)return {ok:false,error:"Session not found — it may have already been edited"};
      const s=sessions[idx];
      if(newSecs===s.secs)return {ok:false,error:"No change"};

      const updated=sessionWithAdjustedDuration(s,newSecs);
      if(updated)updated.editedBy=admin;
      const next=[...sessions];
      if(updated)next[idx]=updated;
      else next.splice(idx,1);
      const boardKeys=[...new Set([...sessionContributionRows(s).keys(),...sessionContributionRows(updated).keys(),"all"])];
      const boardRefs=boardKeys.map(key=>key==="all"?doc(db,"leaderboard_alltime","data"):doc(db,"leaderboard_weekly",key));
      const rows=historyContributionRows(next);
      const prefsRef=doc(db,"prefs",username);
      const [prefsSnap,...boardSnapshots]=await Promise.all([tx.get(prefsRef),...boardRefs.map(ref=>tx.get(ref))]);
      const coinsDelta=s.admin?0:(Math.floor(newSecs/60)-Math.floor(s.secs/60))*COINS_PER_MIN;
      const prefs=prefsSnap.exists()?prefsSnap.data():{};
      const currentCoins=typeof prefs.coins==="number"?prefs.coins:0;
      const coinBalance=Math.max(0,currentCoins+coinsDelta);

      tx.set(hRef,{sessions:next});
      boardRefs.forEach((ref,index)=>tx.set(ref,boardWithHistoryRow(boardSnapshots[index].data(),username,rows.get(boardKeys[index]))));
      if(!s.admin&&coinsDelta!==0)tx.set(prefsRef,{coins:coinBalance},{merge:true});
      return {ok:true,removed:newSecs===0,newSecs,coinsDelta,newCoinBalance:s.admin?null:coinBalance,wasAdminSession:!!s.admin,oldSecs:s.secs};
    });
    if(result.ok)fbAdminLog(admin,"editSession",username,`${result.oldSecs}s → ${newSecs}s${result.wasAdminSession?" (was an admin entry)":""}`);
    return result;
  }catch(e){console.error("Admin session edit error:",e);return {ok:false,error:"Couldn't save that edit — try again"};}
}

// Rebuilds a user's ENTIRE leaderboard footprint (every week they've ever
// touched, plus all-time) directly from their history — the established
// source of truth throughout this app. Exists to repair damage from the
// stale-weekKey bug (a page that stayed open across a week boundary could
// silently write sessions to the wrong week's board while history stayed
// correct) and any other drift, whatever caused it. Unlike a delta-based
// correction, this doesn't trust the board's current numbers AT ALL — it
// scans for every week the board currently has a row for this user (which
// catches phantom rows from a wrong-week write too) and either overwrites
// it with the true value computed from history, or deletes it if history
// says they had nothing that week.
async function fbAdminResyncLeaderboard(admin, usernameRaw) {
  const username = canonUsername(usernameRaw);
  const hSnap = await getDoc(doc(db, "history", username));
  const sessions = hSnap.exists() ? (hSnap.data().sessions||[]) : [];

  const rows=historyContributionRows(sessions);
  const correctWeeks=Object.fromEntries([...rows].filter(([key])=>key!=="all"));

  // Weeks that currently have ANY row for this user — including phantom ones
  // from a wrong-week write that history says shouldn't exist at all
  const wSnap = await getDocs(collection(db, "leaderboard_weekly"));
  const weeklySnapshots = new Map(wSnap.docs.map(snap=>[snap.id,snap]));
  const existingWeeksWithRow = [];
  wSnap.forEach(d => { if (d.data()[username]) existingWeeksWithRow.push(d.id); });

  const weeksToFix = [...new Set([...Object.keys(correctWeeks), ...existingWeeksWithRow])];
  let fixed = 0, removed = 0;
  for (const wk of weeksToFix) {
    const ref = doc(db, "leaderboard_weekly", wk);
    const snap = weeklySnapshots.get(wk);
    const data = snap ? { ...snap.data() } : {};
    const correct = correctWeeks[wk];
    const before = JSON.stringify(data[username]||null);
    const hadRow = !!data[username];
    if (correct) { data[username] = correct; fixed++; }
    else { delete data[username]; if (hadRow) removed++; }
    if (JSON.stringify(data[username]||null) !== before) {
      if(correct)await setDoc(ref,{[username]:correct},{mergeFields:[new FieldPath(username)]});
      else if(snap)await updateDoc(ref,new FieldPath(username),deleteField());
    }
  }

  // All-time: same principle, one document
  const aRef = doc(db, "leaderboard_alltime", "data");
  const aSnap = await getDoc(aRef);
  const aData = aSnap.exists() ? { ...aSnap.data() } : {};
  const correctAllTime=rows.get("all")||{totalSecs:0,sessions:0,subjects:{}};
  if (correctAllTime.totalSecs > 0) aData[username] = correctAllTime; else delete aData[username];
  if(correctAllTime.totalSecs>0)await setDoc(aRef,{[username]:correctAllTime},{mergeFields:[new FieldPath(username)]});
  else if(aSnap.exists())await updateDoc(aRef,new FieldPath(username),deleteField());

  fbAdminLog(admin, "resyncLeaderboard", username, `${fixed} weeks corrected, ${removed} phantom rows removed`);
  return { ok:true, weeksChecked: weeksToFix.length, weeksFixed: fixed, phantomRowsRemoved: removed, trueTotalSecs: correctAllTime.totalSecs };
}

async function fbAdminResetHistory(admin, username) {
  const uname = canonUsername(username);
  const uSnap = await getDoc(doc(db, "usernames", uname));
  if (!uSnap.exists()) return { ok:false, error:"No such user" };
  const hSnap = await getDoc(doc(db, "history", uname));
  const sessions = hSnap.exists() ? (hSnap.data().sessions||[]) : [];
  const weeks=[...historyContributionRows(sessions).keys()].filter(key=>key!=="all");
  await setDoc(doc(db, "history", uname), { sessions: [] });
  const scrub = async ref => {
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data()[uname]) {
      await updateDoc(ref,new FieldPath(uname),deleteField());
    }
  };
  for (const wk of weeks) await scrub(doc(db, "leaderboard_weekly", wk));
  await scrub(doc(db, "leaderboard_alltime", "data"));
  fbAdminLog(admin, "resetHistory", uname, `boards scrubbed: ${weeks.length} weeks`);
  return { ok:true };
}

// ── AnimatedNumber ────────────────────────────────────────────────────────────
// Smoothly tweens between values (rAF, ease-out cubic) so coin balances and
// Horizontal-scroll rows (filter chips, subject pills, …) are unreachable on
// desktop with a plain mouse wheel — only trackpads send a horizontal delta
// natively. This hook gives two independent ways in: (1) vertical wheel
// input is translated to horizontal scroll, normalized for deltaMode since
// a lot of Windows mice report tiny "line" units (~3) that would barely
// move the row even though the math is right; and (2) click-and-drag
// panning, which doesn't depend on wheel behavior at all — so it still
// works if a particular mouse/browser combination sends odd deltas. Also
// tracks whether either edge still has more content, so callers can show a
// fade hint. `wheel` must be attached as a native (non-passive) listener —
// React's synthetic onWheel is passive by default, so preventDefault() would
// silently no-op there.
function useHScroll(contentKey="") {
  const ref = useRef(null);
  const [edge, setEdge] = useState({ atStart:true, atEnd:true });
  const scrollBy = useCallback((amount) => {
    const el = ref.current;
    if(!el) return;
    el.scrollBy({ left:amount, behavior:"smooth" });
  }, []);
  useEffect(() => {
    const el = ref.current;
    if(!el) return;
    const update = () => {
      setEdge({
        atStart: el.scrollLeft <= 2,
        atEnd: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2,
      });
    };
    const onWheel = (e) => {
      if(el.scrollWidth <= el.clientWidth) return; // nothing to scroll
      if(Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // already a horizontal gesture — let the browser handle it
      e.preventDefault();
      // deltaMode: 0 = pixels, 1 = lines (~3 per notch on many Windows
      // setups — imperceptible if used raw), 2 = pages.
      const unit = e.deltaMode === 1 ? 22 : e.deltaMode === 2 ? el.clientWidth*0.9 : 1;
      el.scrollLeft += e.deltaY * unit;
    };
    // Click-and-drag panning. Only counts as a "drag" past a small
    // threshold, so ordinary clicks on the chips/pills inside still work —
    // we swallow the click that follows a real drag so it doesn't also
    // fire whatever button happened to be under the cursor on release.
    let dragging = false, moved = false, startX = 0, startScroll = 0;
    const onDown = (e) => {
      if(e.button!==0 || el.scrollWidth <= el.clientWidth) return;
      // Leave native scrollbar arrows and thumb dragging to the browser.
      const bounds=el.getBoundingClientRect();
      if(e.clientY>=bounds.top+el.clientTop+el.clientHeight || e.clientX>=bounds.left+el.clientLeft+el.clientWidth)return;
      dragging = true; moved = false;
      startX = e.clientX; startScroll = el.scrollLeft;
    };
    const onMove = (e) => {
      if(!dragging) return;
      const dx = e.clientX - startX;
      if(Math.abs(dx) > 3){ moved = true; el.style.cursor = "grabbing"; }
      el.scrollLeft = startScroll - dx;
    };
    const onUp = () => { dragging = false; el.style.cursor = "grab"; };
    const onClickCapture = (e) => { if(moved){ e.stopPropagation(); e.preventDefault(); moved = false; } };

    // Subject presets are loaded from Firestore after the first render. The old
    // version measured the initial two pills only, then never noticed that the
    // row had become wider. Resize + mutation observers keep the edge state in
    // sync whenever subjects, labels or buttons change.
    let resizeObserver = null;
    let mutationObserver = null;
    const observeChildren = () => {
      if(!resizeObserver) return;
      Array.from(el.children).forEach(child=>resizeObserver.observe(child));
    };
    if(typeof ResizeObserver !== "undefined"){
      resizeObserver = new ResizeObserver(update);
      resizeObserver.observe(el);
      observeChildren();
    }
    if(typeof MutationObserver !== "undefined"){
      mutationObserver = new MutationObserver(()=>{ observeChildren(); update(); });
      mutationObserver.observe(el,{childList:true,subtree:true,characterData:true});
    }

    update();
    const raf = requestAnimationFrame(update);
    el.addEventListener("wheel", onWheel, { passive:false });
    el.addEventListener("scroll", update, { passive:true });
    el.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    el.addEventListener("click", onClickCapture, true);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("scroll", update);
      el.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      el.removeEventListener("click", onClickCapture, true);
      window.removeEventListener("resize", update);
    };
  }, [contentKey]);
  return [ref, edge, scrollBy];
}

function AnimatedNumber({ value, prefix="", suffix="", duration=550 }) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef(null);
  useEffect(()=>{
    const from = fromRef.current;
    if (from === value) return;
    if (document.documentElement.getAttribute("data-animation-disabled")==="true") {
      fromRef.current = value; setDisplay(value); return;
    }
    const start = performance.now();
    cancelAnimationFrame(rafRef.current);
    const step = now => {
      const t = Math.min(1, (now-start)/duration);
      const eased = 1 - Math.pow(1-t, 3);
      const v = Math.round(from + (value-from)*eased);
      setDisplay(v);
      if (t < 1) rafRef.current = requestAnimationFrame(step);
      else fromRef.current = value;
    };
    rafRef.current = requestAnimationFrame(step);
    return ()=>cancelAnimationFrame(rafRef.current);
  },[value,duration]);
  return <span>{prefix}{display}{suffix}</span>;
}

// ── Flagship premium skin details ────────────────────────────────────────────
// One lightweight SVG layer is reused by the focus tree, shop previews and the
// permanent garden. `layer="back"` draws ambience behind the canopy while the
// front layer draws the tier-specific ornaments. All coordinates scale from the
// tree's existing canopy radius, so the premium skins keep the same footprint.
const sgDiamondPath = (x,y,rx,ry) => `M${x} ${y-ry} L${x+rx} ${y} L${x} ${y+ry} L${x-rx} ${y} Z`;
const sgStarPath = (x,y,r) => `M${x} ${y-r} L${x+r*0.28} ${y-r*0.28} L${x+r} ${y} L${x+r*0.28} ${y+r*0.28} L${x} ${y+r} L${x-r*0.28} ${y+r*0.28} L${x-r} ${y} L${x-r*0.28} ${y-r*0.28} Z`;

function LionDanceTreeDetails({cx,baseY,canopyY,r,tier=0,paused=false,layer="front",seed=0}){
  const t=Math.max(1,Math.min(3,Number(tier)||1)), animated=!paused, sw=Math.max(.65,r*.05);
  const pulse=(dur,begin="0s")=>animated?<animate attributeName="opacity" values="0;0;.9;.25;0" keyTimes="0;.65;.7;.82;1" dur={dur} begin={begin} repeatCount="indefinite"/>:null;
  if(layer==="back") return <g pointerEvents="none">
    <ellipse cx={cx} cy={canopyY+r*.08} rx={r*1.38} ry={r*1.06} fill="#F3A13C" opacity=".13"/>
    <ellipse cx={cx} cy={baseY+r*.03} rx={r*1.12} ry={r*.27} fill="#6E2730" opacity=".95"/>
    <ellipse cx={cx} cy={baseY-r*.01} rx={r*.98} ry={r*.2} fill="#B9363F" stroke="#E7BE53" strokeWidth={sw*.7}/>
    {t>=2&&[-1,1].map(side=><g key={side}>
      <path d={`M${cx+side*r*.48} ${baseY-r*.08} L${cx+side*r*.38} ${baseY-r*.98}`} stroke="#7A4328" strokeWidth={r*.13} strokeLinecap="round"/>
      <path d={`M${cx+side*r*.48} ${baseY-r*.1} L${cx+side*r*.38} ${baseY-r*.98}`} stroke="#D43D43" strokeWidth={r*.065} strokeDasharray={`${r*.12} ${r*.07}`}/>
      <rect x={cx+side*r*.58-r*.12} y={baseY-r*.28} width={r*.24} height={r*.17} rx={r*.035} fill="#C89B48" stroke="#F0D278" strokeWidth={sw*.5}/>
    </g>)}
    {t>=3&&<>
      {[-1,1].map((side,i)=><g key={`fc${side}`} transform={`translate(${cx+side*r*1.12},${canopyY-r*.7}) rotate(${side*8})`}>
        <path d={`M0 0 q${side*r*.1} ${r*.3} 0 ${r*.72}`} stroke="#E8BC4C" strokeWidth={sw*.7} fill="none"/>
        {Array.from({length:5}).map((_,j)=><rect key={j} x={side*(j%2?r*.025:-r*.075)} y={r*(.08+j*.12)} width={r*.1} height={r*.16} rx={r*.02} fill={j%2?"#D53B3E":"#B92835"} stroke="#F2CA5C" strokeWidth={sw*.28}/>)}
        <g opacity="0">{pulse(`${8+i*1.3}s`,`${-2-i}s`)}
          {[[0,0],[.16,-.08],[-.15,-.03]].map(([dx,dy],j)=><path key={j} d={sgStarPath(dx*r,(.7+dy)*r,r*(.08+j*.015))} fill={j?"#F4C957":"#FFF0B0"}/>)}
          <circle cy={r*.72} r={r*.18} fill="#E9E2D0" opacity=".22"/>
        </g>
      </g>)}
      <path d={`M${cx-r*1.02} ${baseY} Q${cx} ${baseY-r*.42} ${cx+r*1.02} ${baseY}`} fill="none" stroke="#F0CD70" strokeWidth={sw*.65} strokeDasharray={`${r*.12} ${r*.09}`}/>
    </>}
  </g>;
  return <g pointerEvents="none">
    <g className="sg-lion-idle" style={{transformOrigin:`${cx}px ${baseY}px`}}>
      {/* Broad Southern lion-dance forehead; the face replaces the canopy. */}
      <path d={`M${cx-r*.94} ${canopyY+r*.25} Q${cx-r*.98} ${canopyY-r*.48} ${cx-r*.44} ${canopyY-r*.78} Q${cx} ${canopyY-r*1.08} ${cx+r*.44} ${canopyY-r*.78} Q${cx+r*.98} ${canopyY-r*.48} ${cx+r*.94} ${canopyY+r*.25} Q${cx} ${canopyY+r*.7} ${cx-r*.94} ${canopyY+r*.25} Z`} fill="#B92F3B" stroke="#6D2630" strokeWidth={sw*1.2}/>
      <path d={`M${cx-r*.72} ${canopyY-r*.42} Q${cx} ${canopyY-r*.95} ${cx+r*.72} ${canopyY-r*.42} L${cx+r*.54} ${canopyY-r*.06} Q${cx} ${canopyY-r*.43} ${cx-r*.54} ${canopyY-r*.06} Z`} fill="#F1D083" stroke="#D7A93A" strokeWidth={sw*.7}/>
      <path d={`M${cx-r*.56} ${canopyY-r*.51} Q${cx-r*.31} ${canopyY-r*.72} ${cx-r*.07} ${canopyY-r*.48} M${cx+r*.56} ${canopyY-r*.51} Q${cx+r*.31} ${canopyY-r*.72} ${cx+r*.07} ${canopyY-r*.48}`} fill="none" stroke="#206D59" strokeWidth={r*.1} strokeLinecap="round"/>
      <g transform={`translate(${cx},${canopyY-r*.7})`}><path d={sgDiamondPath(0,0,r*.18,r*.22)} fill="#76B99A" stroke="#F7E4A0" strokeWidth={sw*.7}/><circle r={r*.07} fill="#FFF3C0"/></g>
      {[-1,1].map(side=><g key={`eye${side}`} transform={`translate(${cx+side*r*.38},${canopyY-r*.16})`}>
        <circle r={r*.27} fill="#F6E8C5" stroke="#E1B64B" strokeWidth={sw*1.15}/><circle r={r*.17} fill="#FFFFFF"/>
        <g className="sg-lion-blink" style={{transformOrigin:"center"}}><circle cx={side*r*.025} r={r*.085} fill="#202C2B"/><circle cx={side*r*.052} cy={-r*.035} r={r*.025} fill="#fff"/></g>
        <path d={`M${-side*r*.22} ${-r*.21} Q0 ${-r*.37} ${side*r*.22} ${-r*.18}`} fill="none" stroke="#F0CB65" strokeWidth={r*.075} strokeLinecap="round"/>
      </g>)}
      <path d={`M${cx-r*.26} ${canopyY+r*.12} Q${cx} ${canopyY-r*.02} ${cx+r*.26} ${canopyY+r*.12} Q${cx} ${canopyY+r*.34} ${cx-r*.26} ${canopyY+r*.12} Z`} fill="#D99A52" stroke="#73352F" strokeWidth={sw*.75}/>
      <circle cx={cx-r*.1} cy={canopyY+r*.13} r={r*.03} fill="#6D302C"/><circle cx={cx+r*.1} cy={canopyY+r*.13} r={r*.03} fill="#6D302C"/>
      <path d={`M${cx-r*.58} ${canopyY+r*.27} Q${cx} ${canopyY+r*.58} ${cx+r*.58} ${canopyY+r*.27} Q${cx} ${canopyY+r*.82} ${cx-r*.58} ${canopyY+r*.27} Z`} fill="#F4E7C8" stroke="#7D2930" strokeWidth={sw}/>
      <path d={`M${cx-r*.38} ${canopyY+r*.39} Q${cx} ${canopyY+r*.56} ${cx+r*.38} ${canopyY+r*.39}`} fill="none" stroke="#D94346" strokeWidth={r*.09} strokeLinecap="round"/>
      {[-.78,-.63,.63,.78].map((dx,i)=><circle key={dx} cx={cx+dx*r} cy={canopyY+r*(.2+(i%2)*.16)} r={r*.13} fill="#F3E6C8" stroke="#D9B762" strokeWidth={sw*.45}/>)}
      <path d={`M${cx-r*.14} ${canopyY+r*.7} Q${cx-r*.22} ${baseY-r*.65} ${cx-r*.2} ${baseY-r*.08} M${cx+r*.14} ${canopyY+r*.7} Q${cx+r*.22} ${baseY-r*.65} ${cx+r*.2} ${baseY-r*.08}`} stroke="#704329" strokeWidth={r*.14} fill="none" strokeLinecap="round"/>
      {t>=2&&<>
        {[-1,1].map((side,i)=><g key={`lan${side}`} className="sg-lion-sway" style={{transformOrigin:`${cx+side*r*.73}px ${canopyY+r*.15}px`,animationDelay:`${i*.7}s`}}><path d={`M${cx+side*r*.73} ${canopyY+r*.08} v${r*.24}`} stroke="#E5B749" strokeWidth={sw*.65}/><rect x={cx+side*r*.73-r*.1} y={canopyY+r*.3} width={r*.2} height={r*.25} rx={r*.05} fill="#D43A42" stroke="#F0CD69" strokeWidth={sw*.45}/><path d={`M${cx+side*r*.73} ${canopyY+r*.55} v${r*.2}`} stroke="#E6B84A" strokeWidth={sw*.55}/></g>)}
        <circle cx={cx} cy={baseY-r*.08} r={r*.18} fill="#A92D36" stroke="#E7C060" strokeWidth={sw*.8}/><circle cx={cx} cy={baseY-r*.08} r={r*.09} fill="#F1D386"/>
      </>}
      {t>=3&&[-.82,-.4,.43,.83].map((dx,i)=><path key={i} d={sgStarPath(cx+dx*r,canopyY+r*(-.8+(i%2)*1.25),r*.055)} fill="#F8D66B" opacity=".75"/>)}
    </g>
  </g>;
}

function LightningTreeDetails({cx,baseY,canopyY,r,trunkH,tier=0,paused=false,layer="front",seed=0}){
  const t=Math.max(1,Math.min(3,Number(tier)||1)), animated=!paused, sw=Math.max(.6,r*.047);
  if(layer==="back") return <g pointerEvents="none">
    <ellipse cx={cx} cy={canopyY} rx={r*1.32} ry={r*.95} fill="#5C63C9" opacity=".12"/>
    <ellipse cx={cx} cy={baseY+r*.02} rx={r*(.85+t*.1)} ry={r*(.2+t*.025)} fill="#6BBFFF" opacity=".16" stroke="#8DD8FF" strokeWidth={sw*.5}/>
    {t>=2&&[[-.68,-.5],[.55,-.62],[.12,-.92]].map(([dx,dy],i)=><g key={i} transform={`translate(${cx+dx*r},${canopyY+dy*r})`}><ellipse rx={r*.34} ry={r*.16} fill={i%2?"#444B86":"#373D72"}/><circle cx={-r*.14} cy={-r*.07} r={r*.13} fill="#535A96"/><circle cx={r*.12} cy={-r*.08} r={r*.15} fill="#4B528D"/></g>)}
    {t>=3&&<path d={`M${cx-r*1.05} ${canopyY-r*.45} l${r*.22} ${r*.22} l${-r*.16} ${r*.3} M${cx+r*.95} ${canopyY-r*.55} l${-r*.18} ${r*.25} l${r*.13} ${r*.24}`} stroke="#D7F4FF" strokeWidth={sw} fill="none" opacity=".7" className={animated?"sg-storm-arc":""}/>}
  </g>;
  return <g pointerEvents="none">
    <path d={`M${cx-r*.16} ${baseY} Q${cx-r*.35} ${baseY-trunkH*.35} ${cx-r*.06} ${baseY-trunkH*.56} Q${cx+r*.28} ${baseY-trunkH*.76} ${cx+r*.08} ${baseY-trunkH}`} stroke="#24263A" strokeWidth={r*.3} fill="none" strokeLinecap="round"/>
    <path d={`M${cx-r*.02} ${baseY-r*.04} l${r*.11} -${r*.35} l-${r*.12} -${r*.22} l${r*.13} -${r*.36}`} stroke="#70C9FF" strokeWidth={sw*1.15} fill="none" strokeLinecap="round" className={animated?"sg-energy-pulse":""}/>
    <circle cx={cx+r*.02} cy={baseY-trunkH*.52} r={r*(.1+t*.018)} fill="#9CE1FF" stroke="#E8FAFF" strokeWidth={sw*.65} opacity=".9"/>
    {[-.7,-.36,.34,.72].map((dx,i)=><path key={i} d={`M${cx+dx*r} ${baseY} Q${cx+dx*r*.55} ${baseY-r*.18} ${cx+dx*r*.42} ${baseY-r*.38}`} stroke={i%2?"#6673E7":"#69C8FF"} strokeWidth={sw*(.7+(i%2)*.2)} fill="none" opacity=".82"/>)}
    {t>=2&&<>
      {[-.78,.78].map((dx,i)=><g key={dx} transform={`translate(${cx+dx*r},${baseY-r*.04})`}><path d={sgDiamondPath(0,-r*.13,r*.12,r*.2)} fill="#4B527B" stroke="#8998D7" strokeWidth={sw*.55}/><path d={`M${-r*.04} -${r*.2} l${r*.08} ${r*.08} l-${r*.07} ${r*.09}`} stroke="#9ADFFF" strokeWidth={sw*.6} fill="none"/></g>)}
      {[[-.88,-.62],[.82,-.46],[.16,-1.02]].map(([dx,dy],i)=><circle key={i} cx={cx+dx*r} cy={canopyY+dy*r} r={r*(.055+i*.008)} fill="#A7E5FF" opacity=".85" className={animated?"sg-storm-orb":""} style={{animationDelay:`${-i*1.2}s`}}/>)}
    </>}
    {t>=3&&<>
      {[-.52,0,.52].map((dx,i)=><path key={i} d={sgDiamondPath(cx+dx*r,canopyY-r*(.9+(i%2)*.17),r*.09,r*.16)} fill="#8CA5FF" stroke="#DDF7FF" strokeWidth={sw*.45} className={animated?"sg-storm-float":""} style={{animationDelay:`${-i*.8}s`}}/>)}
      <circle cx={cx} cy={baseY-r*.03} r={r*.7} fill="none" stroke="#8397ED" strokeWidth={sw*.6} strokeDasharray={`${r*.1} ${r*.09}`} opacity=".65"/>
    </>}
  </g>;
}

function ClassicTreeDetails({skinId,cx,baseY,canopyY,r,tier=0}){
  if(!["cherry","autumn","copperbeech"].includes(skinId))return null;
  if(skinId==="cherry")return <g pointerEvents="none">
    <ellipse cx={cx} cy={baseY+r*.01} rx={r*.72} ry={r*.16} fill="#F4CFD9" opacity=".3"/>
    {[-.7,-.36,.34,.7].map((dx,i)=><g key={i} transform={`translate(${cx+dx*r},${canopyY-r*(.25+(i%2)*.22)})`}><circle r={r*.075} fill="#FFF2F6"/><circle r={r*.025} fill="#D76D92"/></g>)}
    {tier>=2&&<path d={`M${cx-r*.9} ${baseY} Q${cx} ${baseY-r*.28} ${cx+r*.9} ${baseY}`} fill="none" stroke="#D7B9B1" strokeWidth={r*.08} strokeDasharray={`${r*.12} ${r*.08}`}/>}
  </g>;
  if(skinId==="autumn")return <g pointerEvents="none">
    <path d={`M${cx-r*.7} ${baseY} Q${cx} ${baseY-r*.25} ${cx+r*.7} ${baseY}`} fill="#C88643" opacity=".22"/>
    {[[-.62,-.35,"#F2B84B"],[.58,-.28,"#B94B31"],[-.08,-.78,"#E77A32"]].map(([dx,dy,fill],i)=><path key={i} d={`M${cx+dx*r} ${canopyY+dy*r} q${r*.1} -${r*.1} ${r*.2} 0 q-${r*.1} ${r*.16} -${r*.2} 0`} fill={fill}/>)}
    {tier>=2&&<g><ellipse cx={cx-r*.6} cy={baseY} rx={r*.2} ry={r*.06} fill="#D9913E"/><ellipse cx={cx+r*.52} cy={baseY} rx={r*.25} ry={r*.07} fill="#C76635"/></g>}
  </g>;
  return <g pointerEvents="none">
    <path d={`M${cx-r*.75} ${baseY} Q${cx} ${baseY-r*.3} ${cx+r*.75} ${baseY}`} fill="#8D5938" opacity=".2"/>
    {[-.55,-.18,.2,.57].map((dx,i)=><path key={i} d={sgDiamondPath(cx+dx*r,canopyY-r*(.32+(i%2)*.35),r*.07,r*.12)} fill={i%2?"#D89643":"#F0BC64"} opacity=".9"/>)}
    {tier>=2&&<path d={`M${cx-r*.55} ${baseY-r*.03} Q${cx-r*.2} ${baseY-r*.4} ${cx-r*.12} ${baseY-r*.72}`} stroke="#A86A39" strokeWidth={r*.055} fill="none"/>}
  </g>;
}

// A static finishing pass shared by previews and planted groves. It gives the
// full catalogue the same soft, layered collectible material language without
// adding animation timelines or per-tree filters.
function CollectibleTreeFinish({skinId,shape,cx,baseY,canopyY,r,canopyColor,trunkColor}){
  const food=["muffin","cupcake","cake"].includes(shape);
  const sparse=["palm","banana","bamboo"].includes(shape);
  const ground=skinId==="lightning"?"#6675A8":skinId==="frostedpine"?"#CFE8E3":shade(canopyColor,-.08);
  if(food)return <g pointerEvents="none">
    <ellipse cx={cx-r*.2} cy={canopyY-r*.58} rx={r*.13} ry={r*.07} fill="#fff" opacity=".28"/>
    <path d={`M${cx-r*.52} ${baseY-r*.08} Q${cx} ${baseY+r*.03} ${cx+r*.52} ${baseY-r*.08}`} stroke="#fff" strokeWidth={Math.max(.55,r*.035)} fill="none" opacity=".22"/>
  </g>;
  return <g pointerEvents="none">
    <ellipse cx={cx} cy={baseY+r*.025} rx={r*(sparse ? .7 : .88)} ry={r*.16} fill={ground} opacity=".2"/>
    {!sparse&&<>
      <ellipse cx={cx} cy={canopyY+r*.22} rx={r*.72} ry={r*.25} fill={shade(canopyColor,-.3)} opacity=".12"/>
      <ellipse cx={cx-r*.32} cy={canopyY-r*.48} rx={r*.25} ry={r*.13} fill="#fff" opacity=".16" transform={`rotate(-24 ${cx-r*.32} ${canopyY-r*.48})`}/>
      {[[-.62,-.2],[.58,-.36],[.12,-.77]].map(([dx,dy],i)=><path key={i}
        d={sgDiamondPath(cx+dx*r,canopyY+dy*r,r*.038,r*.075)} fill={i===1?shade(canopyColor,.32):shade(canopyColor,-.2)} opacity=".55" transform={`rotate(${i%2?28:-28} ${cx+dx*r} ${canopyY+dy*r})`}/>)}
    </>}
    {!food&&<path d={`M${cx-r*.08} ${baseY-r*.05} Q${cx-r*.03} ${baseY-r*.42} ${cx+r*.04} ${baseY-r*.72}`} stroke={shade(trunkColor,.35)} strokeWidth={Math.max(.5,r*.035)} fill="none" opacity=".36" strokeLinecap="round"/>}
  </g>;
}

// Small theme-specific finishing details shared by the hero/shop tree and every
// planted grove. These stay static at base level; tiers add only a few coherent
// props so small garden trees remain readable rather than becoming cluttered.
function TreeThemeDetails({skinId,shape,cx,baseY,canopyY,r,tier=0}){
  const sw=Math.max(.5,r*.035);
  if(["neon","galaxy","enchanted","moonlit","starlight","celestial","rainbow","lightning",
    "moontree","dragontree","kingsoak","diamondtree","liontree","cherry","autumn","copperbeech"].includes(skinId))return null;
  if(skinId==="default")return <g pointerEvents="none">
    {tier>=1&&[-.42,.46].map((dx,i)=><g key={dx} transform={`translate(${cx+dx*r},${baseY-r*(.04+i*.02)})`}>
      <ellipse cy={r*.045} rx={r*.075} ry={r*.095} fill="#8A5D33"/>
      <path d={`M${-r*.07} ${-r*.035} Q0 ${-r*.1} ${r*.07} ${-r*.035}`} fill="#5F7E3F"/>
    </g>)}
    {tier>=2&&<path d={`M${cx-r*.7} ${baseY-r*.02} Q${cx-r*.46} ${baseY-r*.18} ${cx-r*.2} ${baseY-r*.12}`} fill="none" stroke="#B18A59" strokeWidth={sw} opacity=".75"/>}
  </g>;
  if(skinId==="pine")return <g pointerEvents="none">
    {tier>=1&&[-.56,.52].map((dx,i)=><g key={dx} transform={`translate(${cx+dx*r},${baseY-r*.04}) rotate(${i?28:-24})`}>
      <ellipse rx={r*.075} ry={r*.12} fill="#76522F"/><path d={`M${-r*.045} ${-r*.08} l${r*.09} ${r*.04} M${-r*.05} 0 l${r*.1} ${r*.04}`} stroke="#A98253" strokeWidth={sw}/>
    </g>)}
  </g>;
  if(shape==="blossom")return <g pointerEvents="none">
    <path d={`M${cx-r*.72} ${canopyY-r*.05} Q${cx-r*.26} ${canopyY+r*.15} ${cx+r*.58} ${canopyY-r*.42}`} fill="none" stroke="#8D5448" strokeWidth={r*.075} opacity=".7" strokeLinecap="round"/>
    {tier>=1&&[[-.72,-.08],[.54,-.48],[.1,-.62]].map(([dx,dy],i)=><g key={i} transform={`translate(${cx+dx*r},${canopyY+dy*r})`}>
      {[0,72,144,216,288].map(angle=><ellipse key={angle} cx="0" cy={-r*.07} rx={r*.035} ry={r*.07} fill="#FFF0F6" transform={`rotate(${angle})`}/>)}
      <circle r={r*.025} fill="#E8A847"/>
    </g>)}
    {tier>=2&&<ellipse cx={cx+r*.55} cy={baseY} rx={r*.25} ry={r*.06} fill="#F6C9D8" opacity=".55"/>}
  </g>;
  if(shape==="pine")return <g pointerEvents="none">
    {[-.54,.5].map((dx,i)=><g key={dx} transform={`translate(${cx+dx*r},${baseY-r*.03}) rotate(${i?22:-24})`}>
      <ellipse rx={r*.065} ry={r*.11} fill={skinId==="frostedpine"?"#D8E9E5":"#76522F"}/>
      <path d={`M${-r*.04} ${-r*.07} l${r*.08} ${r*.035} M${-r*.045} 0 l${r*.09} ${r*.035}`} stroke={skinId==="frostedpine"?"#FFFFFF":"#A98253"} strokeWidth={sw}/>
    </g>)}
    {skinId==="frostedpine"&&tier>=2&&<path d={`M${cx-r*.7} ${baseY} Q${cx} ${baseY-r*.16} ${cx+r*.72} ${baseY}`} fill="#EDF8F6" opacity=".72"/>}
  </g>;
  if(shape==="maple")return <g pointerEvents="none">
    {[[-.62,"#C94E38"],[-.24,"#E68A3B"],[.38,skinId==="ginkgo"?"#F2C953":"#AF3F32"],[.66,"#E0A53C"]].map(([dx,fill],i)=>
      <path key={i} d={`M${cx+dx*r} ${baseY-r*.02} q${r*.08} -${r*.1} ${r*.16} 0 q-${r*.08} ${r*.14} -${r*.16} 0`} fill={fill} opacity={tier>=2?.95:.72}/>)}
    {tier>=2&&<path d={`M${cx-r*.72} ${baseY+r*.01} Q${cx} ${baseY-r*.18} ${cx+r*.74} ${baseY+r*.01}`} fill={skinId==="ginkgo"?"#E6BC42":"#BA5438"} opacity=".18"/>}
  </g>;
  if(shape==="willow"&&skinId==="wisteria")return <g pointerEvents="none">
    {tier>=1&&[-.68,.66].map(dx=><g key={dx} transform={`translate(${cx+dx*r},${baseY-r*.03})`}>
      {[0,1,2].map(i=><circle key={i} cx={(i-1)*r*.045} cy={-i*r*.035} r={r*.045} fill={i%2?"#C7ADEE":"#A98BDD"}/>)}
    </g>)}
  </g>;
  if(shape==="bamboo")return <g pointerEvents="none">
    {[-.58,.55].map((dx,i)=><ellipse key={dx} cx={cx+dx*r} cy={baseY} rx={r*(.18+i*.03)} ry={r*.07} fill={i?"#A7A99A":"#C3BCA8"}/>)}
    {tier>=2&&<path d={`M${cx-r*.72} ${baseY-r*.02} q${r*.18} -${r*.16} ${r*.34} 0`} stroke="#7FAE52" strokeWidth={sw*1.2} fill="none"/>}
  </g>;
  if(shape==="banana")return <g pointerEvents="none">
    {tier>=1&&<path d={`M${cx-r*.7} ${baseY} Q${cx-r*.5} ${baseY-r*.2} ${cx-r*.2} ${baseY-r*.08}`} fill="#78994E" opacity=".42"/>}
    {tier>=2&&<path d={`M${cx+r*.42} ${baseY-r*.02} q${r*.12} -${r*.1} ${r*.24} 0 q-${r*.12} ${r*.12} -${r*.24} 0`} fill="#E1B43C"/>}
  </g>;
  if(shape==="palm")return <g pointerEvents="none">
    {tier>=1&&[-.58,.62].map((dx,i)=><circle key={dx} cx={cx+dx*r} cy={baseY-r*(.02+i*.02)} r={r*.09} fill={i?"#80603D":"#94704A"}/>)}
    {tier>=2&&<path d={`M${cx-r*.82} ${baseY} Q${cx-r*.56} ${baseY-r*.17} ${cx-r*.28} ${baseY-r*.08}`} fill="#D8C389" opacity=".55"/>}
  </g>;
  if(["muffin","cupcake","cake"].includes(shape))return <g pointerEvents="none">
    <ellipse cx={cx} cy={baseY+r*.01} rx={r*.72} ry={r*.12} fill="#F7F1E8" stroke="#D8C9B7" strokeWidth={sw} opacity=".88"/>
    {tier>=2&&[-.62,.6].map((dx,i)=><circle key={dx} cx={cx+dx*r} cy={baseY-r*(.02+i*.02)} r={r*.035} fill={i?"#E7A9BA":"#9B80C7"}/>)}
    {tier>=3&&<path d={sgStarPath(cx+r*.72,canopyY-r*.46,r*.065)} fill="#F0C95D"/>}
  </g>;
  return null;
}

function WillowCrown({cx,baseY,canopyY,r,canopyColor,trunkColor,opacity=1,pond=true}){
  const deep=shade(canopyColor,-.28), light=shade(canopyColor,.25), sw=Math.max(.7,r*.045);
  const sprays=[-1,-.72,-.42,-.12,.18,.48,.78,1];
  return <g opacity={opacity} pointerEvents="none">
    {/* A broad arched frame and visible boughs keep the silhouette botanical. */}
    <path d={`M${cx-r*.1} ${baseY-r*.08} Q${cx-r*.38} ${canopyY+r*.32} ${cx-r*.08} ${canopyY-r*.35} Q${cx+r*.34} ${canopyY-r*.72} ${cx+r*.7} ${canopyY-r*.18}`}
      stroke={trunkColor} strokeWidth={r*.22} fill="none" strokeLinecap="round"/>
    <path d={`M${cx-r*.05} ${canopyY-r*.28} Q${cx-r*.5} ${canopyY-r*.58} ${cx-r*.82} ${canopyY-r*.18} M${cx+r*.04} ${canopyY-r*.42} Q${cx+r*.45} ${canopyY-r*.62} ${cx+r*.76} ${canopyY-r*.24}`}
      stroke={shade(trunkColor,-.12)} strokeWidth={r*.1} fill="none" strokeLinecap="round"/>
    <ellipse cx={cx} cy={canopyY-r*.48} rx={r*1.08} ry={r*.58} fill={canopyColor} opacity=".78"/>
    <ellipse cx={cx-r*.35} cy={canopyY-r*.68} rx={r*.58} ry={r*.36} fill={light} opacity=".48"/>
    <ellipse cx={cx+r*.42} cy={canopyY-r*.58} rx={r*.54} ry={r*.34} fill={deep} opacity=".28"/>
    {sprays.map((m,i)=>{
      const sx=cx+m*r*.82, sy=canopyY-r*(.4+(i%3)*.1), len=r*(.82+(i%4)*.12);
      return <g key={m}>
        <path d={`M${sx} ${sy} Q${sx+m*r*.08} ${sy+len*.48} ${sx-m*r*.035} ${sy+len}`} stroke={deep} strokeWidth={sw*.55} fill="none" strokeLinecap="round"/>
        {[.22,.42,.62,.82].map((p,j)=><g key={p}>
          <ellipse cx={sx+(j%2?1:-1)*r*.065} cy={sy+len*p} rx={r*.085} ry={r*.035} fill={j%2?light:canopyColor} transform={`rotate(${j%2?32:-32} ${sx} ${sy+len*p})`}/>
          <ellipse cx={sx+(j%2?-1:1)*r*.055} cy={sy+len*(p+.07)} rx={r*.075} ry={r*.03} fill={deep} opacity=".72" transform={`rotate(${j%2?-28:28} ${sx} ${sy+len*(p+.07)})`}/>
        </g>)}
      </g>;
    })}
    {pond&&<g>
      <ellipse cx={cx+r*.48} cy={baseY-r*.01} rx={r*.58} ry={r*.17} fill="#91C9C1" opacity=".9"/>
      <ellipse cx={cx+r*.5} cy={baseY-r*.035} rx={r*.43} ry={r*.1} fill="#BDE3D6" opacity=".82"/>
      {[.02,.38,.78].map((p,i)=><ellipse key={p} cx={cx+r*(.12+p)} cy={baseY+r*(.02-(i%2)*.035)} rx={r*.13} ry={r*.075} fill={i%2?"#C8C8B8":"#A9B3A7"}/>)}
      {[[-.62,"#DDEDAA"],[-.45,"#EEF6CE"]].map(([dx,fill])=><circle key={dx} cx={cx+dx*r} cy={baseY-r*.08} r={r*.055} fill={fill}/>)}
    </g>}
  </g>;
}

function FlagshipTreeDetails({ theme, cx, baseY, canopyY, r, trunkH, tier=0, paused=false, layer="front", seed=0 }) {
  if(!theme || r<=0) return null;
  const sw = Math.max(0.65, r*0.052);
  const animated = !paused;
  const t = Math.max(0, Math.min(3, tier||0));
  const pulse = (dur="4s", begin="0s") => animated
    ? <animate attributeName="opacity" values="0.35;0.95;0.35" dur={dur} begin={begin} repeatCount="indefinite"/>
    : null;
  const bob = (amount, dur="4s", begin="0s") => animated
    ? <animateTransform attributeName="transform" type="translate" values={`0 0; 0 ${-amount}; 0 0`} dur={dur} begin={begin} repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
    : null;

  if(layer==="back") {
    if(theme==="moon") return (
      <g pointerEvents="none">
        <ellipse cx={cx} cy={canopyY+r*0.18} rx={r*1.34} ry={r*1.08} fill="#A9D8FF" opacity="0.16">
          {animated && <animate attributeName="opacity" values="0.10;0.22;0.10" dur="5s" repeatCount="indefinite"/>}
        </ellipse>
        {t>=3 && <>
          <g opacity="0.92">
            <circle cx={cx-r*0.12} cy={canopyY-r*0.12} r={r*1.02} fill="#EAF5FF"/>
            <circle cx={cx+r*0.25} cy={canopyY-r*0.22} r={r*0.92} fill="#A9D8FF" opacity="0.96"/>
            <circle cx={cx-r*0.12} cy={canopyY-r*0.12} r={r*1.18} fill="#DCEEFF" opacity="0.13">
              {animated && <animate attributeName="opacity" values="0.08;0.20;0.08" dur="5.5s" repeatCount="indefinite"/>}
            </circle>
          </g>
          {[-0.55,0,0.55].map((dx,i)=><path key={i} d={`M${cx+dx*r*0.7} ${canopyY-r*1.55} L${cx+dx*r*0.35+r*0.22} ${baseY-r*0.1}`} stroke="#D9ECFF" strokeWidth={r*0.18} opacity={0.09} strokeLinecap="round"/>)}
        </>}
      </g>
    );
    if(theme==="dragon") return (
      <g pointerEvents="none">
        <ellipse cx={cx} cy={canopyY+r*0.18} rx={r*1.34} ry={r*1.04} fill="#F4A340" opacity="0.13">
          {animated && <animate attributeName="opacity" values="0.08;0.18;0.08" dur="4.8s" repeatCount="indefinite"/>}
        </ellipse>
        {t>=3 && <ellipse cx={cx} cy={baseY+r*0.02} rx={r*1.18} ry={r*0.28} fill="#F4C45E" opacity="0.16"/>}
      </g>
    );
    if(theme==="lion") return (
      <g pointerEvents="none">
        {/* Warm festival glow and embroidered ground rug. */}
        <ellipse cx={cx} cy={canopyY+r*0.08} rx={r*1.38} ry={r*1.08} fill="#F29A38" opacity="0.14">
          {animated&&<animate attributeName="opacity" values="0.09;0.19;0.09" dur="4.6s" repeatCount="indefinite"/>}
        </ellipse>
        <ellipse cx={cx} cy={baseY+r*0.035} rx={r*1.25} ry={r*0.31} fill="#7F1F2A" opacity="0.9"/>
        <ellipse cx={cx} cy={baseY-r*0.015} rx={r*1.08} ry={r*0.235} fill="#C83A3F" stroke="#EBC75D" strokeWidth={sw*0.8}/>
        <path d={`M${cx-r*0.86} ${baseY-r*0.02} Q${cx} ${baseY-r*0.32} ${cx+r*0.86} ${baseY-r*0.02}`}
          stroke="#F2D477" strokeWidth={sw*0.55} fill="none" opacity="0.78"/>

        {t>=2 && [-1,1].map((side,i)=><g key={`lionpost${side}`}>
          <path d={`M${cx+side*r*1.02} ${baseY-r*0.02} V${canopyY-r*0.72}`} stroke="#7A4328" strokeWidth={sw*1.05}/>
          <circle cx={cx+side*r*1.02} cy={canopyY-r*0.78} r={r*0.07} fill="#E8B84B"/>
          <path d={`M${cx+side*r*1.02} ${canopyY-r*0.65} h${side*r*0.34} v${r*0.48} h${-side*r*0.34} Z`}
            fill="#A92735" stroke="#EBC75D" strokeWidth={sw*0.5}/>
          <circle cx={cx+side*r*1.18} cy={canopyY-r*0.4} r={r*0.055} fill="#F2D477" opacity="0.9"/>
        </g>)}

        {t>=3 && <g>
          {/* Radiant medallion: a compact festival sun behind the lion. */}
          <circle cx={cx} cy={canopyY-r*0.08} r={r*1.13} fill="#F6C857" opacity="0.12">
            {animated&&<animate attributeName="opacity" values="0.08;0.17;0.08" dur="4.2s" repeatCount="indefinite"/>}
          </circle>
          <circle cx={cx} cy={canopyY-r*0.08} r={r*1.03} fill="none" stroke="#F2CB63" strokeWidth={sw*0.8}
            strokeDasharray={`${r*0.16} ${r*0.12}`} opacity="0.52">
            {animated&&<animateTransform attributeName="transform" type="rotate" from={`0 ${cx} ${canopyY-r*0.08}`} to={`360 ${cx} ${canopyY-r*0.08}`} dur="28s" repeatCount="indefinite"/>}
          </circle>
          {Array.from({length:10}).map((_,i)=>{
            const a=i*Math.PI*2/10, x1=cx+Math.cos(a)*r*1.17, y1=canopyY-r*0.08+Math.sin(a)*r*1.02;
            const x2=cx+Math.cos(a)*r*1.34, y2=canopyY-r*0.08+Math.sin(a)*r*1.18;
            return <path key={`lionray${i}`} d={`M${x1} ${y1} L${x2} ${y2}`} stroke="#F2CB63" strokeWidth={sw*0.75} strokeLinecap="round" opacity="0.34"/>;
          })}
        </g>}
      </g>
    );
    if(theme==="king") return (
      <g pointerEvents="none">
        <ellipse cx={cx} cy={baseY+r*0.04} rx={r*1.2} ry={r*0.35} fill="#D8D4C7" opacity="0.95"/>
        <ellipse cx={cx} cy={baseY-r*0.02} rx={r*1.05} ry={r*0.26} fill="#F1EEE6" opacity="0.98"/>
        {t>=3 && <g stroke="#D4B24C" strokeWidth={sw} fill="none" opacity="0.72">
          <path d={`M${cx-r*1.34} ${baseY-r*0.05} v-${r*0.58} h${r*0.34} v${r*0.44} M${cx+r*1.34} ${baseY-r*0.05} v-${r*0.58} h-${r*0.34} v${r*0.44}`}/>
          <path d={`M${cx-r*1.34} ${baseY-r*0.49} H${cx-r*0.88} M${cx+r*1.34} ${baseY-r*0.49} H${cx+r*0.88}`}/>
        </g>}
      </g>
    );
    if(theme==="diamond") return (
      <g pointerEvents="none">
        <ellipse cx={cx} cy={canopyY+r*0.14} rx={r*1.35} ry={r*1.05} fill="#BFEAFF" opacity="0.16">
          {animated && <animate attributeName="opacity" values="0.10;0.24;0.10" dur="4.2s" repeatCount="indefinite"/>}
        </ellipse>
        {t>=3 && <>
          <path d={`M${cx-r*1.32} ${baseY} Q${cx-r*1.5} ${canopyY-r*0.15} ${cx-r*0.62} ${canopyY-r*1.15}`} stroke="#DDF7FF" strokeWidth={r*0.18} fill="none" opacity="0.62"/>
          <path d={`M${cx+r*1.32} ${baseY} Q${cx+r*1.5} ${canopyY-r*0.15} ${cx+r*0.62} ${canopyY-r*1.15}`} stroke="#DDF7FF" strokeWidth={r*0.18} fill="none" opacity="0.62"/>
          <path d={`M${cx-r*1.2} ${baseY+r*0.05} L${cx-r*0.8} ${baseY-r*0.36} H${cx+r*0.8} L${cx+r*1.2} ${baseY+r*0.05} Z`} fill="#BFEAFF" opacity="0.46" stroke="#F3FDFF" strokeWidth={sw}/>
        </>}
      </g>
    );
    return null;
  }

  if(theme==="moon") return (
    <g pointerEvents="none">
      {/* Layered moonlit foliage and a seated crescent make the silhouette
          recognizable even before the first enhancement tier. */}
      <g opacity="0.9">
        <circle cx={cx-r*0.58} cy={canopyY-r*0.24} r={r*0.24} fill="#B9DFFF" opacity="0.42"/>
        <circle cx={cx+r*0.54} cy={canopyY-r*0.3} r={r*0.22} fill="#CDEAFF" opacity="0.48"/>
        <circle cx={cx+r*0.03} cy={canopyY-r*0.65} r={r*0.25} fill="#FFFFFF" opacity="0.34"/>
      </g>
      <g transform={`translate(${cx-r*0.08},${canopyY-r*0.98})`}>
        <ellipse cy={r*0.27} rx={r*0.33} ry={r*0.085} fill="#79A9D7" opacity="0.22"/>
        <circle r={r*0.31} fill="#F7FCFF" stroke="#A9D8FF" strokeWidth={sw*0.75}/>
        <circle cx={r*0.13} cy={-r*0.06} r={r*0.275} fill="#8FC3ED"/>
        <path d={sgStarPath(r*0.25,-r*0.24,r*0.075)} fill="#FFF5B5">{t>=3&&pulse("2.7s")}</path>
        <circle cx={-r*0.12} cy={-r*0.14} r={r*0.045} fill="#FFFFFF" opacity="0.76"/>
      </g>

      {/* permanent silver shimmer and glowing root grass */}
      {[[-0.55,-0.42],[0.15,-0.72],[0.58,-0.18],[-0.12,-1.02]].map(([dx,dy],i)=><circle key={`ms${i}`} cx={cx+dx*r} cy={canopyY+dy*r} r={r*(0.065+(i%2)*0.018)} fill="#FFFFFF" opacity="0.7">{pulse(`${2.6+i*0.45}s`,`${i*0.3}s`)}</circle>)}
      {[-0.72,-0.38,0,0.36,0.7].map((dx,i)=><path key={`mg${i}`} d={`M${cx+dx*r} ${baseY} q${r*0.03} -${r*(0.28+(i%2)*0.08)} ${r*0.09} 0`} stroke="#B8EAFF" strokeWidth={sw} fill="none" strokeLinecap="round" opacity="0.82"/>)}
      {t>=1 && [[-0.72,-0.04],[0.72,-0.03],[-0.38,-0.16],[0.4,-0.17]].map(([dx,dy],i)=><g key={`mf${i}`} transform={`translate(${cx+dx*r},${baseY+dy*r})`}>
        {[0,90,180,270].map(a=><ellipse key={a} cx="0" cy="0" rx={r*0.09} ry={r*0.035} fill="#F8FDFF" transform={`rotate(${a})`}/>)}
        <circle r={r*0.035} fill="#83BDF5"/>
      </g>)}
      {t>=2 && <>
        {[[-0.58,-0.35],[0.1,-0.63],[0.55,-0.42]].map(([dx,dy],i)=>{
          const x=cx+dx*r, y=canopyY+dy*r;
          return <g key={`mc${i}`}>
            <path d={`M${x} ${y-r*0.5} V${y}`} stroke="#D7EEFF" strokeWidth={sw*0.75} opacity="0.85"/>
            {i===1 ? <g><circle cx={x} cy={y} r={r*0.12} fill="#F4FBFF"/><circle cx={x+r*0.05} cy={y-r*0.025} r={r*0.1} fill="#8FC7F3"/></g> : <path d={sgDiamondPath(x,y,r*0.09,r*0.16)} fill="#D8F6FF" stroke="#FFFFFF" strokeWidth={sw*0.5}/>}
          </g>;
        })}
        {[[-0.88,-0.02],[0.88,-0.03]].map(([dx,dy],i)=><g key={`mm${i}`} transform={`translate(${cx+dx*r},${baseY+dy*r})`}>
          <rect x={-r*0.035} y={-r*0.18} width={r*0.07} height={r*0.18} rx={r*0.025} fill="#E8EEF4"/>
          <path d={`M${-r*0.15} ${-r*0.18} Q0 ${-r*0.38} ${r*0.15} ${-r*0.18} Z`} fill={i?"#8CB8F4":"#D9F3FF"}/>
          <circle cy={-r*0.22} r={r*0.035} fill="#FFFFFF"/>
        </g>)}
        {[[-0.68,-0.22],[0.02,-0.92],[0.72,-0.42]].map(([dx,dy],i)=><circle key={`mp${i}`} cx={cx+dx*r} cy={canopyY+dy*r} r={r*0.035} fill="#C5E8FF" opacity="0.75">{bob(r*0.18,`${4+i*0.7}s`,`${i*0.5}s`)}</circle>)}
        {[[-0.55,-0.02],[0.55,-0.02]].map(([dx,dy],i)=><g key={`mb${i}`} transform={`translate(${cx+dx*r},${baseY+dy*r})`}>
          {[0,90,180,270].map(a=><ellipse key={a} rx={r*0.075} ry={r*0.028} fill="#65A9F3" transform={`rotate(${a})`}/>)}<circle r={r*0.025} fill="#EAF7FF"/>
        </g>)}
      </>}
      {t>=3 && <>
        <g>{animated && <animateTransform attributeName="transform" type="rotate" from={`0 ${cx} ${canopyY}`} to={`360 ${cx} ${canopyY}`} dur="16s" repeatCount="indefinite"/>}
          {[[0,-1.38],[1.18,-0.36],[-1.1,0.26]].map(([dx,dy],i)=><path key={`mo${i}`} d={sgStarPath(cx+dx*r,canopyY+dy*r,r*(0.11+i*0.015))} fill="#FFFFFF" opacity="0.9"/>)}
        </g>
        {[[-1.05,-0.48],[0.98,0.12]].map(([dx,dy],i)=><path key={`mr${i}`} d={sgDiamondPath(cx+dx*r,canopyY+dy*r,r*0.13,r*0.2)} fill="#BDE6FF" stroke="#FFFFFF" strokeWidth={sw*0.55}>{bob(r*0.18,`${4.4+i*0.8}s`,`${i*0.4}s`)}</path>)}
        {[[-1.0,0.2],[0.88,-0.1],[0.35,0.65]].map(([dx,dy],i)=><circle key={`ff${i}`} cx={cx+dx*r} cy={canopyY+dy*r} r={r*0.035} fill="#FFF3A6">{pulse(`${2.8+i*0.5}s`,`${i*0.45}s`)}</circle>)}
      </>}
    </g>
  );

  if(theme==="dragon") return (
    <g pointerEvents="none">
      {/* Deep scale-like foliage makes the canopy denser and more toy-like. */}
      <g opacity="0.82">
        <circle cx={cx-r*0.58} cy={canopyY-r*0.2} r={r*0.24} fill="#236D48" opacity="0.62"/>
        <circle cx={cx+r*0.55} cy={canopyY-r*0.28} r={r*0.23} fill="#3DA66B" opacity="0.54"/>
        {[[-0.62,-0.48],[-0.28,-0.72],[0.34,-0.75],[0.7,-0.44]].map(([dx,dy],i)=><path key={`dscale${i}`}
          d={sgDiamondPath(cx+dx*r,canopyY+dy*r,r*0.06,r*0.105)} fill={i%2?"#F0C85A":"#D9A83C"}
          transform={`rotate(${i%2?24:-24} ${cx+dx*r} ${canopyY+dy*r})`} opacity="0.88"/>)}
      </g>

      {/* A hatchling peeks over the highest canopy lobe. It shares the tree's
          motion instead of orbiting independently, so it always feels perched. */}
      <g transform={`translate(${cx},${canopyY-r*0.96})`}>
        {t>=3 && <g fill="#347D50" stroke="#235D3D" strokeWidth={sw*0.45}>
          <path d={`M${-r*0.12} ${r*0.02} Q${-r*0.5} ${-r*0.34} ${-r*0.62} ${r*0.02} Q${-r*0.36} ${-r*0.08} ${-r*0.14} ${r*0.16} Z`}>
            {animated&&<animateTransform attributeName="transform" type="rotate" values="-5 0 0;7 0 0;-5 0 0" dur="1.7s" repeatCount="indefinite"/>}
          </path>
          <path d={`M${r*0.12} ${r*0.02} Q${r*0.5} ${-r*0.34} ${r*0.62} ${r*0.02} Q${r*0.36} ${-r*0.08} ${r*0.14} ${r*0.16} Z`}>
            {animated&&<animateTransform attributeName="transform" type="rotate" values="5 0 0;-7 0 0;5 0 0" dur="1.7s" repeatCount="indefinite"/>}
          </path>
        </g>}
        <path d={`M${-r*0.17} ${-r*0.13} L${-r*0.08} ${-r*0.34} L0 ${-r*0.12} M${r*0.17} ${-r*0.13} L${r*0.08} ${-r*0.34} L0 ${-r*0.12}`}
          fill="#E7D39A" stroke="#8B6A36" strokeWidth={sw*0.7} strokeLinejoin="round"/>
        <ellipse cy={r*0.01} rx={r*0.25} ry={r*0.22} fill="#63AE73" stroke="#2E6D45" strokeWidth={sw*0.65}/>
        <ellipse cy={r*0.08} rx={r*0.14} ry={r*0.1} fill="#83C38B"/>
        {[-0.09,0.09].map((dx,i)=><g key={`deye${i}`}><circle cx={dx*r} cy={-r*0.035} r={r*0.042} fill="#FFF8D8"/><circle cx={dx*r} cy={-r*0.03} r={r*0.022} fill="#26382B"/></g>)}
        <circle cx={-r*0.05} cy={r*0.08} r={r*0.015} fill="#315E40"/><circle cx={r*0.05} cy={r*0.08} r={r*0.015} fill="#315E40"/>
        <circle cx={-r*0.19} cy={r*0.21} r={r*0.075} fill="#69B678"/><circle cx={r*0.19} cy={r*0.21} r={r*0.075} fill="#69B678"/>
        {t>=3 && <path d={sgStarPath(r*0.29,-r*0.25,r*0.065)} fill="#FFD867">{pulse("2.6s")}</path>}
      </g>

      {/* claw marks, golden vine and root gems */}
      {[-0.18,0,0.18].map((dx,i)=><path key={`cl${i}`} d={`M${cx+dx*r} ${baseY-trunkH*0.82} q${-r*0.12} ${trunkH*0.22} ${-r*0.05} ${trunkH*0.45}`} stroke="#3A2818" strokeWidth={sw} fill="none" opacity="0.72" strokeLinecap="round"/>)}
      <path d={`M${cx-r*0.18} ${baseY-r*0.08} Q${cx+r*0.2} ${baseY-trunkH*0.35} ${cx-r*0.12} ${baseY-trunkH*0.75}`} stroke="#DDB64D" strokeWidth={sw*1.25} fill="none" opacity="0.86"/>
      {[[-0.68,"#54E09B"],[0.62,"#F3C64E"],[0.16,"#5EC4FF"]].map(([dx,fill],i)=><path key={`dg${i}`} d={sgDiamondPath(cx+dx*r,baseY-r*(0.08+(i%2)*0.04),r*0.12,r*0.17)} fill={fill} stroke="#FFF6C7" strokeWidth={sw*0.45}>{pulse(`${2.7+i*0.4}s`,`${i*0.2}s`)}</path>)}
      {t>=2 && <>
        {[[-0.72,0],[0.48,-0.02]].map(([dx,dy],i)=><g key={`egg${i}`} transform={`translate(${cx+dx*r},${baseY+dy*r})`}>
          <ellipse cy={-r*0.16} rx={r*0.16} ry={r*0.23} fill={i?"#C7E4A4":"#91CDA5"} stroke="#6E9F67" strokeWidth={sw*0.6}/>
          <circle cx={-r*0.05} cy={-r*0.22} r={r*0.025} fill="#5D8A5D"/><circle cx={r*0.06} cy={-r*0.12} r={r*0.025} fill="#5D8A5D"/>
        </g>)}
        {[[-0.62,-0.5],[0.62,-0.42]].map(([dx,dy],i)=>{
          const x=cx+dx*r,y=canopyY+dy*r;
          return <g key={`lan${i}`}><path d={`M${x} ${y-r*0.38} V${y-r*0.08}`} stroke="#7B4D24" strokeWidth={sw}/><rect x={x-r*0.11} y={y-r*0.08} width={r*0.22} height={r*0.24} rx={r*0.04} fill="#FFB64A" stroke="#7B4D24" strokeWidth={sw*0.55}/><circle cx={x} cy={y+r*0.04} r={r*0.045} fill="#FFF0A6">{pulse(`${2.5+i*0.4}s`)}</circle></g>;
        })}
        {[-0.26,0,0.25].map((dx,i)=><ellipse key={`coin${i}`} cx={cx+dx*r} cy={baseY-r*(0.035+i*0.015)} rx={r*0.11} ry={r*0.035} fill="#F2C94C" stroke="#B88618" strokeWidth={sw*0.45}/>)}
        <path d={`M${cx-r*0.05} ${baseY-trunkH*0.7} H${cx+r*0.52} L${cx+r*0.42} ${baseY-trunkH*0.48} H${cx-r*0.05} Z`} fill="#B84235" stroke="#F2C94C" strokeWidth={sw*0.55}/>
        {[[-0.92,-0.1],[0.9,-0.08]].map(([dx,dy],i)=><path key={`horn${i}`} d={`M${cx+dx*r} ${baseY+dy*r} q${dx<0?-r*0.18:r*0.18} -${r*0.22} ${dx<0?-r*0.02:r*0.02} -${r*0.36}`} fill="#D9C39A" stroke="#8A7048" strokeWidth={sw*0.5}/>) }
        {[[-0.9,-0.4],[0.82,-0.8],[0.25,-1.1]].map(([dx,dy],i)=><circle key={`em${i}`} cx={cx+dx*r} cy={canopyY+dy*r} r={r*0.035} fill="#FF8A3D" opacity="0.9">{bob(r*0.35,`${3.2+i*0.55}s`,`${i*0.35}s`)}</circle>)}
      </>}
      {t>=3 && <>
        {/* sleeping baby dragon */}
        <g transform={`translate(${cx-r*0.86},${baseY-r*0.14})`}>
          {animated && <animateTransform attributeName="transform" type="translate" values={`${cx-r*0.86} ${baseY-r*0.14}; ${cx-r*0.86} ${baseY-r*0.17}; ${cx-r*0.86} ${baseY-r*0.14}`} dur="3.6s" repeatCount="indefinite"/>}
          <ellipse cx="0" cy="0" rx={r*0.32} ry={r*0.18} fill="#61A66C"/>
          <circle cx={r*0.25} cy={-r*0.13} r={r*0.16} fill="#69B675"/>
          <path d={`M${-r*0.1} ${-r*0.08} q${-r*0.2} -${r*0.25} ${-r*0.32} ${r*0.02} Z`} fill="#4F8F5A"/>
          <path d={`M${-r*0.28} ${r*0.02} q${-r*0.25} ${r*0.12} ${-r*0.4} -${r*0.02}`} stroke="#4F8F5A" strokeWidth={sw*1.1} fill="none" strokeLinecap="round"/>
          <path d={`M${r*0.28} ${-r*0.14} q${r*0.07} ${r*0.04} ${r*0.12} 0`} stroke="#263C2B" strokeWidth={sw*0.55} fill="none"/>
        </g>
        {/* treasure chest and runes */}
        <g transform={`translate(${cx+r*0.82},${baseY-r*0.05})`}><rect x={-r*0.3} y={-r*0.22} width={r*0.6} height={r*0.25} rx={r*0.03} fill="#8C4E25" stroke="#E2B84A" strokeWidth={sw}/><path d={`M${-r*0.3} ${-r*0.22} Q0 ${-r*0.48} ${r*0.3} ${-r*0.22}`} fill="#A9612E" stroke="#E2B84A" strokeWidth={sw}/>{[-0.18,0,0.18].map((dx,i)=><circle key={i} cx={dx*r} cy={-r*(0.26+i*0.04)} r={r*0.07} fill="#F2C94C">{pulse(`${2.5+i*0.3}s`)}</circle>)}</g>
        {[0.26,0.5,0.73].map((p,i)=><path key={`rune${i}`} d={i===0?`M${cx-r*0.08} ${baseY-trunkH*p} h${r*0.16}`:i===1?`M${cx-r*0.1} ${baseY-trunkH*p} l${r*0.1} -${r*0.08} l${r*0.1} ${r*0.08}`:`M${cx-r*0.08} ${baseY-trunkH*p} q${r*0.08} -${r*0.1} ${r*0.16} 0`} stroke="#FFD55E" strokeWidth={sw*0.8} fill="none" opacity="0.92">{pulse(`${2.6+i*0.4}s`)}</path>)}
      </>}
    </g>
  );

  if(theme==="lion") return (
    <g pointerEvents="none">
      {/* Southern lion head integrated into the red canopy. Bold shapes stay
          readable in the tiny garden renderer; fine brocade rewards preview. */}
      <g transform={`translate(${cx},${canopyY-r*0.12})`}>
        {/* scalloped mane */}
        {[-150,-105,-60,-15,30,75,120,165].map((deg,i)=>{
          const a=deg*Math.PI/180;
          return <circle key={`lmane${i}`} cx={Math.cos(a)*r*0.47} cy={Math.sin(a)*r*0.38}
            r={r*(0.18+(i%2)*0.025)} fill={i%2?"#D74745":"#8F2531"}
            stroke="#F0C85A" strokeWidth={sw*0.45} opacity="0.98"/>;
        })}
        {[[-0.48,-0.2],[0.48,-0.2]].map(([dx,dy],i)=><g key={`lear${i}`} transform={`translate(${dx*r},${dy*r})`}>
          <path d={`M0 ${r*0.15} Q${dx<0?-r*0.24:r*0.24} 0 0 -${r*0.22} Q${dx<0?r*0.15:-r*0.15} -${r*0.02} 0 ${r*0.15} Z`}
            fill="#F1D477" stroke="#8E2932" strokeWidth={sw*0.7}/>
          <path d={`M0 ${r*0.08} Q${dx<0?-r*0.12:r*0.12} 0 0 -${r*0.11}`} stroke="#C43A40" strokeWidth={sw*0.55} fill="none"/>
        </g>)}

        {/* face plate */}
        <ellipse cy={r*0.015} rx={r*0.47} ry={r*0.4} fill="#F4E1B5" stroke="#E7B94C" strokeWidth={sw*1.15}/>
        <path d={`M${-r*0.4} ${-r*0.19} Q${-r*0.2} ${-r*0.37} 0 ${-r*0.25} Q${r*0.2} ${-r*0.37} ${r*0.4} ${-r*0.19}`}
          fill="#C9343E" stroke="#8F2630" strokeWidth={sw*0.65}/>

        {/* central horn and forehead mirror — both attached to the head */}
        <path d={`M${-r*0.1} ${-r*0.34} Q${-r*0.04} ${-r*0.66} ${r*0.08} ${-r*0.78} Q${r*0.2} ${-r*0.54} ${r*0.11} ${-r*0.32} Z`}
          fill="#F0C85A" stroke="#8F2630" strokeWidth={sw*0.75}/>
        <path d={`M${-r*0.015} ${-r*0.4} Q${r*0.04} ${-r*0.58} ${r*0.085} ${-r*0.64}`} stroke="#FFF0A2" strokeWidth={sw*0.7} fill="none" strokeLinecap="round"/>
        <circle cy={-r*0.29} r={r*0.115} fill="#F5D96F" stroke="#9D2C35" strokeWidth={sw*0.7}/>
        <circle cy={-r*0.29} r={r*0.076} fill="#DFF7F3" stroke="#FFFFFF" strokeWidth={sw*0.45}>
          {t>=3&&pulse("2.5s")}
        </circle>
        <path d={sgStarPath(0,-r*0.29,r*0.038)} fill="#72BFC4" opacity="0.9"/>

        {/* curled brows */}
        <path d={`M${-r*0.38} ${-r*0.12} Q${-r*0.24} ${-r*0.26} ${-r*0.08} ${-r*0.14} Q${-r*0.18} ${-r*0.08} ${-r*0.31} ${-r*0.1}`}
          stroke="#B62936" strokeWidth={sw*1.25} fill="none" strokeLinecap="round"/>
        <path d={`M${r*0.38} ${-r*0.12} Q${r*0.24} ${-r*0.26} ${r*0.08} ${-r*0.14} Q${r*0.18} ${-r*0.08} ${r*0.31} ${-r*0.1}`}
          stroke="#B62936" strokeWidth={sw*1.25} fill="none" strokeLinecap="round"/>

        {/* expressive eyes blink independently but remain fixed to the lion */}
        {[-0.2,0.2].map((dx,i)=><g key={`lioneye${i}`} transform={`translate(${dx*r},${-r*0.075})`}>
          <g>
            {animated&&<animateTransform attributeName="transform" type="scale"
              values="1 1;1 1;1 0.12;1 1" keyTimes="0;0.82;0.87;1" dur={`${4.4+i*0.5}s`} begin={`${i*0.18}s`} repeatCount="indefinite"/>}
            <ellipse rx={r*0.13} ry={r*0.105} fill="#FFFFFF" stroke="#D9A83B" strokeWidth={sw*0.55}/>
            <circle cx={dx<0?r*0.025:-r*0.025} r={r*0.052} fill="#223B3C"/>
            <circle cx={dx<0?r*0.008:-r*0.042} cy={-r*0.018} r={r*0.014} fill="#FFFFFF"/>
          </g>
        </g>)}

        {/* green prosperity nose, muzzle and articulated jaw */}
        <ellipse cy={r*0.08} rx={r*0.13} ry={r*0.09} fill="#4E9A58" stroke="#2E6A3A" strokeWidth={sw*0.6}/>
        <circle cx={-r*0.045} cy={r*0.075} r={r*0.018} fill="#E8F6C3"/><circle cx={r*0.045} cy={r*0.075} r={r*0.018} fill="#E8F6C3"/>
        <ellipse cx={-r*0.12} cy={r*0.17} rx={r*0.15} ry={r*0.11} fill="#FFF1CF"/>
        <ellipse cx={r*0.12} cy={r*0.17} rx={r*0.15} ry={r*0.11} fill="#FFF1CF"/>
        <path d={`M${-r*0.22} ${r*0.21} Q0 ${r*0.31} ${r*0.22} ${r*0.21} Q0 ${r*0.42} ${-r*0.22} ${r*0.21} Z`} fill="#6F1F2B" stroke="#A82B35" strokeWidth={sw*0.6}/>
        <g>
          {t>=2&&animated&&<animateTransform attributeName="transform" type="translate" values={`0 0;0 ${r*0.045};0 0`} dur="2.8s" repeatCount="indefinite"/>}
          <path d={`M${-r*0.23} ${r*0.25} Q0 ${r*0.48} ${r*0.23} ${r*0.25} L${r*0.18} ${r*0.39} Q0 ${r*0.55} ${-r*0.18} ${r*0.39} Z`}
            fill="#C83A40" stroke="#7C202B" strokeWidth={sw*0.75}/>
          {[-0.12,-0.04,0.04,0.12].map((dx,i)=><path key={`ltooth${i}`} d={`M${dx*r-r*0.025} ${r*0.29} L${dx*r} ${r*0.36} L${dx*r+r*0.025} ${r*0.29} Z`} fill="#FFF8E5"/>)}
        </g>
        {[[-0.27,0.33],[-0.09,0.42],[0.1,0.42],[0.28,0.33]].map(([dx,dy],i)=><circle key={`lbeard${i}`} cx={dx*r} cy={dy*r} r={r*0.095} fill={i%2?"#F6E5C2":"#FFF2D8"} stroke="#D9A943" strokeWidth={sw*0.35}/>) }

        {/* permanent gold brocade curls */}
        {[[-0.48,0.04,1],[0.48,0.04,-1],[-0.34,0.31,1],[0.34,0.31,-1]].map(([dx,dy,side],i)=><path key={`lbc${i}`}
          d={`M${dx*r} ${dy*r} q${side*r*0.17} -${r*0.12} ${side*r*0.22} ${r*0.03} q${-side*r*0.05} ${r*0.1} ${-side*r*0.13} ${r*0.02}`}
          stroke="#F1CB5B" strokeWidth={sw*0.72} fill="none" strokeLinecap="round"/>) }
      </g>

      {t>=1 && <>
        {/* Knotted tassels and jade beads — compact, symmetrical, ceremonial. */}
        {[-0.58,0.58].map((dx,i)=><g key={`ltassel${i}`} transform={`translate(${cx+dx*r},${canopyY+r*0.02})`}>
          <path d={`M0 ${-r*0.2} Q${(i?1:-1)*r*0.09} ${-r*0.08} 0 0 Q${(i?-1:1)*r*0.09} ${r*0.08} 0 ${r*0.16}`}
            stroke="#F0C85A" strokeWidth={sw*0.75} fill="none"/>
          <path d={sgDiamondPath(0,r*0.01,r*0.07,r*0.085)} fill="#C92F3B" stroke="#F4D36D" strokeWidth={sw*0.4}/>
          <circle cy={r*0.16} r={r*0.045} fill="#4E9A68"/>
          {[-0.04,0,0.04].map((tx,j)=><path key={j} d={`M${tx*r} ${r*0.19} v${r*0.18}`} stroke="#DDAE32" strokeWidth={sw*0.45} strokeLinecap="round">{animated&&bob(r*0.025,`${3.8+i*0.4}s`,`${i*0.2}s`)}</path>)}
        </g>)}
        <path d={`M${cx-r*0.18} ${baseY-r*0.05} Q${cx-r*0.32} ${baseY-trunkH*0.38} ${cx-r*0.06} ${baseY-trunkH*0.7} Q${cx+r*0.22} ${baseY-trunkH*0.82} ${cx+r*0.04} ${baseY-trunkH*0.98}`}
          stroke="#E5B84B" strokeWidth={sw*1.05} fill="none" opacity="0.88"/>
      </>}

      {t>=2 && <>
        {/* Lantern pair */}
        {[-0.72,0.72].map((dx,i)=>{const x=cx+dx*r,y=canopyY-r*0.32;return <g key={`llan${i}`}>
          <path d={`M${x} ${y-r*0.28} V${y-r*0.08}`} stroke="#7A3D29" strokeWidth={sw*0.8}/>
          <ellipse cx={x} cy={y} rx={r*0.13} ry={r*0.17} fill="#D6373E" stroke="#F0C85A" strokeWidth={sw*0.55}/>
          <path d={`M${x-r*0.11} ${y-r*0.05} H${x+r*0.11} M${x-r*0.1} ${y+r*0.06} H${x+r*0.1}`} stroke="#F4D16A" strokeWidth={sw*0.35}/>
          <circle cx={x} cy={y} r={r*0.035} fill="#FFEAA0">{pulse(`${2.7+i*0.35}s`)}</circle>
          <path d={`M${x} ${y+r*0.17} v${r*0.14}`} stroke="#E5B84B" strokeWidth={sw*0.5}/>
        </g>})}

        {/* Stylised festival firecracker garland: decorative only, with a
            gentle tassel sway rather than a realistic ignition effect. */}
        <g transform={`translate(${cx-r*0.98},${canopyY-r*0.7}) rotate(-7)`}>
          <path d={`M0 ${-r*0.16} Q${r*0.08} ${r*0.08} 0 ${r*0.74}`} stroke="#E9BE4D" strokeWidth={sw*0.65} fill="none"/>
          {Array.from({length:6}).map((_,i)=>{
            const yy=r*(0.02+i*0.125), side=i%2?-1:1, xx=side*r*0.055;
            return <g key={`cracker${i}`} transform={`translate(${xx},${yy}) rotate(${side*13})`}>
              <rect x={-r*0.055} y={-r*0.095} width={r*0.11} height={r*0.19} rx={r*0.025} fill={i%2?"#C62936":"#E04443"} stroke="#8D2330" strokeWidth={sw*0.35}/>
              <path d={`M${-r*0.047} ${-r*0.068} H${r*0.047} M${-r*0.047} ${r*0.068} H${r*0.047}`} stroke="#F0CB61" strokeWidth={sw*0.35}/>
            </g>;
          })}
          <path d={sgDiamondPath(0,r*0.83,r*0.075,r*0.09)} fill="#C72D39" stroke="#F0CB61" strokeWidth={sw*0.4}/>
          {[-0.04,0,0.04].map((dx,i)=><path key={`crackertassel${i}`} d={`M${dx*r} ${r*0.9} v${r*0.16}`} stroke="#E2B748" strokeWidth={sw*0.4} strokeLinecap="round">{animated&&bob(r*0.02,`${4+i*0.25}s`,`${i*0.16}s`)}</path>)}
          {t>=3&&<path d={sgStarPath(r*0.13,r*0.79,r*0.055)} fill="#FFF0A2">{pulse("2.4s")}</path>}
        </g>

        {/* Ceremonial drum */}
        <g transform={`translate(${cx-r*0.78},${baseY-r*0.02})`}>
          <ellipse cy={-r*0.17} rx={r*0.29} ry={r*0.12} fill="#F1D183" stroke="#7C3528" strokeWidth={sw*0.75}/>
          <path d={`M${-r*0.29} ${-r*0.17} v${r*0.27} q${r*0.29} ${r*0.11} ${r*0.58} 0 v-${r*0.27}`}
            fill="#A92C35" stroke="#7C3528" strokeWidth={sw*0.7}/>
          <ellipse cy={r*0.1} rx={r*0.29} ry={r*0.11} fill="#85242D"/>
          {[-0.2,-0.07,0.07,0.2].map((dx,i)=><circle key={`drumstud${i}`} cx={dx*r} cy={-r*0.17} r={r*0.022} fill="#D8A83C"/>)}
          <path d={`M${-r*0.18} ${-r*0.36} L${r*0.05} ${-r*0.13} M${r*0.2} ${-r*0.37} L${-r*0.02} ${-r*0.13}`}
            stroke="#6B4028" strokeWidth={sw*0.7} strokeLinecap="round"/>
          {t>=3&&<circle cy={-r*0.17} r={r*0.17} fill="#F5D876" opacity="0.16">{pulse("1.8s")}</circle>}
        </g>

        {/* Choy Cheng prosperity greens, red-packet cluster and lucky oranges. */}
        <g transform={`translate(${cx+r*0.74},${baseY-r*0.02})`}>
          {[-0.12,0,0.12].map((dx,i)=><path key={`green${i}`} d={`M${dx*r} 0 Q${dx*r-r*0.13} -${r*(0.28+i*0.035)} ${dx*r} -${r*(0.38+i*0.025)} Q${dx*r+r*0.13} -${r*(0.28+i*0.035)} ${dx*r} 0 Z`}
            fill={i%2?"#4C9855":"#68AE5F"} stroke="#34733F" strokeWidth={sw*0.35}/>) }
          {[[-0.12,-0.13,-10],[0,-0.18,2],[0.13,-0.12,11]].map(([dx,dy,rot],i)=><g key={`packet${i}`} transform={`translate(${dx*r},${dy*r}) rotate(${rot})`}>
            <rect x={-r*0.13} y={-r*0.11} width={r*0.26} height={r*0.2} rx={r*0.025} fill={i===1?"#D9363F":"#BF2734"} stroke="#F0C85A" strokeWidth={sw*0.42}/>
            <path d={`M${-r*0.11} ${-r*0.085} L0 ${-r*0.01} L${r*0.11} ${-r*0.085}`} stroke="#F2C95C" strokeWidth={sw*0.35} fill="none"/>
            <circle cy={r*0.025} r={r*0.037} fill="#E7BE53"/>
          </g>)}
        </g>
        {[-0.22,0.08,0.3].map((dx,i)=><g key={`orange${i}`} transform={`translate(${cx+dx*r},${baseY-r*(0.08+(i%2)*0.04)})`}>
          <circle r={r*0.085} fill="#F19A35" stroke="#CE6F26" strokeWidth={sw*0.35}/><path d={`M0 -${r*0.08} q${r*0.06} -${r*0.08} ${r*0.11} -${r*0.01}`} stroke="#4F8C4A" strokeWidth={sw*0.45} fill="none"/>
        </g>)}
      </>}

      {t>=3 && <>
        {/* Fortune seal, dancing ribbons and gold motes complete the heavy hitter. */}
        <g transform={`translate(${cx+r*0.91},${canopyY-r*0.72})`}>
          <circle r={r*0.2} fill="#A92735" stroke="#F1CB5B" strokeWidth={sw*0.8}/>
          <circle r={r*0.155} fill="none" stroke="#F5DD86" strokeWidth={sw*0.35} opacity="0.85"/>
          <text x="0" y={r*0.07} textAnchor="middle" fontSize={r*0.22} fontWeight="800" fill="#F7D975">福</text>
        </g>
        {[-1,1].map((side,i)=><path key={`lribbon${i}`}
          d={`M${cx+side*r*0.58} ${canopyY-r*0.66} Q${cx+side*r*1.08} ${canopyY-r*0.95} ${cx+side*r*1.12} ${canopyY-r*0.4} Q${cx+side*r*0.98} ${canopyY-r*0.1} ${cx+side*r*1.22} ${canopyY+r*0.08}`}
          stroke={i?"#F1C95A":"#D84646"} strokeWidth={sw*0.8} fill="none" strokeLinecap="round" opacity="0.82">
          {animated&&<animate attributeName="d" values={`M${cx+side*r*0.58} ${canopyY-r*0.66} Q${cx+side*r*1.08} ${canopyY-r*0.95} ${cx+side*r*1.12} ${canopyY-r*0.4} Q${cx+side*r*0.98} ${canopyY-r*0.1} ${cx+side*r*1.22} ${canopyY+r*0.08};M${cx+side*r*0.58} ${canopyY-r*0.66} Q${cx+side*r*0.95} ${canopyY-r*0.82} ${cx+side*r*1.18} ${canopyY-r*0.34} Q${cx+side*r*1.03} ${canopyY-r*0.02} ${cx+side*r*1.15} ${canopyY+r*0.12};M${cx+side*r*0.58} ${canopyY-r*0.66} Q${cx+side*r*1.08} ${canopyY-r*0.95} ${cx+side*r*1.12} ${canopyY-r*0.4} Q${cx+side*r*0.98} ${canopyY-r*0.1} ${cx+side*r*1.22} ${canopyY+r*0.08}`} dur={`${4.2+i*0.45}s`} repeatCount="indefinite"/>}
        </path>)}
        {[[-1.02,-0.28],[-0.68,-0.94],[0.62,-1.02],[1.04,-0.18],[-0.35,0.58],[0.38,0.56]].map(([dx,dy],i)=><path key={`lionspark${i}`}
          d={sgStarPath(cx+dx*r,canopyY+dy*r,r*(0.05+(i%2)*0.015))} fill={i%2?"#FFF0A2":"#F1C754"}>{pulse(`${2.2+i*0.3}s`,`${i*0.18}s`)}</path>)}
      </>}
    </g>
  );

  if(theme==="king") return (
    <g pointerEvents="none">
      {/* Layered royal foliage gives the oak the compact, collectible-detail
          look of the reference skins without increasing the tree footprint. */}
      <g opacity="0.92">
        <circle cx={cx-r*0.62} cy={canopyY-r*0.2} r={r*0.25} fill="#285D3B" opacity="0.62"/>
        <circle cx={cx+r*0.57} cy={canopyY-r*0.28} r={r*0.23} fill="#2B6240" opacity="0.68"/>
        <circle cx={cx-r*0.1} cy={canopyY-r*0.62} r={r*0.26} fill="#477F50" opacity="0.52"/>
        {[[-0.7,-0.5],[-0.38,-0.84],[0.35,-0.82],[0.7,-0.48]].map(([dx,dy],i)=><path
          key={`kleaf${i}`} d={sgDiamondPath(cx+dx*r,canopyY+dy*r,r*0.055,r*0.1)}
          fill={i%2?"#F1D36A":"#D9B33A"} opacity="0.9" transform={`rotate(${i%2?28:-28} ${cx+dx*r} ${canopyY+dy*r})`}/>)}
      </g>
      <path d={`M${cx-r*0.78} ${canopyY-r*0.24} Q${cx} ${canopyY-r*0.72} ${cx+r*0.78} ${canopyY-r*0.24}`} stroke="#E3BE4D" strokeWidth={sw*1.05} fill="none" opacity="0.78"/>

      {/* The crown is the King's Oak signature, so it is present at every
          tier and seated directly on the highest canopy lobe. It deliberately
          has no independent bobbing transform: the whole tree can sway while
          the crown stays attached instead of hovering above it. */}
      <g transform={`translate(${cx},${canopyY-r*0.98})`}>
        <ellipse cx="0" cy={r*0.25} rx={r*0.43} ry={r*0.1} fill="#173F2A" opacity="0.22"/>
        <path d={`M${-r*0.5} ${r*0.12}
          L${-r*0.44} ${-r*0.23}
          L${-r*0.21} ${-r*0.02}
          L0 ${-r*0.39}
          L${r*0.21} ${-r*0.02}
          L${r*0.44} ${-r*0.23}
          L${r*0.5} ${r*0.12} Z`}
          fill="#F3CA4E" stroke="#A87313" strokeWidth={sw*0.9} strokeLinejoin="round"/>
        <path d={`M${-r*0.41} ${r*0.04} L${-r*0.37} ${-r*0.12} L${-r*0.2} ${r*0.035} L0 ${-r*0.27} L${r*0.2} ${r*0.035} L${r*0.37} ${-r*0.12} L${r*0.41} ${r*0.04}`}
          stroke="#FFF0A0" strokeWidth={sw*0.7} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.8"/>
        <rect x={-r*0.5} y={r*0.1} width={r} height={r*0.18} rx={r*0.045} fill="#DDAE2C" stroke="#A87313" strokeWidth={sw*0.65}/>
        <rect x={-r*0.43} y={r*0.125} width={r*0.86} height={r*0.045} rx={r*0.02} fill="#FFF0A0" opacity="0.56"/>
        {[-0.28,0,0.28].map((dx,i)=><g key={`kj${i}`}>
          <circle cx={dx*r} cy={r*0.19} r={r*0.055} fill={i===1?"#D94355":"#4E84E8"} stroke="#FFF2A8" strokeWidth={sw*0.35}/>
          <circle cx={dx*r-r*0.015} cy={r*0.175} r={r*0.014} fill="#FFFFFF" opacity="0.78"/>
        </g>)}
        {t>=3 && <path d={sgStarPath(r*0.43,-r*0.28,r*0.075)} fill="#FFF1A6">{pulse("2.8s")}</path>}
      </g>

      {/* trunk banner and royal seal */}
      <path d={`M${cx-r*0.08} ${baseY-trunkH*0.82} H${cx+r*0.48} L${cx+r*0.4} ${baseY-trunkH*0.56} H${cx-r*0.08} Z`} fill="#9E2E38" stroke="#E8C557" strokeWidth={sw*0.65}/>
      <circle cx={cx+r*0.19} cy={baseY-trunkH*0.68} r={r*0.055} fill="#F0CF63" stroke="#8E6416" strokeWidth={sw*0.4}/>
      <path d={sgStarPath(cx+r*0.19,baseY-trunkH*0.68,r*0.03)} fill="#A8333F"/>
      {t>=1 && [[-0.56,-0.27],[0.55,-0.3]].map(([dx,dy],i)=><g key={`kac1${i}`} transform={`translate(${cx+dx*r},${canopyY+dy*r})`}>
        <ellipse cy={r*0.035} rx={r*0.075} ry={r*0.1} fill="#DCAA2D"/>
        <path d={`M${-r*0.075} ${-r*0.005} Q0 ${-r*0.095} ${r*0.075} ${-r*0.005}`} fill="#765327"/>
      </g>)}
      {t>=2 && <>
        {[[-0.62,-0.46],[0.62,-0.44]].map(([dx,dy],i)=>{const x=cx+dx*r,y=canopyY+dy*r;return <g key={`kl${i}`}><path d={`M${x} ${y-r*0.32} V${y-r*0.06}`} stroke="#7B5A36" strokeWidth={sw}/><rect x={x-r*0.1} y={y-r*0.06} width={r*0.2} height={r*0.22} rx={r*0.025} fill="#F0C85A" stroke="#8D692F" strokeWidth={sw*0.55}/><circle cx={x} cy={y+r*0.05} r={r*0.035} fill="#FFF3B0">{pulse(`${2.8+i*0.4}s`)}</circle></g>})}
        <path d={`M${cx-r*1.08} ${baseY+r*0.02} Q${cx} ${baseY-r*0.56} ${cx+r*1.08} ${baseY+r*0.02}`} stroke="#D7D0C0" strokeWidth={r*0.34} fill="none" opacity="0.9"/>
        {[[-0.85,-0.02],[0.86,-0.02]].map(([dx,dy],i)=><g key={`stat${i}`} transform={`translate(${cx+dx*r},${baseY+dy*r})`}><rect x={-r*0.1} y={-r*0.35} width={r*0.2} height={r*0.3} fill="#E9E6DF"/><circle cy={-r*0.43} r={r*0.11} fill="#F2EFE9"/><rect x={-r*0.14} y={-r*0.06} width={r*0.28} height={r*0.07} fill="#D5D0C6"/></g>)}
        {[[-0.42,-0.55],[0.38,-0.7],[0.64,-0.28]].map(([dx,dy],i)=><g key={`ac${i}`} transform={`translate(${cx+dx*r},${canopyY+dy*r})`}><ellipse rx={r*0.08} ry={r*0.11} fill="#D9AA2B"/><path d={`M${-r*0.08} ${-r*0.07} Q0 ${-r*0.15} ${r*0.08} ${-r*0.07}`} fill="#8C6A2A"/></g>)}
        <path d={`M${cx-r*0.19} ${baseY-r*0.05} Q${cx-r*0.38} ${baseY-trunkH*0.35} ${cx-r*0.05} ${baseY-trunkH*0.62} Q${cx+r*0.24} ${baseY-trunkH*0.78} ${cx-r*0.08} ${baseY-trunkH*0.95}`} stroke="#4B8B50" strokeWidth={sw*1.15} fill="none"/>
        {[[-1.02,-0.4],[1.02,-0.42]].map(([dx,dy],i)=><g key={`flag${i}`}><path d={`M${cx+dx*r} ${baseY-r*0.02} V${canopyY+dy*r}`} stroke="#8A6A3A" strokeWidth={sw}/><path d={`M${cx+dx*r} ${canopyY+dy*r} h${(i? -1:1)*r*0.4} l${(i?-1:1)*-r*0.08} ${r*0.13} h${(i?1:-1)*r*0.32} Z`} fill="#A8333F" stroke="#E4BF54" strokeWidth={sw*0.45}/></g>)}
      </>}
      {t>=3 && <>
        {/* fountain and benches */}
        <g transform={`translate(${cx+r*0.76},${baseY-r*0.02})`}><ellipse cy="0" rx={r*0.35} ry={r*0.1} fill="#D7DCE2"/><ellipse cy={-r*0.08} rx={r*0.27} ry={r*0.09} fill="#8FD0EE"/><path d={`M0 ${-r*0.1} q${-r*0.12} -${r*0.38} 0 -${r*0.54} q${r*0.12} ${r*0.16} 0 ${r*0.54}`} stroke="#A9DFF4" strokeWidth={sw} fill="none">{animated&&<animate attributeName="d" values={`M0 ${-r*0.1} q${-r*0.12} -${r*0.32} 0 -${r*0.5} q${r*0.12} ${r*0.18} 0 ${r*0.5};M0 ${-r*0.1} q${-r*0.14} -${r*0.4} 0 -${r*0.58} q${r*0.14} ${r*0.18} 0 ${r*0.58};M0 ${-r*0.1} q${-r*0.12} -${r*0.32} 0 -${r*0.5} q${r*0.12} ${r*0.18} 0 ${r*0.5}`} dur="2.4s" repeatCount="indefinite"/>}</path></g>
        <g transform={`translate(${cx-r*0.82},${baseY-r*0.04})`}><rect x={-r*0.28} y={-r*0.18} width={r*0.56} height={r*0.09} rx={r*0.03} fill="#9A6A3A"/><path d={`M${-r*0.23} ${-r*0.08} v${r*0.16} M${r*0.23} ${-r*0.08} v${r*0.16}`} stroke="#6D4928" strokeWidth={sw}/></g>
        {[[-0.9,-0.95],[0.86,-0.76]].map(([dx,dy],i)=><g key={`dove${i}`} transform={`translate(${cx+dx*r},${canopyY+dy*r})`}><ellipse rx={r*0.11} ry={r*0.06} fill="#FFFFFF"/><circle cx={r*0.1} cy={-r*0.04} r={r*0.055} fill="#FFFFFF"/><path d={`M${-r*0.02} 0 q${-r*0.12} -${r*0.14} -${r*0.2} -${r*0.02}`} stroke="#F8F8F8" strokeWidth={sw*1.2} fill="none">{animated&&<animateTransform attributeName="transform" type="rotate" values="-8 0 0;16 0 0;-8 0 0" dur={`${1.4+i*0.2}s`} repeatCount="indefinite"/>}</path></g>)}
        {[[-1.05,-0.2],[0.95,-0.45],[-0.35,-1.2],[0.45,-1.1]].map(([dx,dy],i)=><path key={`ks${i}`} d={sgStarPath(cx+dx*r,canopyY+dy*r,r*0.06)} fill="#F3CE58">{pulse(`${2.5+i*0.35}s`,`${i*0.25}s`)}</path>)}
      </>}
    </g>
  );

  if(theme==="diamond") return (
    <g pointerEvents="none">
      {/* Faceted canopy layers make the pale tree readable on white cards. */}
      <g opacity="0.86">
        <circle cx={cx-r*0.58} cy={canopyY-r*0.2} r={r*0.23} fill="#A9DFF2" opacity="0.48"/>
        <circle cx={cx+r*0.54} cy={canopyY-r*0.3} r={r*0.22} fill="#BCEBFA" opacity="0.52"/>
        <path d={sgDiamondPath(cx-r*0.12,canopyY-r*0.64,r*0.24,r*0.31)} fill="#F7FEFF" opacity="0.46"/>
      </g>

      {/* The diamond is locked into a crystal collar on the highest lobe at
          every tier; only its glint intensifies at Radiant. */}
      <g transform={`translate(${cx},${canopyY-r*1.05})`}>
        <path d={`M${-r*0.34} ${r*0.38} L${-r*0.23} ${r*0.2} H${r*0.23} L${r*0.34} ${r*0.38} Z`}
          fill="#9DDDF4" stroke="#F5FEFF" strokeWidth={sw*0.7}/>
        <path d={sgDiamondPath(0,0,r*0.36,r*0.48)} fill="#DDF7FF" stroke="#FFFFFF" strokeWidth={sw*1.05}/>
        <path d={`M0 ${-r*0.48} L0 ${r*0.48} M${-r*0.36} 0 H${r*0.36} M${-r*0.36} 0 L0 ${-r*0.48} L${r*0.36} 0`}
          stroke="#79CBE9" strokeWidth={sw*0.52} fill="none" opacity="0.86"/>
        <path d={`M${-r*0.19} ${-r*0.18} L${-r*0.05} ${-r*0.36}`} stroke="#FFFFFF" strokeWidth={sw*0.75} strokeLinecap="round" opacity="0.82"/>
        {t>=3 && <path d={sgStarPath(r*0.34,-r*0.34,r*0.08)} fill="#FFFFFF">{pulse("2.25s")}</path>}
      </g>

      {/* crystal facets, roots and grass */}
      {[[-0.58,-0.42],[0.12,-0.72],[0.58,-0.18],[-0.18,-1.02]].map(([dx,dy],i)=><path key={`df${i}`} d={sgDiamondPath(cx+dx*r,canopyY+dy*r,r*(0.11+(i%2)*0.025),r*(0.17+(i%2)*0.03))} fill={i%2?"#F5FDFF":"#C9EFFF"} stroke="#FFFFFF" strokeWidth={sw*0.55} opacity="0.86">{pulse(`${2.4+i*0.35}s`,`${i*0.25}s`)}</path>)}
      {[[-0.7,-0.02],[-0.38,-0.05],[0.36,-0.04],[0.72,-0.02]].map(([dx,dy],i)=><path key={`grass${i}`} d={sgDiamondPath(cx+dx*r,baseY+dy*r,r*0.07,r*(0.2+(i%2)*0.06))} fill="#B7E8F7" opacity="0.82"/>)}
      <path d={`M${cx-r*0.08} ${baseY-trunkH*0.9} L${cx+r*0.05} ${baseY-trunkH*0.58} L${cx-r*0.05} ${baseY-trunkH*0.28} M${cx+r*0.13} ${baseY-trunkH*0.75} L${cx-r*0.02} ${baseY-trunkH*0.48}`} stroke="#F7FFFF" strokeWidth={sw*0.7} fill="none" opacity="0.8"/>
      {t>=2 && <>
        {[[-0.62,-0.5],[0.04,-0.72],[0.58,-0.38]].map(([dx,dy],i)=>{const x=cx+dx*r,y=canopyY+dy*r;return <g key={`sh${i}`}><path d={`M${x} ${y-r*0.42} V${y-r*0.04}`} stroke="#D8F4FF" strokeWidth={sw*0.75}/><path d={sgDiamondPath(x,y,r*0.09,r*0.17)} fill="#EAFBFF" stroke="#FFFFFF" strokeWidth={sw*0.45}/></g>})}
        {[[-0.86,-0.05],[0.82,-0.04]].map(([dx,dy],i)=><path key={`big${i}`} d={sgDiamondPath(cx+dx*r,baseY+dy*r-r*0.16,r*0.18,r*0.34)} fill={i?"#AEE4FF":"#D8F7FF"} stroke="#FFFFFF" strokeWidth={sw}/>) }
        {[[-0.52,-0.03],[0.52,-0.04]].map(([dx,dy],i)=><g key={`cf${i}`} transform={`translate(${cx+dx*r},${baseY+dy*r})`}>{[0,90,180,270].map(a=><path key={a} d={sgDiamondPath(0,-r*0.08,r*0.055,r*0.11)} fill="#EAFBFF" transform={`rotate(${a})`}/>)}<circle r={r*0.035} fill="#8DD5F4"/></g>)}
        {[[-1.02,-0.45],[0.92,-0.72],[0.2,-1.15]].map(([dx,dy],i)=><path key={`fg${i}`} d={sgDiamondPath(cx+dx*r,canopyY+dy*r,r*0.09,r*0.15)} fill="#C5EFFF" opacity="0.88">{bob(r*0.22,`${4+i*0.6}s`,`${i*0.35}s`)}</path>)}
        {[[-0.95,-0.04],[0.95,-0.05]].map(([dx,dy],i)=><g key={`bush${i}`} transform={`translate(${cx+dx*r},${baseY+dy*r})`}>{[-0.12,0,0.12].map((ox,j)=><path key={j} d={sgDiamondPath(ox*r,-r*(0.12+j*0.04),r*0.11,r*0.22)} fill={j%2?"#BDEBFA":"#D7F6FF"}/>)}</g>)}
        {[[-0.8,-0.25],[0.72,-0.48],[-0.22,-1.18]].map(([dx,dy],i)=><path key={`frost${i}`} d={sgStarPath(cx+dx*r,canopyY+dy*r,r*0.055)} fill="#FFFFFF">{pulse(`${2.3+i*0.4}s`,`${i*0.28}s`)}</path>)}
      </>}
      {t>=3 && <>
        <g>{animated&&<animateTransform attributeName="transform" type="rotate" from={`0 ${cx} ${canopyY}`} to={`360 ${cx} ${canopyY}`} dur="15s" repeatCount="indefinite"/>}
          {[[0,-1.16],[1.05,-0.12],[-1.0,0.2]].map(([dx,dy],i)=><path key={`orb${i}`} d={sgDiamondPath(cx+dx*r,canopyY+dy*r,r*0.1,r*0.16)} fill="#ECFCFF" stroke="#9DDDF4" strokeWidth={sw*0.45}/>)}
        </g>
        {[[-0.9,-1.0],[-0.35,-1.25],[0.25,-1.18],[0.85,-0.88]].map(([dx,dy],i)=><path key={`ray${i}`} d={`M${cx} ${canopyY-r*0.2} L${cx+dx*r} ${canopyY+dy*r}`} stroke={["#FF8FA3","#FFD36A","#82D8FF","#BFA4FF"][i]} strokeWidth={sw*0.75} opacity="0.28"/>)}
        {[[-1.08,-0.34],[0.98,-0.55],[-0.5,-1.38],[0.5,-1.3],[0.18,0.55]].map(([dx,dy],i)=><path key={`spark${i}`} d={sgStarPath(cx+dx*r,canopyY+dy*r,r*(0.055+(i%2)*0.018))} fill="#FFFFFF">{pulse(`${2.1+i*0.3}s`,`${i*0.2}s`)}</path>)}
      </>}
    </g>
  );

  return null;
}

// ── Mythical skin details ─────────────────────────────────────────────────────
// The mystical collection uses the same two-layer contract as the flagship
// skins. Keeping the renderer shared between previews and the permanent garden
// prevents tier art from drifting into a separate, out-of-sync implementation.
const MYTHICAL_DECOR = {
  neon:      { accent:"#58F0B4", pale:"#E4FFF4", glow:"#22E39A", motif:"orb",   arc:"halo" },
  galaxy:    { accent:"#B892FF", pale:"#F2E9FF", glow:"#7A4FB0", motif:"star",  arc:"orbit" },
  enchanted: { accent:"#E8D36A", pale:"#ECFFD9", glow:"#8FE0A0", motif:"leaf",  arc:"vine" },
  moonlit:   { accent:"#BBD9FF", pale:"#FFF2B8", glow:"#7FA8E8", motif:"moon",  arc:"orbit" },
  starlight: { accent:"#FFD66B", pale:"#FFF4C7", glow:"#8FB0E8", motif:"star",  arc:"orbit" },
  celestial: { accent:"#D7C4FF", pale:"#FFF0FF", glow:"#9BA8E8", motif:"petal", arc:"orbit" },
  rainbow:   { accent:"#FFB45B", pale:"#FFF4D6", glow:"#F8F5FF", motif:"prism", arc:"rainbow" },
  lightning: { accent:"#8FC3FF", pale:"#EDF6FF", glow:"#7FA8FF", motif:"bolt",  arc:"storm" },
};

function MythicalTreeDetails({ skinId, cx, baseY, canopyY, r, trunkH, tier=0, paused=false, layer="front", seed=0 }) {
  if(skinId==="lightning") return <LightningTreeDetails cx={cx} baseY={baseY} canopyY={canopyY} r={r} trunkH={trunkH} tier={tier} paused={paused} layer={layer} seed={seed}/>;
  const cfg = MYTHICAL_DECOR[skinId];
  const t = Math.max(0, Math.min(3, tier||0));
  if(!cfg || t<1 || r<=0) return null;

  const animated = !paused;
  const sw = Math.max(0.6, r*0.046);
  const phase = `${(seed%5)*0.18}s`;
  const pulse = (dur="4s", begin=phase) => animated
    ? <animate attributeName="opacity" values="0.35;0.95;0.35" dur={dur} begin={begin} repeatCount="indefinite"/>
    : null;
  const bob = (amount, dur="4s", begin=phase) => animated
    ? <animateTransform attributeName="transform" type="translate" values={`0 0;0 ${-amount};0 0`}
        dur={dur} begin={begin} repeatCount="indefinite" calcMode="spline"
        keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
    : null;

  const motif = (x,y,s,key,soft=false) => {
    const fill = soft ? cfg.pale : cfg.accent;
    if(cfg.motif==="star") return <path key={key} d={sgStarPath(x,y,s)} fill={fill}/>;
    if(cfg.motif==="prism") return <path key={key} d={sgDiamondPath(x,y,s*0.72,s)} fill={fill} stroke="#FFFFFF" strokeWidth={sw*0.5}/>;
    if(cfg.motif==="bolt") return <path key={key} d={`M${x+s*0.12} ${y-s} L${x-s*0.46} ${y+s*0.06} H${x-s*0.06} L${x-s*0.2} ${y+s} L${x+s*0.52} ${y-s*0.12} H${x+s*0.12} Z`} fill={fill}/>;
    if(cfg.motif==="leaf") return <path key={key} d={`M${x} ${y+s} Q${x-s*0.9} ${y} ${x} ${y-s} Q${x+s*0.9} ${y} ${x} ${y+s} Z`} fill={fill}/>;
    if(cfg.motif==="moon") return <path key={key} d={`M${x+s*0.45} ${y-s*0.78} C${x-s*0.62} ${y-s*0.55} ${x-s*0.62} ${y+s*0.55} ${x+s*0.45} ${y+s*0.78} C${x-s*0.08} ${y+s*0.34} ${x-s*0.08} ${y-s*0.34} ${x+s*0.45} ${y-s*0.78} Z`} fill={fill}/>;
    if(cfg.motif==="petal") return <g key={key} transform={`translate(${x},${y})`}>{[0,90,180,270].map(a=><ellipse key={a} cy={-s*0.45} rx={s*0.3} ry={s*0.56} fill={fill} transform={`rotate(${a})`}/>)}</g>;
    return <circle key={key} cx={x} cy={y} r={s*0.62} fill={fill}/>;
  };

  if(layer==="back") {
    return (
      <g pointerEvents="none">
        <ellipse cx={cx} cy={canopyY+r*0.08} rx={r*1.32} ry={r*1.02} fill={cfg.glow} opacity="0.11">
          {pulse("5.2s")}
        </ellipse>
        <ellipse cx={cx} cy={baseY+r*0.01} rx={r*1.02} ry={r*0.25} fill={cfg.glow} opacity="0.12"/>
        {t>=3 && cfg.arc==="rainbow" && ["#FF7A8A","#FFD66B","#72D7C5"].map((c,i)=>(
          <path key={c} d={`M${cx-r*(1.16-i*0.07)} ${canopyY+r*0.12} Q${cx} ${canopyY-r*(1.5-i*0.1)} ${cx+r*(1.16-i*0.07)} ${canopyY+r*0.12}`}
            stroke={c} strokeWidth={sw*0.9} fill="none" opacity="0.38"/>
        ))}
        {t>=3 && cfg.arc!=="rainbow" && (
          <ellipse cx={cx} cy={canopyY-r*0.08} rx={r*1.18} ry={r*1.02}
            fill="none" stroke={cfg.accent} strokeWidth={sw} strokeDasharray={`${r*0.18} ${r*0.16}`} opacity="0.34">
            {animated && <animateTransform attributeName="transform" type="rotate"
              from={`0 ${cx} ${canopyY-r*0.08}`} to={`360 ${cx} ${canopyY-r*0.08}`}
              dur={cfg.arc==="storm"?"13s":"20s"} repeatCount="indefinite"/>}
          </ellipse>
        )}
        {t>=3 && cfg.arc==="storm" && [-1,1].map((side,i)=>(
          <path key={side} d={`M${cx+side*r*1.02} ${canopyY-r*0.58} l${-side*r*0.18} ${r*0.3} h${side*r*0.12} l${-side*r*0.2} ${r*0.34}`}
            stroke={cfg.pale} strokeWidth={sw*0.9} fill="none" opacity="0.66">
            {pulse(`${2.2+i*0.35}s`,`${i*0.3}s`)}
          </path>
        ))}
      </g>
    );
  }

  return (
    <g pointerEvents="none">
      {/* Flourish: a restrained signature at the roots and three canopy marks. */}
      {[-0.62,-0.3,0,0.3,0.62].map((dx,i)=>(
        <path key={`root${i}`} d={`M${cx+dx*r} ${baseY} q${(i%2?-1:1)*r*0.05} -${r*(0.2+(i%2)*0.06)} ${(i%2?-1:1)*r*0.1} -${r*0.3}`}
          stroke={i%2?cfg.accent:cfg.pale} strokeWidth={sw} fill="none" strokeLinecap="round" opacity="0.78"/>
      ))}
      {[[-0.55,-0.38],[0.05,-0.78],[0.58,-0.24]].map(([dx,dy],i)=>(
        <g key={`mark${i}`} opacity={0.76}>
          {motif(cx+dx*r,canopyY+dy*r,r*(0.075+(i%2)*0.012),`m${i}`,i===1)}
          {pulse(`${2.8+i*0.45}s`,`${i*0.25}s`)}
        </g>
      ))}

      {/* Every upgraded mythical skin gets its own attached canopy crest.
          The emblem grows slightly by tier but stays seated on the tree; this
          replaces the old Radiant-only symbol that hovered far above it. */}
      <g transform={`translate(${cx},${canopyY-r*0.97})`}>
        <ellipse cy={r*0.2} rx={r*(0.2+t*0.025)} ry={r*0.065} fill={cfg.glow} opacity="0.24"/>
        <g>{motif(0,0,r*(0.13+t*0.027),"crest",false)}</g>
        {t>=2 && <path d={sgStarPath(r*0.2,-r*0.17,r*0.045)} fill={cfg.pale} opacity="0.92">{pulse("2.7s")}</path>}
      </g>

      {/* Living: paired hanging charms and small root crystals. */}
      {t>=2 && <>
        {[[-0.52,-0.42],[0.52,-0.36]].map(([dx,dy],i)=>{
          const x=cx+dx*r, y=canopyY+dy*r;
          return <g key={`charm${i}`}>
            <path d={`M${x} ${y-r*0.34} V${y-r*0.02}`} stroke={cfg.pale} strokeWidth={sw*0.75} opacity="0.78"/>
            <g>{bob(r*0.1,`${4.2+i*0.6}s`,`${i*0.35}s`)}{motif(x,y+r*0.08,r*0.115,`cm${i}`,i===1)}</g>
          </g>;
        })}
        {[[-0.82,0.01],[0.82,0.01]].map(([dx,dy],i)=>(
          <path key={`crystal${i}`} d={sgDiamondPath(cx+dx*r,baseY+dy*r-r*0.13,r*0.095,r*0.18)}
            fill={i?cfg.accent:cfg.pale} stroke="#FFFFFF" strokeWidth={sw*0.4} opacity="0.88"/>
        ))}
      </>}

      {/* Radiant: a slow, sparse orbit around the now-attached crest. */}
      {t>=3 && <>
        <g>
          {animated && <animateTransform attributeName="transform" type="rotate"
            from={`0 ${cx} ${canopyY}`} to={`360 ${cx} ${canopyY}`}
            dur={cfg.arc==="storm"?"12s":"17s"} repeatCount="indefinite"/>}
          {[[0,-1.13],[1.03,-0.04],[-0.98,0.16]].map(([dx,dy],i)=>
            motif(cx+dx*r,canopyY+dy*r,r*0.07,`orb${i}`,i===1))}
        </g>
        {[[-1.02,-0.28],[0.94,-0.54]].map(([dx,dy],i)=>(
          <circle key={`mote${i}`} cx={cx+dx*r} cy={canopyY+dy*r} r={r*0.032} fill={cfg.pale}>
            {pulse(`${2.6+i*0.5}s`,`${i*0.45}s`)}
          </circle>
        ))}
      </>}
    </g>
  );
}

// ── Tree SVG ──────────────────────────────────────────────────────────────────
function TreeSVG({ progress, color, paused, large, skin, enhance=0, thumbnail=false }) {
  const gradId = useId().replace(/:/g,"");
  const activeSkin = TREE_SKINS.find(s=>s.id===(skin||"default")) || TREE_SKINS[0];
  const visualTier=Math.max(0,Math.min(3,Number(enhance)||0));
  const visualProfile=getTreeVisualProfile(activeSkin,visualTier);
  const shape = activeSkin.shape || "round";
  const trunkColor  = activeSkin.trunk;
  const canopyColor = activeSkin.canopy || color;
  const size=large?240:160;
  const trunkH=(30+progress*55)*(visualProfile.trunkScale||1);
  const canopyR=(10+progress*68)*(visualProfile.canopyScale||1);
  const opacity=paused&&!thumbnail?0.5:(0.25+progress*0.75);
  const cx=large?120:80, cy=large?230:170;
  const baseProps = {
    viewBox:thumbnail?"-35 -90 230 280":`0 0 ${large?240:160} ${large?250:180}`,
    width:thumbnail?"100%":size,
    height:thumbnail?"100%":large?250:180,
    "aria-hidden":thumbnail?true:undefined,
    focusable:thumbnail?false:undefined,
    style:{overflow:"visible",filter:paused&&!thumbnail?"grayscale(60%)":"none",transition:"filter 0.4s"}
  };
  const shadow = <ellipse cx={cx} cy={cy} rx={(20+progress*38)*Math.min(1.22,visualProfile.width||1)} ry={7*Math.min(1.12,visualProfile.height||1)}
    fill={`rgba(25,43,31,${visualProfile.shadowOpacity||.14})`} opacity=".58"/>;
  const sparkle = progress>=1&&!paused&&(
    <>
      <path d={sgStarPath(cx-30,cy-trunkH-canopyR*1.8,large?6.5:4.7)} fill="#FFD34D"/>
      <path d={sgStarPath(cx+18,cy-trunkH-canopyR*2.1,large?5.4:3.9)} fill="#FFF0A0"/>
    </>
  );
  const pauseIcon = paused&&!thumbnail&&<g opacity={0.7} transform={`translate(${cx},${cy-trunkH-canopyR*1.5})`}><rect x={large?-8:-5} y={large?-19:-12} width={large?7:4.5} height={large?19:12} rx={large?2:1.2} fill="#666"/><rect x={large?1:0.5} y={large?-19:-12} width={large?7:4.5} height={large?19:12} rx={large?2:1.2} fill="#666"/></g>;

  // Each shape draws its "crown" once the sprout has grown a little, and
  // records exactly where a Radiant-tier companion should rest — a real
  // point ON that shape's own geometry, not a guessed offset from a generic
  // "canopy centre" (that mismatch is why visitors used to float off-model
  // on some silhouettes).
  let crown = null;
  let perchPoint = null;
  const grown = progress>0.04;
  if(shape==="pine"){
    // Layered triangular conifer
    const w = canopyR*1.5, topY = cy-trunkH;
    const frosted = !!activeSkin.frosted;
    perchPoint = { x: cx+w*0.39, y: topY-canopyR*0.55, face:1 }; // right corner of the 2nd tier — a real branch tip
    crown = grown && (
      <g opacity={opacity}>
        {[0,1,2].map(i=>{
          const ly = topY - i*canopyR*0.55;
          const lw = w*(1 - i*0.22);
          return <polygon key={i} points={`${cx},${ly-canopyR*0.9} ${cx-lw/2},${ly} ${cx+lw/2},${ly}`} fill={canopyColor}/>;
        })}
        <polygon points={`${cx},${topY-canopyR*2.0} ${cx-w*0.28},${topY-canopyR*1.2} ${cx+w*0.28},${topY-canopyR*1.2}`} fill={canopyColor}/>
        {/* Frosted Pine: a dusting of snow along each layer's upper edge */}
        {frosted && [0,1,2].map(i=>{
          const ly = topY - i*canopyR*0.55;
          const lw = w*(1 - i*0.22);
          return <polyline key={`f${i}`} points={`${cx-lw*0.32},${ly-canopyR*0.28} ${cx-lw*0.1},${ly-canopyR*0.5} ${cx},${ly-canopyR*0.62} ${cx+lw*0.12},${ly-canopyR*0.48} ${cx+lw*0.3},${ly-canopyR*0.26}`}
            stroke="#F2FAF6" strokeWidth={canopyR*0.09} fill="none" strokeLinecap="round" opacity={0.85}/>;
        })}
        {frosted && <polygon points={`${cx},${topY-canopyR*2.0} ${cx-w*0.14},${topY-canopyR*1.66} ${cx+w*0.14},${topY-canopyR*1.66}`} fill="#F2FAF6" opacity={0.9}/>}
      </g>
    );
  } else if(shape==="blossom"){
    // Cherry blossom — soft pink puffs + petal dots + falling petals
    perchPoint = { x: cx+canopyR*0.5, y: cy-trunkH-canopyR*1.25, face:1 }; // top of the right puff
    crown = grown && (
      <g>
        <circle cx={cx} cy={cy-trunkH-canopyR*0.45} r={canopyR} fill={canopyColor} opacity={opacity*0.6}/>
        <circle cx={cx-canopyR*0.5} cy={cy-trunkH-canopyR*0.6} r={canopyR*0.6} fill={canopyColor} opacity={opacity*0.7}/>
        <circle cx={cx+canopyR*0.5} cy={cy-trunkH-canopyR*0.65} r={canopyR*0.6} fill={canopyColor} opacity={opacity*0.7}/>
        <circle cx={cx} cy={cy-trunkH-canopyR*0.95} r={canopyR*0.7} fill={canopyColor} opacity={opacity*0.9}/>
        {/* darker petal speckles */}
        {progress>0.3 && [[-0.4,-0.5],[0.3,-0.7],[0,-1.0],[0.5,-0.4],[-0.6,-0.8]].map(([dx,dy],i)=>(
          <circle key={i} cx={cx+dx*canopyR} cy={cy-trunkH-canopyR-dy*canopyR*0.3} r={canopyR*0.13} fill="#F47CA8" opacity={opacity}/>
        ))}
        {progress>=1 && !paused && (
          <>
            <g transform={`translate(${cx-canopyR*1.3},${cy-trunkH-canopyR*0.2})`}><g transform="rotate(0)"><ellipse cx="0" cy="-5" rx="4.620000000000001" ry="2.604" fill="#F89CC8"/></g><g transform="rotate(72)"><ellipse cx="0" cy="-5" rx="4.620000000000001" ry="2.604" fill="#F89CC8"/></g><g transform="rotate(144)"><ellipse cx="0" cy="-5" rx="4.620000000000001" ry="2.604" fill="#F89CC8"/></g><g transform="rotate(216)"><ellipse cx="0" cy="-5" rx="4.620000000000001" ry="2.604" fill="#F89CC8"/></g><g transform="rotate(288)"><ellipse cx="0" cy="-5" rx="4.620000000000001" ry="2.604" fill="#F89CC8"/></g><circle r="2.52" fill="#FFD34D"/></g>
            <g transform={`translate(${cx+canopyR*0.9},${cy-trunkH+canopyR*0.4})`}><g transform="rotate(0)"><ellipse cx="0" cy="-5" rx="3.5200000000000005" ry="1.984" fill="#F89CC8"/></g><g transform="rotate(72)"><ellipse cx="0" cy="-5" rx="3.5200000000000005" ry="1.984" fill="#F89CC8"/></g><g transform="rotate(144)"><ellipse cx="0" cy="-5" rx="3.5200000000000005" ry="1.984" fill="#F89CC8"/></g><g transform="rotate(216)"><ellipse cx="0" cy="-5" rx="3.5200000000000005" ry="1.984" fill="#F89CC8"/></g><g transform="rotate(288)"><ellipse cx="0" cy="-5" rx="3.5200000000000005" ry="1.984" fill="#F89CC8"/></g><circle r="1.92" fill="#FFD34D"/></g>
          </>
        )}
      </g>
    );
  } else if(shape==="willow"){
    perchPoint = { x: cx-canopyR*.82, y: cy-trunkH-canopyR*1.05, face:-1 };
    crown = grown && <WillowCrown cx={cx} baseY={cy} canopyY={cy-trunkH-canopyR*.18} r={canopyR}
      canopyColor={canopyColor} trunkColor={trunkColor} opacity={opacity} pond={activeSkin.id==="willow"}/>;
  } else if(shape==="maple"){
    // Full rounded crown + leaf emojis when grown
    perchPoint = { x: cx+canopyR*0.45, y: cy-trunkH-canopyR*1.55, face:1 }; // top of the right lobe
    crown = grown && (
      <g>
        <circle cx={cx} cy={cy-trunkH-canopyR*0.5} r={canopyR*1.05} fill={canopyColor} opacity={opacity*0.65}/>
        <circle cx={cx-canopyR*0.45} cy={cy-trunkH-canopyR*0.8} r={canopyR*0.7} fill={canopyColor} opacity={opacity*0.8}/>
        <circle cx={cx+canopyR*0.45} cy={cy-trunkH-canopyR*0.85} r={canopyR*0.7} fill={canopyColor} opacity={opacity*0.85}/>
        <circle cx={cx} cy={cy-trunkH-canopyR*1.1} r={canopyR*0.6} fill={canopyColor} opacity={opacity}/>
        {progress>=1 && !paused && <g transform={`translate(${cx+canopyR*0.7},${cy-trunkH-canopyR*0.3})`}><path d={sgStarPath(0,0,large?9:6)} fill="#E0533A" opacity={0.95}/><path d={`M-1.6 0 Q0 3.6 0 8 Q0 3.6 1.6 0 Z`} fill="#C23B22"/></g>}
      </g>
    );
  } else if(shape==="muffin" || shape==="cupcake" || shape==="cake"){
    // Food items: wrapper/base (trunk replacement) + frosting dome (canopy) + topping
    crown = grown && (() => {
      const baseW = canopyR*1.5, baseTop = cy - trunkH*0.7;
      const wrapColor = activeSkin.trunk;
      const frostColor = canopyColor;
      const topping = shape==="muffin" ? "🫐" : shape==="cupcake" ? "🍓" : "🎂";
      if(shape==="cake"){
        // tiered layer cake — plate, drip icing, shine, cherry + candle topper
        const tier=(w,y0,hh,fill)=>(
          <g key={y0}>
            <rect x={cx-w/2} y={y0} width={w} height={hh} rx={4} fill={fill}/>
            <rect x={cx-w/2} y={y0} width={w} height={hh*0.3} rx={4} fill="#fff" opacity={0.22}/>
            {[0.22,0.5,0.78].map(t=>(
              <circle key={t} cx={cx-w/2+w*t} cy={y0+hh*0.32} r={hh*0.16} fill="#fff" opacity={0.6}/>
            ))}
          </g>
        );
        return (
          <g opacity={opacity}>
            <ellipse cx={cx} cy={cy-1} rx={baseW*0.85} ry={canopyR*0.18} fill="#E8E2D6"/>
            <ellipse cx={cx} cy={cy-2.5} rx={baseW*0.85} ry={canopyR*0.16} fill="#FBF7EF"/>
            {tier(baseW*1.4, baseTop-canopyR*0.2, canopyR*0.9, frostColor)}
            {tier(baseW*1.1, baseTop-canopyR*0.95, canopyR*0.8, "#FFE3EC")}
            {tier(baseW*0.8, baseTop-canopyR*1.6, canopyR*0.72, frostColor)}
            {/* candles */}
            {[-0.18,0.02,0.2].map((t,i)=>(
              <g key={i}>
                <rect x={cx+baseW*t-1.2} y={baseTop-canopyR*1.95} width={2.4} height={canopyR*0.34} rx={1.2} fill={i===1?"#F4A7B9":"#A7C4E8"}/>
                {progress>=1&&!paused&&<circle cx={cx+baseW*t} cy={baseTop-canopyR*2.02} r={2}
                  fill="#FFD34D"><animate attributeName="opacity" values="0.6;1;0.6" dur={`${1+i*0.3}s`} repeatCount="indefinite"/></circle>}
              </g>
            ))}
            <circle cx={cx-baseW*0.42} cy={baseTop-canopyR*1.62} r={3} fill="#E5484D"/>
          </g>
        );
      }
      const darker = shape==="muffin" ? "#5A3F8A" : "#D9426F";
      return (
        <g opacity={opacity}>
          {/* little plate grounding the treat */}
          <ellipse cx={cx} cy={cy-1} rx={baseW*0.74} ry={canopyR*0.15} fill="#E8E2D6"/>
          <ellipse cx={cx} cy={cy-2.4} rx={baseW*0.74} ry={canopyR*0.13} fill="#FBF7EF"/>
          {/* pleated wrapper with side shading */}
          <polygon points={`${cx-baseW*0.55},${baseTop} ${cx+baseW*0.55},${baseTop} ${cx+baseW*0.4},${cy-2} ${cx-baseW*0.4},${cy-2}`} fill={wrapColor}/>
          {[-0.36,-0.18,0,0.18,0.36].map((t,i)=>(
            <line key={i} x1={cx+baseW*t*0.9} y1={baseTop+1} x2={cx+baseW*t*0.68} y2={cy-3}
              stroke="rgba(0,0,0,0.10)" strokeWidth={1.4}/>
          ))}
          <polygon points={`${cx+baseW*0.28},${baseTop} ${cx+baseW*0.55},${baseTop} ${cx+baseW*0.4},${cy-2} ${cx+baseW*0.22},${cy-2}`} fill="#000" opacity={0.08}/>
          <rect x={cx-baseW*0.55} y={baseTop-1.5} width={baseW*1.1} height={3} rx={1.5} fill="#fff" opacity={0.3}/>
          {/* frosting dome with drip edge */}
          <ellipse cx={cx} cy={baseTop-canopyR*0.1} rx={baseW*0.62} ry={canopyR*0.52} fill={frostColor}/>
          {[-0.42,-0.14,0.14,0.42].map((t,i)=>(
            <circle key={i} cx={cx+baseW*t} cy={baseTop+canopyR*0.06} r={canopyR*0.16} fill={frostColor}/>
          ))}
          <circle cx={cx-canopyR*0.42} cy={baseTop-canopyR*0.45} r={canopyR*0.46} fill={frostColor}/>
          <circle cx={cx+canopyR*0.42} cy={baseTop-canopyR*0.5} r={canopyR*0.46} fill={frostColor}/>
          <circle cx={cx} cy={baseTop-canopyR*0.88} r={canopyR*0.52} fill={frostColor}/>
          {/* swirl shading + shine */}
          <path d={`M${cx-canopyR*0.5} ${baseTop-canopyR*0.3} Q${cx} ${baseTop-canopyR*0.05} ${cx+canopyR*0.5} ${baseTop-canopyR*0.35}`} stroke={darker} strokeWidth={1.6} fill="none" opacity={0.35} strokeLinecap="round"/>
          <circle cx={cx-canopyR*0.18} cy={baseTop-canopyR*1.02} r={canopyR*0.16} fill="#fff" opacity={0.35}/>
          <circle cx={cx+canopyR*0.34} cy={baseTop-canopyR*0.62} r={canopyR*0.1} fill="#fff" opacity={0.28}/>
          {/* berries (muffin) or sprinkles (cupcake) */}
          {shape==="muffin"
            ? [[-0.32,-0.55],[0.3,-0.62],[0.02,-0.28],[0.5,-0.2]].map(([tx,ty2],i)=>(
                <g key={i}>
                  <circle cx={cx+canopyR*tx} cy={baseTop+canopyR*ty2} r={canopyR*0.15} fill="#3E4E9E"/>
                  <circle cx={cx+canopyR*tx-1} cy={baseTop+canopyR*ty2-1} r={canopyR*0.05} fill="#fff" opacity={0.5}/>
                </g>
              ))
            : [[-0.35,-0.6,"#FFD34D",30],[0.28,-0.7,"#7FE0C3",-20],[0.02,-0.32,"#FF9CC0",60],[0.48,-0.25,"#A7C4E8",-45],[-0.5,-0.2,"#FFD34D",10]].map(([tx,ty2,c,rot],i)=>(
                <rect key={i} x={cx+canopyR*tx-2.2} y={baseTop+canopyR*ty2-0.9} width={4.4} height={1.8} rx={0.9}
                  fill={c} transform={`rotate(${rot} ${cx+canopyR*tx} ${baseTop+canopyR*ty2})`}/>
              ))}
          {/* topper */}
          {progress>=1 && !paused && <text x={cx} y={baseTop-canopyR*1.15} fontSize={large?16:11} textAnchor="middle">{topping}</text>}
        </g>
      );
    })();
  } else if(shape==="palm"){
    // Coconut Palm — a trunk that leans into the breeze, topped with a burst
    // of drooping fronds. The lean is handled once here and reused by the
    // trunk render below (palmLean/palmTop), so both stay in sync.
    const lean = trunkH*0.30;
    const topCx = cx+lean, topCy = cy-trunkH;
    perchPoint = { x: topCx, y: topCy-canopyR*0.1, face:1 }; // the hub where the fronds meet
    const frondAngles = [-165,-128,-92,-58,-22,10,42];
    crown = grown && (
      <g opacity={opacity}>
        {frondAngles.map((deg,i)=>{
          const rad = deg*Math.PI/180;
          const len = canopyR*(0.98+(i%2)*0.12);
          const dx = Math.cos(rad), dy = Math.sin(rad)*0.7;
          const droop = Math.abs(dx)*len*0.55; // fronds sag more the closer they point to horizontal
          const tipX = topCx+dx*len, tipY = topCy+dy*len+droop;
          const midX = topCx+dx*len*0.5, midY = topCy+dy*len*0.5-len*0.14;
          const w = len*0.15;
          const plen = Math.hypot(tipX-topCx, tipY-topCy)||1;
          const px = -(tipY-topCy)/plen, py = (tipX-topCx)/plen;
          return (
            <g key={i}>
              <path d={`M${topCx} ${topCy} Q${midX+px*w*0.5} ${midY+py*w*0.5} ${tipX} ${tipY} Q${midX-px*w*0.5} ${midY-py*w*0.5} ${topCx} ${topCy} Z`}
                fill={canopyColor} opacity={0.94-(i%2)*0.08}/>
              <path d={`M${topCx} ${topCy} Q${midX} ${midY} ${tipX} ${tipY}`} stroke={shade(canopyColor,-0.32)} strokeWidth={1} fill="none" opacity={0.4}/>
            </g>
          );
        })}
        {/* coconuts clustered where the fronds meet the trunk */}
        <circle cx={topCx-canopyR*0.08} cy={topCy+canopyR*0.07} r={canopyR*0.075} fill="#6B4423"/>
        <circle cx={topCx+canopyR*0.07} cy={topCy+canopyR*0.1} r={canopyR*0.07} fill="#5A3A1E"/>
        <circle cx={topCx-canopyR*0.005} cy={topCy+canopyR*0.13} r={canopyR*0.065} fill="#6B4423"/>
      </g>
    );
  } else if(shape==="banana"){
    // Banana Tree — a rosette of broad paddle leaves over a soft pseudostem,
    // with a bunch of bananas ripening beneath the crown.
    const topY = cy-trunkH;
    perchPoint = { x: cx-canopyR*0.3, y: topY-canopyR*0.08, face:-1 }; // among the leaves, away from the bunch
    const leafAngles = [-150,-105,-55,-15,35];
    crown = grown && (
      <g opacity={opacity}>
        {leafAngles.map((deg,i)=>{
          const rad = deg*Math.PI/180;
          const len = canopyR*(1.05+(i%2)*0.08);
          const tipX = cx+Math.cos(rad)*len;
          const tipY = topY+Math.sin(rad)*len*0.62-len*0.05;
          const perpX = -Math.sin(rad), perpY = Math.cos(rad)*0.62;
          const w = len*0.34;
          const cxr = cx+Math.cos(rad)*len*0.5, cyr = topY+Math.sin(rad)*len*0.5*0.62;
          return (
            <g key={i}>
              <path d={`M${cx} ${topY} Q${cxr+perpX*w} ${cyr+perpY*w} ${tipX} ${tipY} Q${cxr-perpX*w} ${cyr-perpY*w} ${cx} ${topY} Z`}
                fill={canopyColor} opacity={0.95-(i%2)*0.1}/>
              <path d={`M${cx} ${topY} Q${cxr} ${cyr} ${tipX} ${tipY}`} stroke={shade(canopyColor,-0.3)} strokeWidth={1} fill="none" opacity={0.35}/>
            </g>
          );
        })}
        {/* hanging bunch, tucked under the leaves on one side */}
        {(()=>{
          const bx=cx+canopyR*0.13, by=topY+canopyR*0.28;
          const offs=[[-canopyR*0.08,0],[0,canopyR*0.04],[canopyR*0.08,0],[-canopyR*0.04,canopyR*0.12],[canopyR*0.04,canopyR*0.12]];
          return (
            <g>
              <path d={`M${bx} ${by-canopyR*0.08} L${bx} ${by}`} stroke="#7A5A2E" strokeWidth={1.6}/>
              {offs.map(([dx,dy],i)=>(
                <path key={i} d={`M${bx+dx-canopyR*0.04} ${by+dy} Q${bx+dx} ${by+dy+canopyR*0.12} ${bx+dx+canopyR*0.04} ${by+dy} Q${bx+dx+canopyR*0.016} ${by+dy+canopyR*0.04} ${bx+dx-canopyR*0.016} ${by+dy+canopyR*0.04} Z`}
                  fill="#F2C744"/>
              ))}
            </g>
          );
        })()}
      </g>
    );
  } else if(shape==="bamboo"){
    // Golden Bamboo — three segmented stalks of differing height, each
    // carrying its own leaf tuft. Replaces the generic trunk entirely (see
    // the isBamboo check in the trunk section below).
    const stalkDefs = [
      { dx:-canopyR*0.35, hMul:0.62, w:canopyR*0.13 },
      { dx:0,              hMul:0.86, w:canopyR*0.16 },
      { dx:canopyR*0.33,   hMul:0.5,  w:canopyR*0.12 },
    ];
    { // tallest stalk's top — a real place for a companion to grip
      const tall = stalkDefs[1];
      const tallH = trunkH*0.9 + canopyR*1.35*tall.hMul;
      perchPoint = { x: cx+tall.dx, y: cy-tallH-canopyR*0.06, face:1 };
    }
    crown = grown && (
      <g opacity={opacity}>
        {stalkDefs.map((s,si)=>{
          const h = trunkH*0.9 + canopyR*1.35*s.hMul;
          const topY = cy-h;
          const w = s.w;
          const nodeCount = Math.max(2, Math.round(h/(canopyR*0.42||1)));
          const leafAngles = [-140,-90,-40,10];
          return (
            <g key={si}>
              <rect x={cx+s.dx-w/2} y={topY} width={w} height={h} rx={w*0.4} fill={trunkColor}/>
              <rect x={cx+s.dx-w/2} y={topY} width={w*0.35} height={h} fill="#fff" opacity={0.16}/>
              {Array.from({length:nodeCount-1}).map((_,n)=>{
                const ny = topY + (h/nodeCount)*(n+1);
                return <path key={n} d={`M${cx+s.dx-w/2-0.5} ${ny} Q${cx+s.dx} ${ny-w*0.3} ${cx+s.dx+w/2+0.5} ${ny}`}
                  stroke={shade(trunkColor,-0.35)} strokeWidth={1.2} fill="none" opacity={0.7}/>;
              })}
              {leafAngles.map((deg,i)=>{
                const rad = deg*Math.PI/180, len=canopyR*(0.3+(si%2)*0.06);
                const tipX = cx+s.dx+Math.cos(rad)*len, tipY = topY+Math.sin(rad)*len*0.7-canopyR*0.05;
                return <path key={i} d={`M${cx+s.dx} ${topY+w*0.2} Q${cx+s.dx+Math.cos(rad)*len*0.5} ${topY+Math.sin(rad)*len*0.35} ${tipX} ${tipY} Q${cx+s.dx+Math.cos(rad)*len*0.3} ${topY+Math.sin(rad)*len*0.2+canopyR*0.03} ${cx+s.dx} ${topY+w*0.2} Z`}
                  fill={canopyColor} opacity={0.9}/>;
              })}
            </g>
          );
        })}
      </g>
    );
  } else {
    // Default round canopy — Forest-style clustered lobes with soft highlights.
    // Rainbow Tree swaps the flat fill for a diagonal spectrum gradient so the
    // SAME lobed silhouette reads as an entirely different, sunnier skin.
    const isRainbow = !!activeSkin.magic?.rainbow;
    const rbId = `rb-${gradId}`;
    const fillC = isRainbow ? `url(#${rbId})` : canopyColor;
    perchPoint = { x: cx+canopyR*0.6, y: cy-trunkH-canopyR*1.06, face:1 }; // top of the right side-lobe
    crown = (
      <>
        {isRainbow && (
          <defs>
            <linearGradient id={rbId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%"   stopColor="#FF5C7A"/>
              <stop offset="20%"  stopColor="#FF9C4A"/>
              <stop offset="40%"  stopColor="#FFD34D"/>
              <stop offset="60%"  stopColor="#6FCF7A"/>
              <stop offset="80%"  stopColor="#4FA8E8"/>
              <stop offset="100%" stopColor="#A16FE8"/>
            </linearGradient>
          </defs>
        )}
        {/* broad under-canopy */}
        {progress>0.04&&<ellipse cx={cx} cy={cy-trunkH-canopyR*0.4} rx={canopyR*1.04} ry={canopyR*0.88} fill={fillC} opacity={opacity*0.6}/>}
        {/* side lobes */}
        {progress>0.09&&<>
          <circle cx={cx-canopyR*0.58} cy={cy-trunkH-canopyR*0.5} r={canopyR*0.56} fill={fillC} opacity={opacity*0.85}/>
          <circle cx={cx+canopyR*0.6} cy={cy-trunkH-canopyR*0.54} r={canopyR*0.52} fill={fillC} opacity={opacity*0.85}/>
        </>}
        {/* crown + top lobes */}
        {progress>0.14&&<>
          <circle cx={cx} cy={cy-trunkH-canopyR*0.82} r={canopyR*0.74} fill={fillC} opacity={opacity}/>
          <circle cx={cx-canopyR*0.32} cy={cy-trunkH-canopyR*1.08} r={canopyR*0.4} fill={fillC} opacity={opacity}/>
        </>}
        {/* light catching the upper lobes */}
        {grown&&<>
          <circle cx={cx+canopyR*0.26} cy={cy-trunkH-canopyR*1.04} r={canopyR*0.34} fill="#fff" opacity={0.18}/>
          <circle cx={cx-canopyR*0.52} cy={cy-trunkH-canopyR*0.74} r={canopyR*0.25} fill="#fff" opacity={0.13}/>
          <ellipse cx={cx} cy={cy-trunkH-canopyR*0.18} rx={canopyR*0.7} ry={canopyR*0.28} fill="#000" opacity={0.07}/>
        </>}
      </>
    );
  }

  const isFood = shape==="muffin"||shape==="cupcake"||shape==="cake";
  const isBamboo = shape==="bamboo"; // stalks double as the trunk — see trunk section below
  const isPalm = shape==="palm";
  const isTropicalStem = isPalm||isBamboo||shape==="banana";

  // ── Magical treatment (premium skins) ──
  // Glow behind the canopy + optional crescent moon, gold stars, and sparkles.
  const mg = activeSkin.magic;
  const canopyTopY = cy - trunkH - canopyR*0.7; // rough canopy centre
  const magicGlow = (mg && grown) ? (
    <ellipse cx={cx} cy={canopyTopY} rx={canopyR*Math.min(1.58,1.26+(visualProfile.effectBounds||1)*.2)}
      ry={canopyR*Math.min(1.38,1.08+(visualProfile.effectBounds||1)*.18)} fill={mg.glow} opacity={0.22}>
      <animate attributeName="opacity" values="0.14;0.30;0.14" dur="4s" repeatCount="indefinite"/>
    </ellipse>
  ) : null;
  const magicOverlay = (mg && progress>0.3 && !paused) ? (
    <g>
      {/* glowing crescent moon nestled in the canopy */}
      {mg.moon && (
        <g>
          <circle cx={cx} cy={canopyTopY-canopyR*0.15} r={canopyR*0.42} fill="#FFF3C4" opacity="0.95"/>
          <circle cx={cx+canopyR*0.16} cy={canopyTopY-canopyR*0.22} r={canopyR*0.38} fill={canopyColor}/>
          <circle cx={cx} cy={canopyTopY-canopyR*0.15} r={canopyR*0.6} fill="#FFF3C4" opacity="0.18">
            <animate attributeName="opacity" values="0.10;0.28;0.10" dur="3.5s" repeatCount="indefinite"/>
          </circle>
        </g>
      )}
      {/* gold stars dotted across the canopy */}
      {mg.stars && [[-0.55,-0.2],[0.5,-0.45],[-0.3,-0.7],[0.25,0.1],[0.6,-0.05],[-0.6,-0.55]].map(([dx,dy],i)=>{
        const sx=cx+dx*canopyR, sy=canopyTopY+dy*canopyR, sr=canopyR*(0.09+(i%2)*0.03);
        return (
          <g key={i}>
            <path d={`M${sx},${sy-sr} L${sx+sr*0.3},${sy-sr*0.3} L${sx+sr},${sy} L${sx+sr*0.3},${sy+sr*0.3} L${sx},${sy+sr} L${sx-sr*0.3},${sy+sr*0.3} L${sx-sr},${sy} L${sx-sr*0.3},${sy-sr*0.3} Z`}
              fill="#FFD34D">
              <animate attributeName="opacity" values="0.55;1;0.55" dur={`${2+(i%3)}s`} repeatCount="indefinite" begin={`${(i%4)*0.4}s`}/>
            </path>
          </g>
        );
      })}
      {/* fallen stars resting at the base */}
      {mg.stars && [[-15,-2,0.5],[16,-3,0.8]].map(([dx,dy,sc],i)=>{
        const fx=cx+dx, fy=cy+dy, fr=canopyR*0.12*sc+2;
        return <path key={`fs${i}`} d={`M${fx},${fy-fr} L${fx+fr*0.3},${fy-fr*0.3} L${fx+fr},${fy} L${fx+fr*0.3},${fy+fr*0.3} L${fx},${fy+fr} L${fx-fr*0.3},${fy+fr*0.3} L${fx-fr},${fy} L${fx-fr*0.3},${fy-fr*0.3} Z`} fill="#FFD34D" opacity="0.9">
          <animate attributeName="opacity" values="0.6;1;0.6" dur={`${2.5+i}s`} repeatCount="indefinite"/>
        </path>;
      })}
      {/* sparkles floating around */}
      {mg.sparkle && progress>=1 && [[-1.1,-0.4],[1.0,-0.7],[0.2,-1.2]].map(([dx,dy],i)=>(
        <image key={i} href={emojiAssetUrl("✨")} x={cx+dx*canopyR} y={canopyTopY+dy*canopyR-(large?12:9)} width={large?15:11} height={large?15:11} opacity="0.9">
          <animate attributeName="opacity" values="0.3;1;0.3" dur={`${2.5+i}s`} repeatCount="indefinite" begin={`${i*0.5}s`}/>
        </image>
      ))}
      {/* Enchanted Tree: soft pulsing fireflies (round glow dots, not diamonds —
          keeps it visually distinct from the star-family mystical skins) */}
      {mg.enchanted && [[-0.5,-0.15],[0.55,-0.4],[-0.15,-0.7],[0.35,0.05]].map(([dx,dy],i)=>{
        const fx=cx+dx*canopyR, fy=canopyTopY+dy*canopyR;
        return (
          <g key={`ff${i}`}>
            <circle cx={fx} cy={fy} r={canopyR*0.033} fill="#D8F5A2" opacity="0.9">
              <animate attributeName="opacity" values="0.35;0.95;0.35" dur={`${3+i*0.6}s`} repeatCount="indefinite" begin={`${i*0.5}s`}/>
            </circle>
            <circle cx={fx} cy={fy} r={canopyR*0.07} fill="#D8F5A2" opacity="0.2"/>
          </g>
        );
      })}
      {/* Lightning Tree: a crackling bolt flickers from the canopy to the ground */}
      {mg.storm && (()=>{
        const boltX = cx+canopyR*0.1;
        const d = `M${boltX-canopyR*0.08} ${canopyTopY-canopyR*0.5}
          L${boltX+canopyR*0.08} ${canopyTopY-canopyR*0.1}
          L${boltX-canopyR*0.04} ${canopyTopY+canopyR*0.3}
          L${boltX+canopyR*0.09} ${canopyTopY+canopyR*0.55}
          L${boltX-canopyR*0.03} ${cy-4}`;
        return (
          <g opacity="0">
            <animate attributeName="opacity" values="0;0;1;0.3;1;0;0;0" keyTimes="0;0.38;0.4;0.43;0.46;0.49;0.75;1" dur="5.5s" repeatCount="indefinite"/>
            <path d={d} stroke="#8FB8FF" strokeWidth={canopyR*0.1} fill="none" strokeLinejoin="round" strokeLinecap="round" opacity="0.4"/>
            <path d={d} stroke="#EAF2FF" strokeWidth={canopyR*0.038} fill="none" strokeLinejoin="round" strokeLinecap="round"/>
          </g>
        );
      })()}
    </g>
  ) : null;

  // ── Enhancement layers (tiers stack: 3 includes 2 includes 1) ──────────────
  // One engine for all skins: palette + particle come from the skin, the tier
  // decides which layers switch on. Sized off canopyR so it works at any growth.
  const tier = visualTier;
  const deep  = shade(canopyColor, -0.22);
  const light = shade(canopyColor,  0.30);
  const part  = enhanceParticle(activeSkin);
  const isFlagship = !!activeSkin.flagship;
  const isMythical = activeSkin.collection==="mystical";
  const hasSignatureDetails = isFlagship || isMythical;
  const signatureBack = isFlagship && grown ? <FlagshipTreeDetails
    theme={activeSkin.premiumTheme} cx={cx} baseY={cy} canopyY={canopyTopY}
    r={canopyR} trunkH={trunkH} tier={tier} paused={paused} layer="back"/> :
    isMythical && grown ? <MythicalTreeDetails skinId={activeSkin.id}
      cx={cx} baseY={cy} canopyY={canopyTopY} r={canopyR} trunkH={trunkH}
      tier={tier} paused={paused} layer="back"/> : null;
  const signatureFront = isFlagship && grown ? <FlagshipTreeDetails
    theme={activeSkin.premiumTheme} cx={cx} baseY={cy} canopyY={canopyTopY}
    r={canopyR} trunkH={trunkH} tier={tier} paused={paused} layer="front"/> :
    isMythical && grown ? <MythicalTreeDetails skinId={activeSkin.id}
      cx={cx} baseY={cy} canopyY={canopyTopY} r={canopyR} trunkH={trunkH}
      tier={tier} paused={paused} layer="front"/> : null;
  const classicFront=grown?<ClassicTreeDetails skinId={activeSkin.id} cx={cx} baseY={cy} canopyY={canopyTopY} r={canopyR} tier={tier}/>:null;

  // Tier 1 — Flourish: richer static tree. Shape-aware accents.
  // Flagship skins use their own themed tier layers instead of this generic one.
  const enhT1 = (!hasSignatureDetails && tier>=1 && grown) ? (
    <g opacity={opacity}>
      {shape==="pine" ? (
        <>{[0,1].map(i=>{
          const ly = cy-trunkH - i*canopyR*0.55, lw = canopyR*1.5*(1-i*0.22)*0.55;
          return <polygon key={i} points={`${cx},${ly-canopyR*0.55} ${cx-lw/2},${ly-canopyR*0.06} ${cx+lw/2},${ly-canopyR*0.06}`} fill={deep} opacity={0.5}/>;
        })}</>
      ) : isFood ? (
        <>
          <circle cx={cx-canopyR*0.3} cy={cy-trunkH*0.7-canopyR*0.55} r={canopyR*0.2} fill="#fff" opacity={0.4}/>
          <ellipse cx={cx} cy={cy-trunkH*0.7+canopyR*0.05} rx={canopyR*0.5} ry={canopyR*0.12} fill={deep} opacity={0.28}/>
        </>
      ) : isTropicalStem ? (
        // A soft density tint under the fronds/leaves — subtle, shape-agnostic
        <ellipse cx={isPalm?cx+trunkH*0.30:cx} cy={cy-trunkH-canopyR*0.5} rx={canopyR*0.5} ry={canopyR*0.3} fill={deep} opacity={0.2}/>
      ) : (
        <>
          {/* deep under-lobes = visual density, light top-lobes = catchlight */}
          <circle cx={cx-canopyR*0.42} cy={cy-trunkH-canopyR*0.28} r={canopyR*0.4} fill={deep} opacity={0.5}/>
          <circle cx={cx+canopyR*0.46} cy={cy-trunkH-canopyR*0.32} r={canopyR*0.36} fill={deep} opacity={0.45}/>
          <circle cx={cx+canopyR*0.1}  cy={cy-trunkH-canopyR*0.14} r={canopyR*0.32} fill={deep} opacity={0.4}/>
          <circle cx={cx-canopyR*0.16} cy={cy-trunkH-canopyR*1.16} r={canopyR*0.3}  fill={light} opacity={0.5}/>
          <circle cx={cx+canopyR*0.4}  cy={cy-trunkH-canopyR*0.95} r={canopyR*0.24} fill={light} opacity={0.45}/>
        </>
      )}
      {/* new side branches reaching out of the trunk (not for food, or for
          tropical stems where a sprouting side-branch wouldn't make sense) */}
      {!isFood && !isTropicalStem && trunkH>18 && (
        <g>
          <path d={`M${cx-3} ${cy-trunkH*0.72} q-${6+canopyR*0.12} -3 -${9+canopyR*0.16} -8`} stroke={trunkColor} strokeWidth={2.2} fill="none" strokeLinecap="round"/>
          <path d={`M${cx+3} ${cy-trunkH*0.6} q${5+canopyR*0.1} -2 ${8+canopyR*0.14} -6`} stroke={trunkColor} strokeWidth={2} fill="none" strokeLinecap="round"/>
          <circle cx={cx-(12+canopyR*0.16)} cy={cy-trunkH*0.72-9} r={canopyR*0.22} fill={canopyColor} opacity={opacity*0.85}/>
          <circle cx={cx+(11+canopyR*0.14)} cy={cy-trunkH*0.6-7} r={canopyR*0.18} fill={canopyColor} opacity={opacity*0.8}/>
        </g>
      )}
    </g>
  ) : null;

  // Tier 2 — Living: gentle shedding. (The crown sway is applied in the return.)
  const drawParticle = (k, key, px, py, sz) => {
    if (k==="petal") return <path key={key} d={`M${px} ${py} q${sz} -${sz*0.8} 0 -${sz*1.8} q-${sz} ${sz} 0 ${sz*1.8}`} fill={part.color}/>;
    if (k==="star")  return <path key={key} d={`M${px},${py-sz} L${px+sz*0.3},${py-sz*0.3} L${px+sz},${py} L${px+sz*0.3},${py+sz*0.3} L${px},${py+sz} L${px-sz*0.3},${py+sz*0.3} L${px-sz},${py} L${px-sz*0.3},${py-sz*0.3} Z`} fill={part.color}/>;
    if (k==="sparkle") return <circle key={key} cx={px} cy={py} r={sz*0.5} fill={part.color}/>;
    return <path key={key} d={`M${px} ${py} q${sz*0.9} -${sz*0.9} 0 -${sz*2} q-${sz*0.9} ${sz*1.1} 0 ${sz*2}`} fill={part.color}/>;
  };
  const enhT2 = (!hasSignatureDetails && tier>=2 && grown && !paused && progress>0.25) ? (
    <g>
      {Array.from({length:visualProfile.particleDensity||2}).map((_,i,all)=>{
        const offset=i-(all.length-1)/2;
        const px = cx + offset*canopyR*0.62, py = cy-trunkH-canopyR*0.5;
        const fall = trunkH + canopyR*0.5 + 4;
        const dur = 5.5 + i*1.6, delay = i*2.1;
        return (
          <g key={i} opacity="0">
            <animate attributeName="opacity" values="0;0.85;0.85;0" keyTimes="0;0.12;0.75;1" dur={`${dur}s`} begin={`${delay}s`} repeatCount="indefinite"/>
            <animateTransform attributeName="transform" type="translate"
              values={`0 0; ${8+i*4} ${fall*0.5}; ${-4+i*3} ${fall}`} keyTimes="0;0.5;1"
              dur={`${dur}s`} begin={`${delay}s`} repeatCount="indefinite"
              calcMode="spline" keySplines="0.4 0 0.6 1; 0.4 0 0.6 1"/>
            <g>
              <animateTransform attributeName="transform" type="rotate" values={`0 ${px} ${py};160 ${px} ${py}`} dur={`${dur*0.6}s`} begin={`${delay}s`} repeatCount="indefinite"/>
              {drawParticle(part.kind, `p${i}`, px, py, large?3.4:2.6)}
            </g>
          </g>
        );
      })}
    </g>
  ) : null;

  // Tier 3 — Radiant: visitors, drifting motes, evening glow.
  const tod3 = tier>=3 ? getTimeOfDay() : null;
  const evening = tod3 && (tod3.name==="dusk" || tod3.name==="night");
  const enhGlow = (!hasSignatureDetails && tier>=3 && grown && evening) ? (
    <ellipse cx={cx} cy={canopyTopY} rx={canopyR*1.45} ry={canopyR*1.2} fill={mg?mg.glow:"#FFE9B8"} opacity={0.14}>
      <animate attributeName="opacity" values="0.08;0.18;0.08" dur="5s" repeatCount="indefinite"/>
    </ellipse>
  ) : null;
  const enhT3 = (!hasSignatureDetails && tier>=3 && grown && !paused && progress>0.3) ? (
    <g>
      {/* A companion suited to this skin rests where the shape can actually
          hold it — on the real anchor point that shape's crown computed
          above, not a guessed offset. Ground-dwelling companions (fox,
          panda, …) sit at the base instead. */}
      {(()=>{
        const perch = perchFor(shape);
        const companion = SKIN_COMPANIONS[activeSkin.id];
        const kind = companion ? companion.kind : perch.kind;
        const isGround = !!companion?.ground;
        const B = large ? 1 : 0.72;
        let px, py, f;
        if (isGround) {
          px = cx - canopyR*0.55; py = cy - 2; f = 1;
        } else if (kind === "garnish") {
          px = cx + perch.ax*canopyR; py = (cy - trunkH*0.7) + perch.ay*canopyR; f = perch.face;
        } else if (perchPoint) {
          px = perchPoint.x; py = perchPoint.y; f = perchPoint.face;
        } else {
          px = cx + perch.ax*canopyR; py = (cy - trunkH - canopyR*0.7) + perch.ay*canopyR; f = perch.face;
        }
        return renderCompanion(kind, px, py, f, B, opacity);
      })()}
      {/* drifting motes — fireflies at dusk, pollen by day */}
      {[[-1.15,0.15],[1.05,-0.3]].map(([dx,dy],i)=>(
        <circle key={i} cx={cx+dx*canopyR} cy={canopyTopY+dy*canopyR} r={large?2:1.5}
          fill={evening?"#FFE88A":part.color} opacity="0.7">
          <animate attributeName="cy" values={`${canopyTopY+dy*canopyR};${canopyTopY+dy*canopyR-10};${canopyTopY+dy*canopyR}`} dur={`${4.5+i*1.3}s`} repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0.15;0.8;0.15" dur={`${4.5+i*1.3}s`} repeatCount="indefinite" begin={`${i*0.9}s`}/>
        </circle>
      ))}
      {/* a butterfly loops past on a slow figure-eight */}
      <g opacity="0.9">
        <animateTransform attributeName="transform" type="translate"
          values={`0 0; ${canopyR*0.8} -${canopyR*0.4}; 0 -${canopyR*0.7}; -${canopyR*0.8} -${canopyR*0.3}; 0 0`}
          dur="11s" repeatCount="indefinite" calcMode="spline"
          keySplines="0.4 0 0.6 1;0.4 0 0.6 1;0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.25;0.5;0.75;1"/>
        <g transform={`translate(${cx-canopyR*1.1},${canopyTopY-canopyR*0.9})`}>
          <ellipse rx={large?2.6:2} ry={large?1.6:1.2} fill={part.kind==="petal"?"#F08BB0":"#E8B84B"} transform="rotate(-30)">
            <animate attributeName="rx" values={`${large?2.6:2};${large?1:0.8};${large?2.6:2}`} dur="0.5s" repeatCount="indefinite"/>
          </ellipse>
          <ellipse rx={large?2.6:2} ry={large?1.6:1.2} fill={part.kind==="petal"?"#F4A7C4":"#F0CA6E"} transform="rotate(30)">
            <animate attributeName="rx" values={`${large?1:0.8};${large?2.6:2};${large?1:0.8}`} dur="0.5s" repeatCount="indefinite"/>
          </ellipse>
        </g>
      </g>
    </g>
  ) : null;

  // Tier 2+ crown breathes — a slow sway pivoting where trunk meets crown
  const swayAmount=(visualProfile.motionIntensity||.65)*1.45;
  const swayCrown = (tier>=2 && !paused && grown) ? (
    <g>
      <animateTransform attributeName="transform" type="rotate"
        values={`${-swayAmount} ${cx} ${cy-trunkH*0.3}; ${swayAmount} ${cx} ${cy-trunkH*0.3}; ${-swayAmount} ${cx} ${cy-trunkH*0.3}`}
        dur={`${7.2-(visualProfile.motionIntensity||.65)}s`} repeatCount="indefinite" calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.5;1"/>
      {crown}{enhT1}{magicOverlay}
    </g>
  ) : <g>{crown}{enhT1}{magicOverlay}</g>;

  return (
    <svg {...baseProps}>
      {shadow}
      {magicGlow}
      {signatureBack}
      {enhGlow}
      {/* Trunk — hidden for food items (the wrapper replaces it) and for
          bamboo (its stalks, drawn in the crown above, double as the trunk) */}
      {!isFood && !isBamboo && !isPalm && <g opacity={opacity}>
        <path d={`M${cx-3.6} ${cy-trunkH} Q${cx-4.6} ${cy-trunkH*0.45} ${cx-6} ${cy-3} L${cx-9.5} ${cy} L${cx+9.5} ${cy} L${cx+6} ${cy-3} Q${cx+4.6} ${cy-trunkH*0.45} ${cx+3.6} ${cy-trunkH} Z`} fill={trunkColor}/>
        <path d={`M${cx+1.5} ${cy-trunkH+2} Q${cx+2.8} ${cy-trunkH*0.45} ${cx+4.5} ${cy-2} L${cx+7.5} ${cy} L${cx+9.5} ${cy} L${cx+6} ${cy-3} Q${cx+4.6} ${cy-trunkH*0.45} ${cx+3.6} ${cy-trunkH} Z`} fill="#000" opacity={0.10}/>
        {/* Flourish: bark grain detail */}
        {tier>=1 && trunkH>20 && <path d={`M${cx-1.2} ${cy-trunkH*0.85} q-0.8 ${trunkH*0.3} -1.6 ${trunkH*0.55} M${cx+1.6} ${cy-trunkH*0.7} q0.6 ${trunkH*0.25} 1.2 ${trunkH*0.45}`} stroke={shade(trunkColor,-0.3)} strokeWidth={0.9} fill="none" opacity={0.5} strokeLinecap="round"/>}
      </g>}
      {/* Coconut Palm — a single trunk that leans into the breeze (lean must
          match the frond crown above, so both derive it the same way) */}
      {isPalm && <g opacity={opacity}>
        {(()=>{
          const lean = trunkH*0.30, bw=9, tw=4;
          const topX = cx+lean, topY = cy-trunkH;
          const ctrlX = cx+lean*0.32, ctrlY = cy-trunkH*0.58;
          return (
            <>
              <path d={`M${cx-bw/2} ${cy} Q${ctrlX-bw*0.3} ${ctrlY} ${topX-tw/2} ${topY} L${topX+tw/2} ${topY} Q${ctrlX+bw*0.3} ${ctrlY} ${cx+bw/2} ${cy} Z`} fill={trunkColor}/>
              <path d={`M${cx+bw*0.1} ${cy} Q${ctrlX+bw*0.15} ${ctrlY} ${topX+tw*0.1} ${topY} L${topX+tw/2} ${topY} Q${ctrlX+bw*0.3} ${ctrlY} ${cx+bw/2} ${cy} Z`} fill="#000" opacity={0.12}/>
              {tier>=1 && [0.25,0.45,0.65,0.82].map((t,i)=>{
                const rx = cx + lean*t*t, ry = cy - trunkH*t;
                const w = bw - (bw-tw)*t;
                return <path key={i} d={`M${rx-w*0.55} ${ry+1.5} Q${rx} ${ry-1.2} ${rx+w*0.55} ${ry+1.5}`} stroke={shade(trunkColor,-0.28)} strokeWidth={1.1} fill="none" opacity={0.5}/>;
              })}
            </>
          );
        })()}
      </g>}
      {/* Enchanted Tree: ivy climbing the trunk + a little ring of toadstools
          at the base — this skin's signature, independent of enhancement tier */}
      {mg?.enchanted && grown && <g opacity={opacity}>
        <path d={`M${cx-5} ${cy} Q${cx-8} ${cy-trunkH*0.3} ${cx-3} ${cy-trunkH*0.5} Q${cx+2} ${cy-trunkH*0.7} ${cx-4} ${cy-trunkH*0.92}`}
          stroke="#4F8F5A" strokeWidth={1.6} fill="none" opacity={0.75}/>
        <circle cx={cx-7} cy={cy-trunkH*0.28} r={2.2} fill="#5FAE6E"/>
        <circle cx={cx-1} cy={cy-trunkH*0.62} r={2} fill="#5FAE6E"/>
        <circle cx={cx-5} cy={cy-trunkH*0.85} r={1.8} fill="#5FAE6E"/>
        {[[-13,1.4],[11,1.1]].map(([dx,s],i)=>(
          <g key={i}>
            <path d={`M${cx+dx-4*s} ${cy} Q${cx+dx-4*s} ${cy-5*s} ${cx+dx} ${cy-5*s} Q${cx+dx+4*s} ${cy-5*s} ${cx+dx+4*s} ${cy} Z`} fill="#E8557A"/>
            <rect x={cx+dx-1.2*s} y={cy-2*s} width={2.4*s} height={2.4*s} fill="#F3E9D2"/>
          </g>
        ))}
      </g>}
      {isFood && <rect x={cx-3} y={cy-trunkH*0.5} width={6} height={trunkH*0.5} rx={3} fill="#C9A878" opacity={opacity*0.5}/>}
      {grown && !isFood && <g opacity={opacity*0.9}>
        <path d={`M${cx-14} ${cy} q-1 -5 -3 -7 M${cx-14} ${cy} q1 -6 2 -8`} stroke="#7FB86A" strokeWidth={1.6} fill="none" strokeLinecap="round"/>
        <path d={`M${cx+13} ${cy} q1 -5 3 -6 M${cx+13} ${cy} q-1 -6 -1 -8`} stroke="#8FC479" strokeWidth={1.6} fill="none" strokeLinecap="round"/>
        <ellipse cx={cx+18.5} cy={cy-1} rx={3.2} ry={2.1} fill="#B9C4B4"/>
        <ellipse cx={cx+22} cy={cy-0.5} rx={1.9} ry={1.3} fill="#CBD4C6"/>
      </g>}
      {swayCrown}
      {grown&&<CollectibleTreeFinish skinId={activeSkin.id} shape={shape} cx={cx} baseY={cy}
        canopyY={canopyTopY} r={canopyR} canopyColor={canopyColor} trunkColor={trunkColor}/>}
      {signatureFront}
      {classicFront}
      {grown&&<TreeThemeDetails skinId={activeSkin.id} shape={shape} cx={cx} baseY={cy} canopyY={canopyTopY} r={canopyR} tier={tier}/>}
      {enhT2}
      {enhT3}
      {pauseIcon}
      {!mg && !isFlagship && sparkle}
    </svg>
  );
}

// ── Focus Screen ──────────────────────────────────────────────────────────────
function SubjectSessionAmbience({ subject, paused=false }) {
  const family=getSubjectBackdropFamily(subject);
  const motionStyle=item=>({
    ...item.top&&{top:item.top},...item.right&&{right:item.right},
    ...item.bottom&&{bottom:item.bottom},...item.left&&{left:item.left},
    width:item.size,height:item.size,
    color:subject.color,
    background:`linear-gradient(145deg, rgba(255,255,255,.34), ${subject.color}13)`,
    "--sg-drift-x":item.dx,"--sg-drift-y":item.dy,
    "--sg-return-x":item.rx,"--sg-return-y":item.ry,
    "--sg-drift-rotate":item.rot||"2deg",
    "--sg-drift-duration":`${item.dur}s`,"--sg-drift-delay":`${item.delay}s`,
    "--sg-opacity-low":item.opacityLow,"--sg-opacity-mid":item.opacityMid,"--sg-opacity-high":item.opacityHigh,
  });
  return <div aria-hidden="true" className={`sg-session-atmosphere${paused?" sg-session-paused":""}`}>
    {family.visuals.slice(0,4).map((visual,index)=><span key={`${visual.value}-${index}`}
      className="sg-session-bubble sg-session-symbol" data-focus-symbol={family.id} style={motionStyle(SESSION_SYMBOL_LAYOUT[index])}>
      <span className="sg-session-symbol-core" style={{
        fontSize:visual.kind==="glyph"?18:15,
        fontWeight:visual.kind==="glyph"?750:500,
        fontFamily:visual.kind==="emoji"?'"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif':"Inter,system-ui,sans-serif",
        "--sg-symbol-duration":`${8.5+index*1.1}s`,"--sg-symbol-delay":`${-index*2.3}s`,
      }}>{visual.kind==="dumbbell"?"🏋️":visual.value}</span>
    </span>)}
    {SESSION_GLOW_LAYOUT.map((item,index)=><span key={`glow-${index}`}
      className="sg-session-bubble sg-session-bubble--glow" style={motionStyle(item)}/>)}
  </div>;
}

export function FocusScreen({ subject, subjects=[], onChangeSubject, mode, elapsed, duration, paused, onPause, onEnd, coins, skin, enhance=0,
  presence, currentUser, timerStyle="standard", pomodoro=null, task=null, onSkipBreak, onStartNext,
  sessionId, animationMode="device", animationsDisabled=false, avatar=DEFAULT_CHARACTER }) {
  const isPomodoro=timerStyle==="pomodoro"&&pomodoro;
  const isBreak=!!isPomodoro&&pomodoro.phase==="break";
  const phaseDuration=isPomodoro?pomodoroPhaseSeconds(pomodoro):duration;
  const isTimer   = isPomodoro||mode==="timer";
  const overtime  = !isPomodoro&&isTimer && elapsed > duration;       // studying past the target
  const overSecs  = overtime ? elapsed - duration : 0;
  const overtimePercent = Math.round((elapsed/Math.max(duration,1))*100);
  const progress  = isTimer ? Math.min(elapsed/phaseDuration,1) : Math.min(elapsed/5400,1);
  const remaining = Math.max(phaseDuration-elapsed,0);
  const showModeLabel=isBreak||paused||overtime||isPomodoro;
  // What the big clock shows: countdown until 0, then counts UP as overtime
  const bigTime = isTimer ? (overtime ? `+${fmt(overSecs)}` : fmt(remaining)) : fmt(elapsed);
  const bigColor = paused ? "#8D9990" : isBreak ? "#4F7D68" : (overtime ? "#E08A2B" : subject.color);
  const focusSeconds=isPomodoro
    ? (pomodoro.completedFocusSeconds+(isBreak?0:elapsed))
    : elapsed;
  const focusStages=FOCUS_STAGE_RANGES.map((label,index)=>({label,end:FOCUS_STAGE_ENDS[index]}));
  const foundStageIndex=focusStages.findIndex(stage=>focusSeconds<stage.end);
  const stageIndex=foundStageIndex===-1?focusStages.length-1:foundStageIndex;
  const activeFocusStage=focusStages[stageIndex];
  const equippedSkin=TREE_SKINS.find(entry=>entry.id===skin)||TREE_SKINS[0];
  const customScholar=STARTER_SKIN_IDS.includes(equippedSkin.id);
  const progressionImage=getCharacterProgressionImage(equippedSkin,stageIndex);
  const nextProgressionImage=getCharacterProgressionImage(equippedSkin,Math.min(stageIndex+1,focusStages.length-1));
  const progressionName=equippedSkin.progressionStages?.[stageIndex];
  // The last development stage stays active once its threshold is reached,
  // including after the five-minute test milestone.
  const showProgression=!isBreak&&!!progressionImage;
  const showFinalEvolution=!showProgression&&!isBreak&&!!equippedSkin.finalEvolution
    && stageIndex===focusStages.length-1;
  const stagePercent=Number.isFinite(activeFocusStage.end)?Math.min(100,Math.floor((focusSeconds/activeFocusStage.end)*100)):100;
  const lowPower=animationMode==="device"&&((Number(navigator.hardwareConcurrency)||8)<=4||(Number(navigator.deviceMemory)||8)<=4);
  const stageMotionDisabled=animationsDisabled||lowPower;
  const stageEvent=useFocusStageAdvancement({sessionId,stage:stageIndex,active:!paused&&!isBreak,enabled:!stageMotionDisabled});
  const [stageTransitionPlaying,setStageTransitionPlaying]=useState(false);
  const onStagePlaybackChange=useCallback(playing=>setStageTransitionPlaying(playing),[]);
  const outgoingProgressionImage=stageEvent?getCharacterProgressionImage(equippedSkin,stageEvent.from):null;
  const [subjectPickerOpen,setSubjectPickerOpen]=useState(false);
  const [pendingSubjectId,setPendingSubjectId]=useState(subject.id);
  const subjectWheelRef=useRef(null);
  useEffect(()=>{
    if(!nextProgressionImage||nextProgressionImage===progressionImage)return;
    const image=new Image();
    image.src=nextProgressionImage;
    image.decode?.().catch(()=>{});
  },[nextProgressionImage,progressionImage]);
  useEffect(()=>{
    if(!subjectPickerOpen)return;
    const index=Math.max(0,subjects.findIndex(item=>item.id===pendingSubjectId));
    const frame=requestAnimationFrame(()=>subjectWheelRef.current?.scrollTo({top:index*52,behavior:"auto"}));
    return ()=>cancelAnimationFrame(frame);
  },[subjectPickerOpen,pendingSubjectId,subjects]);
  const openSubjectPicker=()=>{
    if(!paused)onPause();
    setPendingSubjectId(subject.id);
    setSubjectPickerOpen(true);
  };
  const confirmSubject=()=>{
    if(pendingSubjectId!==subject.id)onChangeSubject?.(pendingSubjectId);
    setSubjectPickerOpen(false);
  };
  return (
    <div className={`sg-session-screen sg-focus-anim${isBreak?" sg-break-screen":""}`} style={{...fs.wrap,"--sg-focus-accent":`${subject.color}18`,"--sg-character-scale":equippedSkin.characterImageScale||1}}>
      <div className="sg-session-top" style={fs.topBar}>
        <div style={fs.subjectControl}>
          <div style={fs.subjectChip}><span>{isBreak?"☕":subject.emoji}</span><span style={{marginLeft:6,fontWeight:600}}>{isBreak?"Break":subject.label}</span></div>
          {!isBreak&&subjects.length>1&&<button type="button" style={fs.subjectEditButton} onClick={openSubjectPicker} aria-label="Change subject">✎</button>}
        </div>
        <div style={fs.coinBadge}><AnimatedNumber value={coins} prefix="🪙 "/></div>
      </div>
      {subjectPickerOpen&&<div style={fs.subjectPickerBackdrop} role="dialog" aria-modal="true" aria-label="Choose a subject">
        <div style={fs.subjectPickerCard}>
          <div style={fs.subjectPickerMask}/>
          <div ref={subjectWheelRef} style={fs.subjectWheel} onScroll={event=>{
            const index=Math.max(0,Math.min(subjects.length-1,Math.round(event.currentTarget.scrollTop/52)));
            setPendingSubjectId(subjects[index]?.id||pendingSubjectId);
          }}>
            {subjects.map(item=>{
              const selected=item.id===pendingSubjectId;
              return <button type="button" key={item.id} onClick={()=>setPendingSubjectId(item.id)} style={{...fs.subjectWheelItem,...(selected?fs.subjectWheelItemActive:{})}}>
                <i style={{...fs.subjectDot,background:item.color}}/>{item.label}
              </button>;
            })}
          </div>
          <button type="button" style={fs.subjectDoneButton} onClick={confirmSubject}>Done</button>
        </div>
      </div>}
      {!isBreak&&presence&&<StudyingNow presence={presence} currentUser={currentUser} compact/>}
      {isPomodoro&&<div style={fs.roundLabel} aria-live="polite">Round {pomodoro.round} of {pomodoro.plannedRounds} · {isBreak?"Rest":"Focus"}</div>}
      <div className="sg-session-tree" style={fs.treeArea}>
        {!isBreak&&!customScholar&&<FocusStageBadge stage={stageIndex} event={stageEvent} disabled={stageMotionDisabled} color={subject.color}
          outgoingImage={outgoingProgressionImage} incomingImage={progressionImage}
          imageScale={equippedSkin.characterImageScale||1} onPlaybackChange={onStagePlaybackChange}/>}
        {skin===STUDIO&&!isBreak?<div style={fs.finalEvolutionWrap}><AvatarArt appearance={avatar} stage={stageIndex} style={{height:"100%",maxWidth:"100%"}}/></div>:showProgression
          ? <div className="sg-focus-character-frame" style={fs.finalEvolutionWrap}>
              {customScholar
                ? <CharacterFullBody value={{...avatar,model:equippedSkin.id.endsWith("woman")?"woman":"man"}} stage={stageIndex} style={{width:280,height:420,opacity:paused?.5:1,filter:fs.progressionImage.filter}}/>
                : <ImageAsset src={progressionImage} alt={`${equippedSkin.name} stage ${stageIndex+1}: ${progressionName}`} fetchPriority="high" style={{...fs.progressionImage,opacity:stageTransitionPlaying?0:paused?.5:1,transform:`scale(${equippedSkin.characterImageScale||1})`,transformOrigin:"bottom center"}}/>}
            </div>
          : showFinalEvolution
          ? <div className="sg-focus-character-frame" style={fs.finalEvolutionWrap}>
              <ImageAsset src={equippedSkin.characterImage} alt={`${equippedSkin.name} final evolution`} fetchPriority="high" style={{...fs.finalEvolutionImage,opacity:paused ? .5 : 1,transform:`scale(${equippedSkin.characterImageScale||1})`,transformOrigin:"bottom center"}}/>
              <div style={fs.finalEvolutionLabel}>✨ Final evolution · {equippedSkin.name}</div>
            </div>
          : <TreeSVG progress={isBreak?1:progress} color={subject.color} paused={paused||isBreak} large skin={skin} enhance={enhance}/>
        }
      </div>
      {task&&<div className="sg-focus-task" title={task.title}>Task · {task.title}</div>}
      <div style={fs.focusProgressGroup}>
      <div className="sg-session-time" style={{...fs.time,color:bigColor}} aria-live="off">{bigTime}</div>
      {showModeLabel&&<div className="sg-session-mode" style={fs.modeLabel}>
        {isBreak&&pomodoro.awaitingNext ? "Break complete — begin when you’re ready"
          : isBreak&&paused ? "Break paused"
          : isBreak ? "Rest now — break time never earns coins"
          : paused ? "Paused — your learner is waiting"
          : overtime ? `${overtimePercent}% of original goal completed`
          : `Focus interval · round ${pomodoro.round}`}
      </div>}
      <div style={fs.timelineWrap}>
        <div style={fs.progressTrack}><div style={{...fs.progressFill,width:`${(isBreak?Math.min(progress,1)*100:stagePercent)}%`,background:overtime?"#E0A04B":subject.color}}/></div>
        {!isBreak&&focusStages.slice(0,stageIndex+1).map((stage,index)=>{
          const atEnd=index===stageIndex;
          const position=`${Number.isFinite(stage.end)?Math.min(100,(stage.end/(Number.isFinite(activeFocusStage.end)?activeFocusStage.end:180*60))*100):100}%`;
          return <span key={stage.label} style={{...fs.timelinePoint,left:position,transform:"translateX(-50%)"}}>
            <i style={{...fs.timelineTick,background:subject.color,opacity:atEnd?1:.58}}/>
            <small style={{...fs.timelineLabel,color:subject.color,opacity:atEnd?1:.72}}>Stage {index+1} · {Number.isFinite(stage.end)?`${stage.end/60}m`:'180m+'}</small>
          </span>;
        })}
      </div>
      <div className="sg-session-progress-label" style={{...fs.progressLabel,marginBottom:isBreak?28:6}}>{isBreak
        ? `${Math.max(0,Math.ceil(remaining/60))} min break remaining · no rewards`
        : <>{activeFocusStage.label} · {stagePercent}% complete</>}</div>
      </div>
      {isBreak?<div className="sg-break-actions" style={fs.breakActions}>
        {!pomodoro.awaitingNext&&<button style={{...fs.pauseBtn,background:paused?subject.color:"var(--sg-theme-neutral,#fff)",color:paused?"#fff":subject.color,border:`2px solid ${subject.color}`}} onClick={onPause}>
          <span key={String(paused)} className="timer-state">{paused?"▶ Resume break":"⏸ Pause break"}</span>
        </button>}
        {pomodoro.awaitingNext
          ? <button style={{...fs.pauseBtn,background:subject.color,color:"#fff",border:`2px solid ${subject.color}`}} onClick={onStartNext}>Start next focus round</button>
          : <button style={{...fs.pauseBtn,background:"var(--sg-theme-neutral,#fff)",color:"#4F7D68",border:"2px solid #8EB9A5"}} onClick={onSkipBreak}>Skip break</button>}
        <button style={fs.endBtn} onClick={onEnd}>Finish session</button>
      </div>:<div style={fs.btnRow}>
          <button style={{...fs.pauseBtn,background:paused?subject.color:"var(--sg-theme-neutral,#fff)",color:paused?"#fff":subject.color,border:`2px solid ${subject.color}`}} onClick={onPause}>
            <span key={String(paused)} className="timer-state">{paused?"▶ Resume":"⏸ Pause"}</span>
          </button>
          <button style={fs.endBtn} onClick={onEnd}>{isPomodoro?"Finish focus":"End session"}</button>
        </div>}
      <p className="sg-session-warning" style={fs.warning}>{isBreak?"Start the next round only when you’re ready.":"You can leave this screen safely, but your focused time matters."}</p>
    </div>
  );
}

const fs = {
  wrap:{position:"fixed",inset:0,zIndex:100,display:"flex",flexDirection:"column",alignItems:"center",padding:"0 max(24px,env(safe-area-inset-right)) max(32px,env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left))",overflowY:"auto",overflowX:"hidden",isolation:"isolate"},
  topBar:{position:"relative",zIndex:3,display:"flex",justifyContent:"space-between",alignItems:"center",width:"100%",maxWidth:400,paddingTop:"max(52px,calc(env(safe-area-inset-top) + 18px))"},
  subjectControl:{display:"flex",alignItems:"center",gap:7},
  subjectChip:{display:"flex",alignItems:"center",background:"rgba(255,255,255,0.85)",borderRadius:20,padding:"6px 14px",fontSize:14,fontWeight:500},
  subjectEditButton:{width:31,height:31,padding:"0 0 1px",border:"1px solid rgba(71,83,77,.16)",borderRadius:"50%",background:"var(--sg-theme-neutral,#fff)",boxShadow:"0 2px 7px rgba(29,47,37,.12)",color:"#7B8580",fontFamily:"Segoe UI Symbol, sans-serif",fontSize:20,fontWeight:700,lineHeight:1,cursor:"pointer"},
  coinBadge:{background:"rgba(255,255,255,0.85)",borderRadius:20,padding:"6px 14px",fontSize:14,fontWeight:700},
  subjectPickerBackdrop:{position:"fixed",inset:0,zIndex:12,display:"flex",alignItems:"center",justifyContent:"center",padding:24,background:"rgba(21,36,28,.3)",backdropFilter:"blur(5px)"},
  subjectPickerCard:{position:"relative",width:"min(290px,88vw)",padding:"18px 18px 14px",borderRadius:24,background:"var(--sg-theme-neutral,rgba(255,255,255,.96))",boxShadow:"0 16px 42px rgba(22,45,31,.25)"},
  subjectPickerMask:{position:"absolute",zIndex:2,left:18,right:18,top:70,height:52,borderTop:"1px solid rgba(45,106,79,.2)",borderBottom:"1px solid rgba(45,106,79,.2)",borderRadius:8,pointerEvents:"none"},
  subjectWheel:{height:156,overflowY:"auto",scrollSnapType:"y mandatory",scrollbarWidth:"none",padding:"52px 0",overscrollBehavior:"contain"},
  subjectWheelItem:{width:"100%",height:52,border:0,background:"transparent",display:"flex",alignItems:"center",justifyContent:"center",gap:9,scrollSnapAlign:"center",fontSize:15,fontWeight:650,color:"#9AA39D",cursor:"pointer",transition:"color .16s,transform .16s"},
  subjectWheelItemActive:{color:"#2E5841",transform:"scale(1.04)"},
  subjectDot:{width:10,height:10,borderRadius:"50%",boxShadow:"0 1px 3px rgba(22,43,31,.18)"},
  subjectDoneButton:{width:"100%",marginTop:12,padding:"11px 0",border:0,borderRadius:13,background:"var(--sg-theme-accent,#477F5A)",color:"#fff",fontSize:14,fontWeight:750,cursor:"pointer"},
  treeArea:{position:"relative",zIndex:2,flex:1,display:"flex",alignItems:"center",justifyContent:"center",width:"100%"},
  finalEvolutionWrap:{height:"min(50vh,460px)",width:"min(94vw,410px)",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"flex-end"},
  finalEvolutionImage:{maxWidth:"100%",maxHeight:"calc(100% - 34px)",objectFit:"contain",filter:"drop-shadow(0 12px 18px rgba(25,43,31,.2))"},
  progressionImage:{maxWidth:"100%",maxHeight:"100%",objectFit:"contain",filter:"drop-shadow(0 14px 22px rgba(25,43,31,.22))"},
  finalEvolutionLabel:{flexShrink:0,marginTop:5,whiteSpace:"nowrap",padding:"6px 11px",borderRadius:999,background:"var(--sg-theme-neutral,rgba(255,255,255,.88))",boxShadow:"0 3px 12px rgba(28,50,34,.13)",fontSize:11,fontWeight:800,color:"var(--sg-theme-accent-strong,#35664A)"},
  focusProgressGroup:{position:"relative",zIndex:3,width:"100%",display:"flex",flexDirection:"column",alignItems:"center",transform:"translateY(-12px)"},
  time:{position:"relative",zIndex:3,fontSize:72,fontWeight:900,letterSpacing:"-3px",lineHeight:1,marginBottom:6,transition:"color 0.3s"},
  modeLabel:{position:"relative",zIndex:3,fontSize:15,color:"#666",marginBottom:20,fontWeight:500,textAlign:"center"},
  timelineWrap:{position:"relative",zIndex:3,width:"100%",maxWidth:300,marginBottom:25,borderRadius:10,transformOrigin:"center"},
  progressTrack:{position:"relative",zIndex:1,width:"100%",height:7,background:"rgba(31,93,47,.12)",borderRadius:10,overflow:"hidden"},
  progressFill:{height:"100%",borderRadius:10,transition:"width .65s ease, background .35s ease"},
  progressLabel:{position:"relative",zIndex:3,fontSize:12,color:"#999",marginBottom:28},
  timelinePoint:{position:"absolute",zIndex:2,top:-4,display:"flex",flexDirection:"column",alignItems:"center",gap:4,whiteSpace:"nowrap"},
  timelineTick:{width:4,height:15,borderRadius:2,boxShadow:"0 1px 3px rgba(27,74,39,.15)"},
  timelineLabel:{fontSize:8,fontWeight:800,lineHeight:1},
  btnRow:{position:"relative",zIndex:3,display:"flex",gap:12,width:"100%",maxWidth:320},
  breakActions:{position:"relative",zIndex:3,display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:9,width:"100%",maxWidth:360},
  roundLabel:{position:"relative",zIndex:3,fontSize:11,fontWeight:750,color:"#627168",background:"rgba(255,255,255,.7)",border:"1px solid rgba(255,255,255,.9)",borderRadius:16,padding:"5px 10px",marginTop:10},
  pauseBtn:{flex:1,padding:"14px 0",borderRadius:16,fontSize:15,fontWeight:700,cursor:"pointer",transition:"all 0.2s"},
  endBtn:{flex:1,padding:"14px 0",background:"#fff",border:"2px solid #735D6B",borderRadius:16,fontSize:15,fontWeight:700,color:"#62495A",cursor:"pointer"},
  warning:{position:"relative",zIndex:3,fontSize:11,color:"#bbb",marginTop:16,textAlign:"center"},
};

function ShortSessionConfirm({ onKeepStudying, onDiscard }) {
  const keepButton = useRef(null);
  const discardButton = useRef(null);
  const handleKeys = event => {
    if(event.key === "Escape") {
      event.preventDefault();
      onKeepStudying();
    } else if(event.key === "Tab") {
      if(event.shiftKey && document.activeElement === keepButton.current) {
        event.preventDefault();
        discardButton.current?.focus();
      } else if(!event.shiftKey && document.activeElement === discardButton.current) {
        event.preventDefault();
        keepButton.current?.focus();
      }
    }
  };
  return (
    <div className="lumora-session-confirm-backdrop">
      <div className="lumora-session-confirm" role="alertdialog" aria-modal="true"
        aria-labelledby="short-session-title" aria-describedby="short-session-description" onKeyDown={handleKeys}>
        <h2 id="short-session-title">End this session?</h2>
        <p id="short-session-description">You've studied for less than 5 minutes. Ending now will discard this session.</p>
        <div className="lumora-session-confirm-actions">
          <button ref={keepButton} type="button" autoFocus className="lumora-session-keep" onClick={onKeepStudying}>Keep studying</button>
          <button ref={discardButton} type="button" className="lumora-session-discard" onClick={onDiscard}>Discard session</button>
        </div>
      </div>
    </div>
  );
}

// ── Complete Screen ───────────────────────────────────────────────────────────
// ── Focus-tab ambience ────────────────────────────────────────────────────────
// A quiet little world around the hero tree: a squirrel that dashes behind the
// trunk, leaves drifting from the canopy, grass swaying in the wind, butterflies
// by day and fireflies at night. Two layers — "back" renders behind the tree so
// the squirrel passes behind the trunk; "front" renders over it. All SMIL.
function FocusAmbience({ layer }) {
  const tod = getTimeOfDay();
  const night = tod.name === "night";
  const W = 380, H = 216;
  const base = { position:"absolute", inset:0, width:"100%", height:"100%", pointerEvents:"none" };

  if (layer === "back") return (
    <svg viewBox={`0 0 ${W} ${H}`} style={base} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      {/* Acorn the squirrel stops to inspect */}
      <g transform="translate(54,189)" opacity="0.9">
        <ellipse cx="0" cy="0" rx="2.6" ry="3.2" fill="#B08350"/>
        <path d="M-3 -2.2 Q0 -4.6 3 -2.2 L2.4 -1 Q0 -2.6 -2.4 -1 Z" fill="#7A5230"/>
        <line x1="0" y1="-4.4" x2="0.6" y2="-3" stroke="#7A5230" strokeWidth="0.9"/>
      </g>
      {/* Squirrel — dashes in, stops at the acorn, darts behind the trunk, exits */}
      <g opacity="0.94">
        <animateTransform attributeName="transform" type="translate"
          values="-50 0; 48 0; 48 0; -50 0; -50 0"
          keyTimes="0; 0.18; 0.58; 0.80; 1"
          dur="19s" repeatCount="indefinite" calcMode="linear"/>
        <g transform="translate(0,190)">
          <animateTransform attributeName="transform" type="translate" values="0 0; 0 -2; 0 0" dur="0.4s" repeatCount="indefinite" additive="sum"/>
          {/* bushy two-tone tail with a flick */}
          <g>
            <animateTransform attributeName="transform" type="rotate" values="-4 -9 -7; 7 -9 -7; -4 -9 -7" dur="1.1s" repeatCount="indefinite"/>
            <path d="M-9 -7 q-10 -9 -4 -18 q10 -7 12 3" fill={night?"#6E4A34":"#8A5A3B"}/>
            <path d="M-10 -10 q-6 -7 -2 -13 q6 -4 8 2" fill={night?"#87613F":"#A0714F"} opacity="0.75"/>
          </g>
          {/* haunch + body + chest */}
          <circle cx="-3" cy="-5" r="5.4" fill={night?"#87613F":"#A0714F"}/>
          <ellipse cx="2" cy="-6" rx="6.4" ry="5" fill={night?"#87613F":"#A0714F"}/>
          <ellipse cx="5" cy="-4.4" rx="2.6" ry="3" fill={night?"#A88A62":"#C9A87E"} opacity="0.85"/>
          {/* head, ear (with inner), eye, nose */}
          <circle cx="8" cy="-10" r="4.4" fill={night?"#87613F":"#A0714F"}/>
          <circle cx="9.6" cy="-13.9" r="1.7" fill={night?"#6E4A34":"#8A5A3B"}/>
          <circle cx="9.6" cy="-13.9" r="0.8" fill={night?"#A88A62":"#C9A87E"}/>
          <circle cx="9.6" cy="-10.4" r="0.85" fill="#2b2b20"/>
          <circle cx="9.85" cy="-10.65" r="0.3" fill="#fff"/>
          <circle cx="12.2" cy="-9.2" r="0.7" fill={night?"#4A3324":"#5E4327"}/>
          {/* legs + little front paw raised toward the acorn */}
          <ellipse cx="-4" cy="-0.8" rx="2.2" ry="1.3" fill={night?"#6E4A34":"#8A5A3B"}/>
          <ellipse cx="4" cy="-0.8" rx="2" ry="1.2" fill={night?"#6E4A34":"#8A5A3B"}/>
          <ellipse cx="9" cy="-6" rx="1.4" ry="0.9" fill={night?"#6E4A34":"#8A5A3B"} transform="rotate(-30 9 -6)"/>
        </g>
      </g>
      {/* back grass tufts, peeking out either side of the mound */}
      {[[34,198,0],[338,196,0.6],[64,203,1.1]].map(([gx,gy,d],i)=>(
        <g key={i} opacity="0.55">
          <animateTransform attributeName="transform" type="rotate"
            values={`-3 ${gx} ${gy}; 3 ${gx} ${gy}; -3 ${gx} ${gy}`} dur={`${3.4+i*0.7}s`} begin={`${d}s`} repeatCount="indefinite"/>
          <path d={`M${gx} ${gy} q-2 -8 -4 -10 M${gx} ${gy} q0 -9 1 -12 M${gx} ${gy} q3 -7 5 -9`}
            stroke={night?"#4A6A50":"#7FB86A"} strokeWidth="1.6" fill="none" strokeLinecap="round"/>
        </g>
      ))}
      {/* a tiny mushroom + pebbles by the mound's edge */}
      <g transform="translate(336,201)" opacity="0.85">
        <rect x="-1.4" y="-3.6" width="2.8" height="4" rx="1.2" fill="#EFE3CE"/>
        <path d="M-4.4 -3 Q0 -8.4 4.4 -3 Q0 -1.6 -4.4 -3 Z" fill={night?"#B05A50":"#D96C5A"}/>
        <circle cx="-1.6" cy="-4.6" r="0.7" fill="#fff" opacity="0.85"/>
        <circle cx="1.4" cy="-4" r="0.5" fill="#fff" opacity="0.85"/>
      </g>
      {[[36,205,2.2],[44,207,1.4],[348,206,1.8]].map(([px,py,pr],i)=>(
        <ellipse key={i} cx={px} cy={py} rx={pr} ry={pr*0.6} fill={night?"#5A6A60":"#B9C4B4"} opacity="0.7"/>
      ))}
    </svg>
  );

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{...base,zIndex:2}} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      {/* Dappled light pools breathing on the ground (day only) */}
      {!night && [[150,200,26,0],[248,196,20,3.5]].map(([dx,dy,dr,d],i)=>(
        <ellipse key={i} cx={dx} cy={dy} rx={dr} ry={dr*0.32} fill="#FFF6D8">
          <animate attributeName="opacity" values="0.05;0.22;0.05" dur="8s" begin={`${d}s`} repeatCount="indefinite"/>
        </ellipse>
      ))}

      {/* Bird visitor — glides down from the canopy, pecks about, flies off */}
      <g opacity="0.95">
        <animateTransform attributeName="transform" type="translate"
          values="58 -170; 0 0; 0 0; 58 -170; 58 -170"
          keyTimes="0; 0.10; 0.62; 0.74; 1" dur="27s" repeatCount="indefinite"
          calcMode="spline" keySplines="0.3 0 0.4 1;0 0 1 1;0.5 0 0.7 1;0 0 1 1"/>
        <g transform="translate(320,192)">
          {/* peck: quick tilt forward, twice, then look up */}
          <animateTransform attributeName="transform" type="rotate"
            values="0 0 2; 0 0 2; 24 0 2; 0 0 2; 24 0 2; 0 0 2; -8 0 2; 0 0 2"
            keyTimes="0;0.3;0.36;0.42;0.48;0.54;0.7;1" dur="6.5s" repeatCount="indefinite" additive="sum"/>
          <path d="M-5.5 0.3 L-3.4 -0.8 Q-1.6 -2.6 1.4 -2.4 Q4.6 -2 5.8 -0.4 Q4.8 1.8 1 2.1 Q-1.8 2.2 -3.4 1.3 Z" fill={night?"#5A6A78":"#6E8898"}/>
          <path d="M-5.5 0.3 L-3.6 1.1 L-3.6 -0.6 Z" fill={night?"#5A6A78":"#6E8898"}/>
          <path d="M-2 1.4 Q1 2 4 1 Q1.4 2.4 -1 2 Z" fill={night?"#7A8A98":"#A6BCC8"}/>
          <circle cx="5.4" cy="-1.6" r="1.9" fill={night?"#5A6A78":"#6E8898"}/>
          <path d="M7.1 -1.7 L8.8 -1.2 L7 -0.7 Z" fill="#E8A23A"/>
          <circle cx="5.8" cy="-2" r="0.42" fill="#fff" opacity="0.9"/>
          <path d="M0.4 -1.2 q-2.4 -3.6 -5.6 -4.4 q1.6 3.6 4 4.8 z" fill={night?"#4A5A66":"#5A7484"}/>
          <ellipse cx="-1" cy="2.4" rx="0.7" ry="1" fill="#B08350"/>
          <ellipse cx="2" cy="2.4" rx="0.7" ry="1" fill="#B08350"/>
        </g>
      </g>

      {/* Falling leaves — spawn near the canopy, sway down, fade at the ground */}
      {[[86,44,"#7FB86A",7,0],[292,58,"#F4C04B",9,2.4],[108,70,"#9BC46A",8,4.8],[304,40,"#E0955A",10,6.5],[72,36,"#C4906A",11,9]].map(([lx,ly,c,dur,d],i)=>(
        <g key={i}>
          <animateTransform attributeName="transform" type="translate"
            values={`0 0; ${i%2?14:-12} ${(190-ly)*0.5}; ${i%2?-6:10} ${190-ly}`}
            dur={`${dur}s`} begin={`${d}s`} repeatCount="indefinite" calcMode="spline"
            keySplines="0.4 0 0.6 1; 0.4 0 0.6 1" keyTimes="0;0.5;1"/>
          <g transform={`translate(${lx},${ly})`}>
            <path d="M0 0 q3.4 -3 0 -7.4 q-3.4 4.4 0 7.4" fill={c} opacity="0.85">
              <animateTransform attributeName="transform" type="rotate" values="0;150;330" dur={`${dur*0.6}s`} begin={`${d}s`} repeatCount="indefinite"/>
              <animate attributeName="opacity" values="0;0.85;0.85;0" keyTimes="0;0.12;0.82;1" dur={`${dur}s`} begin={`${d}s`} repeatCount="indefinite"/>
            </path>
          </g>
        </g>
      ))}

      {/* Day/dusk: butterflies wandering · Night: fireflies pulsing */}
      {!night ? [[76,96,"#E8A7C4",13,0],[304,84,"#A7C4E8",16,3]].map(([bx,by,c,dur,d],i)=>(
        <g key={i} opacity="0.8">
          <animateTransform attributeName="transform" type="translate"
            values={i===0?"0 0; 14 -14; 26 4; 10 14; 0 0":"0 0; -14 -14; -26 4; -10 14; 0 0"} dur={`${dur}s`} begin={`${d}s`} repeatCount="indefinite"
            calcMode="spline" keySplines="0.4 0 0.6 1;0.4 0 0.6 1;0.4 0 0.6 1;0.4 0 0.6 1" keyTimes="0;0.25;0.5;0.75;1"/>
          <g transform={`translate(${bx},${by})`}>
            <ellipse cx="-2.4" cy="0" rx="2.6" ry="3.6" fill={c}>
              <animate attributeName="rx" values="2.6;0.7;2.6" dur="0.5s" repeatCount="indefinite"/>
            </ellipse>
            <ellipse cx="2.4" cy="0" rx="2.6" ry="3.6" fill={c}>
              <animate attributeName="rx" values="2.6;0.7;2.6" dur="0.5s" repeatCount="indefinite"/>
            </ellipse>
            <rect x="-0.7" y="-3" width="1.4" height="6" rx="0.7" fill="#5A4A3A"/>
          </g>
        </g>
      )) : [[96,110,0],[286,92,1.2],[210,132,2.1]].map(([fx,fy,d],i)=>(
        <circle key={i} cx={fx} cy={fy} r="1.6" fill="#ffe88a">
          <animate attributeName="opacity" values="0.15;0.95;0.15" dur={`${2.6+i*0.8}s`} begin={`${d}s`} repeatCount="indefinite"/>
          <animate attributeName="cy" values={`${fy};${fy-12};${fy}`} dur={`${6+i}s`} begin={`${d}s`} repeatCount="indefinite"/>
        </circle>
      ))}

      {/* Drifting pollen motes rising through the light (day only) */}
      {!night && [[88,150,0],[292,168,2],[108,120,4],[278,140,6]].map(([px,py,d],i)=>(
        <circle key={i} cx={px} cy={py} r="1.1" fill="#FFF3C4">
          <animate attributeName="cy" values={`${py};${py-34}`} dur={`${9+i*2}s`} begin={`${d}s`} repeatCount="indefinite"/>
          <animate attributeName="cx" values={`${px};${px+(i%2?8:-8)};${px}`} dur={`${5+i}s`} begin={`${d}s`} repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0;0.6;0" dur={`${9+i*2}s`} begin={`${d}s`} repeatCount="indefinite"/>
        </circle>
      ))}

      {/* Occasional wind streaks — two soft curves that breathe through */}
      {[[42,88,0],[278,128,4.5]].map(([wx,wy,d],i)=>(
        <path key={i} d={`M${wx} ${wy} q22 -7 44 0 q14 5 26 -2`} stroke={night?"#9fb4e8":"#B9CFC2"} strokeWidth="1.4"
          fill="none" strokeLinecap="round" opacity="0">
          <animate attributeName="opacity" values="0;0;0.4;0" keyTimes="0;0.55;0.72;1" dur="9s" begin={`${d}s`} repeatCount="indefinite"/>
          <animateTransform attributeName="transform" type="translate" values="0 0; 26 0" dur="9s" begin={`${d}s`} repeatCount="indefinite"/>
        </path>
      ))}

      {/* front grass + two tiny flowers at the mound's lip */}
      {[[34,207,0.3],[64,206,0.9],[316,210,1.5],[346,206,2.1]].map(([gx,gy,d],i)=>(
        <g key={i} opacity="0.7">
          <animateTransform attributeName="transform" type="rotate"
            values={`-4 ${gx} ${gy}; 4 ${gx} ${gy}; -4 ${gx} ${gy}`} dur={`${3+i*0.6}s`} begin={`${d}s`} repeatCount="indefinite"/>
          <path d={`M${gx} ${gy} q-2 -8 -4 -11 M${gx} ${gy} q0 -10 1 -13 M${gx} ${gy} q3 -8 5 -10`}
            stroke={night?"#557A5C":"#8FC479"} strokeWidth="1.7" fill="none" strokeLinecap="round"/>
        </g>
      ))}
      {[[88,204,"#F4A7B9"],[292,203,"#F4C04B"]].map(([fx,fy,c],i)=>(
        <g key={i} opacity="0.85">
          <animateTransform attributeName="transform" type="rotate"
            values={`-3 ${fx} ${fy+6}; 3 ${fx} ${fy+6}; -3 ${fx} ${fy+6}`} dur={`${3.6+i}s`} repeatCount="indefinite"/>
          <line x1={fx} y1={fy+6} x2={fx} y2={fy} stroke={night?"#557A5C":"#8FC479"} strokeWidth="1.3"/>
          {[0,90,180,270].map(a=>(
            <circle key={a} cx={fx+Math.cos(a*Math.PI/180)*2.2} cy={fy+Math.sin(a*Math.PI/180)*2.2} r="1.7" fill={c}/>
          ))}
          <circle cx={fx} cy={fy} r="1.3" fill="#FFF3C4"/>
        </g>
      ))}
    </svg>
  );
}

function CompleteScreen({ subject, secs, pendingId, syncError, coinsEarned, streak, streakExtended, timerMode, pomodoro, task, onCompleteTask, onDismiss }) {
  // Coin count-up: 0 → coinsEarned over ~0.9s with ease-out, starting after the pop-in
  const [shownCoins, setShownCoins] = useState(0);
  useEffect(()=>{
    if(coinsEarned<=0){ setShownCoins(0); return; }
    let raf, start=null;
    const D=900, DELAY=350;
    const tick = t => {
      if(start===null) start=t;
      const el = t-start-DELAY;
      if(el<0){ raf=requestAnimationFrame(tick); return; }
      const p = Math.min(el/D, 1);
      setShownCoins(Math.round(coinsEarned * (1-Math.pow(1-p,3)))); // ease-out cubic
      if(p<1) raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(raf);
  },[coinsEarned]);

  // One-shot confetti burst: subject colour + gold + leaf green
  const confetti = Array.from({length:14},(_,i)=>({
    left: 6+((i*61)%88),                       // % across the card
    delay: (i%7)*0.06,
    color: [subject.color,"#F4C04B","#7FB86A","#F4A7B9"][i%4],
    k:`cf${i}`,
  }));

  return (
    <div style={cs.wrap} className="sg-overlay-anim">
      <div style={{...cs.card,position:"relative",overflow:"hidden"}} className="sg-pop-anim">
        {confetti.map(c=>(
          <span key={c.k} className="sg-confetti"
            style={{left:`${c.left}%`,background:c.color,animationDelay:`${c.delay}s`}}/>
        ))}
        <div style={{fontSize:60,marginBottom:8}} className="sg-bounce-in">✨</div>
        <h2 style={cs.title}>Growth saved!</h2>
        <p style={cs.sub}>Your {subject.label} session helped your learner grow.</p>
        <div style={{...cs.stat,color:subject.color}}>{fmtMins(secs)}</div>
        {timerMode==="pomodoro"&&pomodoro&&<div style={cs.pomodoroSummary}>
          {pomodoro.completedRounds} of {pomodoro.plannedRounds} focus rounds completed
        </div>}
        <div style={cs.coinRow} role="status"><span style={cs.coin}>{pendingId?(syncError?"Sync failed · "+syncError:"Saved on this device · coins pending sync"):"🪙 +"+shownCoins+" coins earned"}</span>{pendingId&&!syncError&&<button type="button" style={{...fs.endBtn,flex:"none",padding:"8px 14px",minHeight:44}} onClick={()=>window.dispatchEvent(new Event("lumora-study-queued"))}>Retry</button>}</div>
        {streak>0 && (
          <div className="sg-streak-pop"
            style={{...cs.streakPill,...(streakExtended?cs.streakPillHot:{})}}>
            🔥 {streak}-day streak{streakExtended?" — extended!":""}
          </div>
        )}
        {task&&<div style={cs.taskCard}>
          <div style={cs.taskCopy}>Task · {task.title}</div>
          <button style={cs.taskButton} onClick={onCompleteTask}>Mark complete</button>
        </div>}
        <button style={{...cs.btn,background:subject.color}} onClick={onDismiss}>Back to Focus</button>
      </div>
    </div>
  );
}

const cs = {
  wrap:{position:"fixed",inset:0,zIndex:200,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"center",justifyContent:"center",padding:20},
  card:{background:"var(--sg-theme-neutral,#fff)",borderRadius:24,padding:"36px 28px",textAlign:"center",maxWidth:320,width:"100%",boxShadow:"0 16px 48px rgba(0,0,0,0.2)"},
  title:{fontSize:24,fontWeight:800,color:"#1a1a2e",margin:"0 0 8px"},
  sub:{fontSize:14,color:"#888",margin:"0 0 20px"},
  stat:{fontSize:48,fontWeight:900,letterSpacing:"-2px",marginBottom:8},
  pomodoroSummary:{fontSize:11.5,color:"#718078",margin:"-3px 0 10px"},
  coinRow:{marginBottom:14},
  coin:{display:"inline-block",background:"#FFF8E7",border:"1px solid #F0D060",borderRadius:20,padding:"6px 16px",fontSize:14,fontWeight:600,color:"#B8860B",minWidth:150},
  streakPill:{display:"inline-block",background:"#F5F7F2",border:"1.5px solid #E0E8DC",borderRadius:20,padding:"7px 16px",fontSize:13.5,fontWeight:700,color:"#666",marginBottom:22},
  streakPillHot:{background:"linear-gradient(180deg,#FFF4E0,#FFE9C4)",borderColor:"#F4C04B",color:"#B8741A",boxShadow:"0 2px 10px rgba(244,162,58,0.25)"},
  taskCard:{display:"flex",alignItems:"center",gap:8,background:"#F3F7F2",border:"1px solid #DFE8DC",borderRadius:12,padding:"8px 9px",margin:"0 0 11px",textAlign:"left"},
  taskCopy:{flex:1,minWidth:0,fontSize:11,color:"#64736A",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},
  taskButton:{minHeight:34,border:"1px solid #C7DCCB",borderRadius:10,background:"var(--sg-theme-neutral,#fff)",color:"var(--sg-theme-accent-strong,#2D6A4F)",fontSize:10.5,fontWeight:750,padding:"6px 9px",cursor:"pointer",whiteSpace:"nowrap"},
  btn:{display:"block",width:"100%",padding:"14px 0",border:"none",borderRadius:14,fontSize:16,fontWeight:700,color:"#fff",cursor:"pointer"},
};

// ── Add Subject Modal ─────────────────────────────────────────────────────────
function SubjectManager({subjects,selected,focusEditId,onSelect,onEdit,onAdd,onTargets,onClose}) {
  const dialogRef=useRef(null);
  const editTriggerRef=useRef(null);
  useLayoutEffect(()=>{
    const dialog=dialogRef.current;
    dialog.showModal();
    editTriggerRef.current?.focus();
    return ()=>{if(dialog.open)dialog.close();};
  },[]);
  return <dialog ref={dialogRef} className="lumora-subject-dialog" aria-labelledby="manage-subjects-title"
    onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="lumora-subject-form">
      <header className="lumora-subject-manager-heading">
        <h2 id="manage-subjects-title">Subjects</h2>
        <DialogCloseButton autoFocus aria-label="Close subjects" onClick={onClose}/>
      </header>
      <ul className="lumora-subject-manager-list">
        {subjects.map(item=><li key={item.id}>
          <button type="button" className="lumora-subject-manager-item" aria-pressed={item.id===selected}
            onClick={()=>onSelect(item.id)}>
            <span aria-hidden="true">{item.emoji}</span><span>{item.label}</span>
            {item.id===selected&&<span aria-hidden="true">✓</span>}
          </button>
          <button type="button" className="lumora-subject-manager-edit" aria-label={"Edit "+item.label}
            ref={item.id===focusEditId?editTriggerRef:null} onClick={()=>onEdit(item)}>Edit</button>
        </li>)}
      </ul>
      <div className="lumora-subject-manager-actions">
        <button type="button" className="lumora-subject-add" onClick={onAdd}>＋ Add subject</button>
        <button type="button" onClick={onTargets}>Weekly targets</button>
      </div>
    </div>
  </dialog>;
}

function AddSubjectModal({ onAdd, onClose, onCancel=onClose, existing, subject=null, onSave, onRemove }) {
  const dialogRef=useRef(null);
  const headingRef=useRef(null);
  const removeConfirmRef=useRef(null);
  const [customColourOpen,setCustomColourOpen]=useState(false);
  const [label,setLabel]=useState(subject?.label||"");
  const [emoji,setEmoji]=useState(subject?.emoji||"📝");
  const [color,setColor]=useState(subject?.color||"#00FF8E");
  const [err,setErr]=useState("");
  const [confirmRemove,setConfirmRemove]=useState(false);
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    const dialog=dialogRef.current;
    dialog.showModal();
    headingRef.current.focus();
    return ()=>{if(dialog.open)dialog.close();};
  },[]);

  useEffect(()=>{
    if(confirmRemove)removeConfirmRef.current?.focus();
  },[confirmRemove]);

  async function submit(event) {
    event.preventDefault();
    if(busy||confirmRemove)return;
    const t=capitalizeSubjectLabel(label);
    if(!t){setErr("Enter a name.");return;}
    if(t.length>18){setErr("Use 18 characters or fewer.");return;}
    if(existing.some(item=>item.id!==subject?.id&&item.label.toLowerCase()===t.toLowerCase())){
      setErr("A subject with that name already exists.");return;
    }
    setErr("");setBusy(true);
    const saved=subject
      ? await onSave({...subject,label:t,emoji,color})
      : await onAdd({id:"custom_"+Date.now(),label:t,emoji,color});
    if(saved){onClose();return;}
    setBusy(false);setErr("Couldn’t save the subject. Try again.");
  }

  async function remove() {
    if(!onRemove||busy)return;
    setErr("");setBusy(true);
    if(await onRemove(subject.id)){onClose();return;}
    setBusy(false);setErr("Couldn’t remove the subject. Try again.");
  }

  return (
    <dialog ref={dialogRef} className="sg-add-subject-modal lumora-subject-dialog"
      aria-labelledby="lumora-subject-dialog-title" onCancel={event=>{event.preventDefault();if(!busy)onCancel();}}
      onClick={event=>{if(!busy&&event.target===event.currentTarget)onCancel();}}>
      <form className="lumora-subject-form" onSubmit={submit}>
        <header className="lumora-subject-manager-heading">
          <h2 id="lumora-subject-dialog-title" ref={headingRef} tabIndex={-1}>
            {subject?"Edit subject":"Add subject"}
          </h2>
          <DialogCloseButton aria-label={subject?"Close edit subject":"Close add subject"} disabled={busy} onClick={onCancel}/>
        </header>
        {confirmRemove?<div className="lumora-subject-confirm">
          <p ref={removeConfirmRef} tabIndex={-1}><strong>Remove {subject.label}?</strong></p>
          <p>Your past study sessions will stay in your history.</p>
          <div className="lumora-subject-form-actions">
            <button type="button" style={am.cancelBtn} disabled={busy}
              onClick={()=>{setConfirmRemove(false);setErr("");headingRef.current.focus();}}>Keep subject</button>
            <button type="button" className="lumora-subject-remove" disabled={busy} onClick={remove}>Remove subject</button>
          </div>
        </div>:<>
          <label htmlFor="lumora-subject-name" style={am.lbl}>Name</label>
          <input id="lumora-subject-name" style={{...am.input,...(err?am.inputErr:{})}} placeholder="e.g. Chemistry"
            disabled={busy} value={label} onChange={event=>{setLabel(event.target.value);setErr("");}} maxLength={18}/>
          <p style={am.lbl}>Emoji</p>
          <div role="group" aria-label="Subject emoji" style={am.emojiGrid}>{EMOJI_OPTIONS.map(em=>(
            <button type="button" key={em} aria-pressed={emoji===em} disabled={busy}
              style={{...am.emojiBtn,...(emoji===em?am.emojiOn:{})}} onClick={()=>setEmoji(em)}>{em}</button>
          ))}</div>
          <p style={am.lbl}>Colour</p>
          <div role="group" aria-label="Subject colour" style={am.colorRow}>{COLOR_OPTIONS.map(c=>(
            <button type="button" key={c} aria-label={"Select colour "+c} disabled={busy}
              aria-pressed={color.toLowerCase()===c.toLowerCase()} className="lumora-colour-swatch" style={{...am.swatch,background:c}}
              onClick={()=>{setColor(c);setCustomColourOpen(false);}}/>
          ))}<button type="button" aria-label="Choose custom colour" aria-expanded={customColourOpen} disabled={busy}
            onClick={()=>setCustomColourOpen(open=>!open)}
            className="lumora-colour-swatch lumora-colour-custom" style={am.swatch}/></div>
          {customColourOpen&&<SubjectColourPicker color={color} onChange={setColor}/>}
          <div className="lumora-subject-form-actions">
            <button type="button" style={am.cancelBtn} disabled={busy} onClick={onCancel}>Cancel</button>
            <button type="submit" className="lumora-subject-submit" style={am.addBtn} disabled={busy}>{busy?"Saving…":subject?"Save changes":"Add subject"}</button>
          </div>
          {onRemove&&<button type="button" className="lumora-subject-remove-link" disabled={busy}
            onClick={()=>{setConfirmRemove(true);setErr("");}}>Remove subject</button>}
        </>}
        {err&&<p role="alert" style={am.err}>{err}</p>}
      </form>
    </dialog>
  );
}

const am = {
  lbl:{fontSize:12,fontWeight:600,color:"#888",margin:"12px 0 6px"},
  input:{display:"block",width:"100%",padding:"10px 12px",border:"1.5px solid #E0E8DC",borderRadius:10,fontSize:14,outline:"none",boxSizing:"border-box"},
  inputErr:{borderColor:"#E07B54"},
  err:{color:"#E07B54",fontSize:12,margin:"4px 0 0"},
  emojiGrid:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(32px,1fr))",gap:4},
  emojiBtn:{minWidth:0,minHeight:34,display:"grid",placeItems:"center",background:"#f5f5f5",border:"1.5px solid transparent",borderRadius:8,padding:"4px 2px",fontSize:18,lineHeight:1,fontFamily:'"Segoe UI Emoji","Apple Color Emoji",sans-serif',cursor:"pointer"},
  emojiOn:{border:"1.5px solid var(--sg-theme-accent,#2D6A4F)",background:"var(--sg-theme-accent-wash,#E8F5EE)"},
  colorRow:{display:"flex",flexWrap:"wrap",gap:8},
  swatch:{width:28,height:28,borderRadius:"50%",border:"2px solid transparent",cursor:"pointer"},
  cancelBtn:{flex:1,padding:"11px 0",background:"#f5f5f5",border:"none",borderRadius:12,fontSize:14,fontWeight:600,color:"#666",cursor:"pointer"},
  addBtn:{flex:2,padding:"11px 0",border:"none",borderRadius:12,fontSize:14,fontWeight:700,color:"#fff",background:"var(--sg-theme-accent-strong,#63317D)",cursor:"pointer"},
};

// ── Coin Shop ─────────────────────────────────────────────────────────────────
// Shop cards used to mount every animated SVG at once. That meant dozens of
// off-screen SMIL timelines were still repainting while the sheet scrolled.
// First-mount cards near the viewport, keep their SVG in the DOM afterward,
// and freeze off-screen/scrolling animation timelines. Keeping a stable SVG
// avoids mobile WebKit dropping a re-created skin while its sheet is scrolling.
function LazyShopTree({ skin, enhance=0, scrolling=false }) {
  if(skin.characterImage)return <div style={{height:220,width:"100%",position:"relative",overflow:"hidden",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
    <ImageAsset src={getCharacterCardImage(skin)} alt="" loading="lazy" fetchPriority="low" style={{maxWidth:"100%",height:"218px",objectFit:"contain",objectPosition:"center bottom",filter:"drop-shadow(0 7px 9px rgba(35,43,36,.16))",transform:`scale(${skin.characterImageScale||1})`,transformOrigin:"bottom center"}}/>
  </div>;
  const hostRef=useRef(null);
  const [nearViewport,setNearViewport]=useState(false);
  const [mounted,setMounted]=useState(false);
  useEffect(()=>{
    const host=hostRef.current;
    if(!host)return;
    if(typeof IntersectionObserver==="undefined"){setNearViewport(true);setMounted(true);return;}
    const observer=new IntersectionObserver(([entry])=>{
      const visible=!!entry?.isIntersecting;
      setNearViewport(visible);
      if(visible)setMounted(true);
    },{rootMargin:"180px 0px"});
    observer.observe(host);
    return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const svg=hostRef.current?.querySelector("svg");
    if(!svg)return;
    const sync=()=>{
      try{
        if(scrolling||!nearViewport||document.hidden)svg.pauseAnimations?.();
        else svg.unpauseAnimations?.();
      }catch{}
    };
    sync();
    document.addEventListener("visibilitychange",sync);
    return()=>document.removeEventListener("visibilitychange",sync);
  },[nearViewport,scrolling,mounted]);
  return <div ref={hostRef} style={{height:108,width:"100%",position:"relative",overflow:"hidden"}}>
    {mounted
      ? <div style={{position:"absolute",left:"50%",bottom:0,width:160,height:180,transform:"translateX(-50%) scale(.48)",transformOrigin:"bottom center"}}>
          <TreeSVG progress={0.7} color={skin.canopy||"#56B68B"} paused={false} skin={skin.id} enhance={enhance}/>
        </div>
      : <div className="sg-skeleton" style={{width:66,height:58,borderRadius:"50% 50% 42% 42%",animation:"none",opacity:.55}}/>}
  </div>;
}

function SkinProgressionPreview({ skin, onClose }) {
  const [stageIndex,setStageIndex]=useState(0);
  const stages=skin.progressionStages||[];
  const stageName=stages[stageIndex];
  const focusRange=FOCUS_STAGE_RANGES[stageIndex];
  const isBlank=!!skin.blankProgressions;
  const imageSrc=isBlank?null:getCharacterProgressionImage(skin,stageIndex);
  const goTo=next=>setStageIndex(Math.max(0,Math.min(stages.length-1,next)));
  return <div style={sp.overlay} className="sg-overlay-anim" onClick={onClose}>
    <SlideOut onDismiss={onClose} aria-label="Skin progression" style={sp.modal} className="sg-sheet-anim">
      <div style={sp.header} className="lumora-sheet-header">
        <div>
          <div style={sp.kicker}>SKIN PROGRESSION</div>
          <h3 style={sp.title}>{skin.name}</h3>
        </div>
        <DialogCloseButton onClick={onClose} aria-label="Close progression preview"/>
      </div>
      <div style={sp.artWrap}>
        {isBlank
          ? <div style={sp.blankArt} aria-label={`${skin.name} progression ${stageIndex+1} is blank`}/>
          : <ImageAsset key={imageSrc} src={imageSrc} alt={`${skin.name} progression ${stageIndex+1}: ${stageName}`} fetchPriority="high" style={sp.art}/>
        }
      </div>
      <div style={sp.stageLabel}>
        <div>Stage {stageIndex+1} of {stages.length}{stageName?` · ${stageName}`:""}</div>
        <div style={sp.focusRange}>Displayed during: {focusRange}</div>
      </div>
      <div style={sp.controls}>
        <button style={{...sp.arrow,...(stageIndex===0?sp.arrowDisabled:{})}} disabled={stageIndex===0} onClick={()=>goTo(stageIndex-1)} aria-label="Previous progression">‹</button>
        <div style={sp.pips} aria-label={`Viewing stage ${stageIndex+1} of ${stages.length}`}>
          {stages.map((stage,index)=><button key={`${skin.id}-${index}`} onClick={()=>goTo(index)} aria-label={`View stage ${index+1}${stage?`: ${stage}`:""}`} style={{...sp.pip,...(index===stageIndex?sp.pipActive:{})}}/>) }
        </div>
        <button style={{...sp.arrow,...(stageIndex===stages.length-1?sp.arrowDisabled:{})}} disabled={stageIndex===stages.length-1} onClick={()=>goTo(stageIndex+1)} aria-label="Next progression">›</button>
      </div>
    </SlideOut>
  </div>;
}

const sp = {
  overlay:{position:"fixed",inset:0,zIndex:340,background:"rgba(16,23,20,.58)",display:"flex",alignItems:"center",justifyContent:"center",padding:18},
  modal:{width:"min(100%,390px)",maxHeight:"calc(100dvh - 36px)",overflowY:"auto",background:"var(--sg-theme-neutral,#fff)",borderRadius:24,padding:"18px 18px 20px",boxShadow:"0 18px 48px rgba(0,0,0,.28)"},
  header:{display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:12,marginBottom:12},
  kicker:{fontSize:9.5,fontWeight:850,letterSpacing:1.15,color:"#3E8E68"},
  title:{fontSize:19,fontWeight:800,color:"#1A2A20",margin:"3px 0 0",lineHeight:1.16},
  artWrap:{height:360,borderRadius:18,overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center",background:"radial-gradient(ellipse 74% 60% at center 82%,rgba(63,140,93,.13),transparent 76%),#F7FAF6"},
  art:{maxWidth:"100%",maxHeight:"100%",objectFit:"contain",filter:"drop-shadow(0 10px 12px rgba(30,49,36,.18))"},
  blankArt:{width:"100%",height:"100%",background:"#F7FAF6"},
  stageLabel:{textAlign:"center",fontSize:12.5,fontWeight:750,color:"#41564A",margin:"13px 0 10px",lineHeight:1.35},
  focusRange:{fontSize:11,fontWeight:700,color:"#3D9467",marginTop:3},
  controls:{display:"grid",gridTemplateColumns:"38px minmax(0,1fr) 38px",alignItems:"center",gap:8},
  arrow:{height:38,border:0,borderRadius:12,background:"#E5F3E9",color:"var(--sg-theme-accent-strong,#276443)",fontSize:25,lineHeight:1,cursor:"pointer"},
  arrowDisabled:{background:"#F0F2EF",color:"#B6BDB7",cursor:"not-allowed"},
  pips:{display:"flex",justifyContent:"center",gap:7},
  pip:{width:9,height:9,padding:0,border:0,borderRadius:"50%",background:"#D7DED8",cursor:"pointer"},
  pipActive:{width:25,borderRadius:8,background:"#3D9467"},
};

function CoinShop({ coins, ownedSkins, activeSkin, enhancements={}, onBuy, onEquip, onEnhance,
  onOpenBackgrounds, onClose, onBack, onPremium, onCoins, premiumActive }) {
  const [toast, setToast] = useState(null);
  const [enhancing, setEnhancing] = useState(null); // skin id being enhanced
  const [previewing, setPreviewing] = useState(null); // skin id being previewed
  const [query, setQuery] = useState("");
  const [activeCollection, setActiveCollection] = useState("all");
  const [activeTag, setActiveTag] = useState(null);
  const [scrolling,setScrolling]=useState(false);
  const scrollTimerRef=useRef(null);
  const [chipRowRef] = useHScroll();
  const showT = m => { setToast(m); setTimeout(()=>setToast(null),2000); };
  const enhSkin = enhancing ? TREE_SKINS.find(s=>s.id===enhancing) : null;
  const previewSkin = previewing ? TREE_SKINS.find(s=>s.id===previewing) : null;

  const q = query.trim().toLowerCase();
  const filtered = TREE_SHOP_CATALOGUE.filter(skin => {
    const tags=SKIN_TAGS[skin.id]||[];
    if(activeCollection!=="all" && skin.collection!==activeCollection) return false;
    if(activeTag && !tags.includes(activeTag)) return false;
    if(q && !skin.name.toLowerCase().includes(q) && !skin.desc.toLowerCase().includes(q) && !tags.some(tag=>tag.toLowerCase().includes(q))) return false;
    return true;
  });
  const onShopScroll=()=>{
    setScrolling(true);
    clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current=setTimeout(()=>setScrolling(false),140);
  };
  useEffect(()=>()=>clearTimeout(scrollTimerRef.current),[]);

  return (
    <div style={sh.overlay} className="sg-overlay-anim" onClick={onClose}>
      <SlideOut onDismiss={onBack || onClose} aria-label="Skins" style={sh.modal} className="sg-sheet-anim sg-shop-sheet" onScroll={onShopScroll}>
        <div style={sh.header} className="lumora-sheet-header sg-sheet-theme-header">
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            {onBack && <button style={sh.backBtn} onClick={onBack} aria-label="Back">←</button>}
            <div>
              <h3 style={sh.title}>🧑‍🎓 Skins</h3>
              <div className="lumora-skins-unlocked" style={sh.subtitle}>{ownedSkins.filter(id=>TREE_SHOP_CATALOGUE.some(skin=>skin.id===id)).length} of {TREE_SHOP_CATALOGUE.length} unlocked</div>
            </div>
          </div>
          <div className="lumora-sheet-actions">
            <button type="button" id="lumora-shop-coins" style={{...sh.coinBal,cursor:"pointer",fontFamily:"inherit"}} aria-label={coins+" coins, view coin rewards"} onClick={onCoins}><AnimatedNumber value={coins} prefix="🪙 "/></button>
            {!onBack&&<DialogCloseButton onClick={onClose} aria-label="Close skins"/>}
          </div>
        </div>

        {onPremium&&<button type="button" id="lumora-shop-subscriptions" className="lumora-shop-premium" onClick={onPremium}><span>✦ Lumora Premium</span><small>{premiumActive?"Active":"View plans"} ›</small></button>}
        <ShopCategoryTabs
          active="trees"
          onTrees={()=>{}}
          onBackgrounds={onOpenBackgrounds}
        />

        <div style={sh.searchWrap}>
          <span style={sh.searchIcon}>🔍</span>
          <input style={sh.searchInput} className="sg-focus-ring" type="text" value={query} placeholder="Search skins…"
            onChange={e=>setQuery(e.target.value)}/>
          {query && <button style={sh.searchClear} onClick={()=>setQuery("")} title="Clear search">✕</button>}
        </div>

        {/* Collection filter chips — scroll with a plain mouse wheel now too */}
        <div style={sh.chipRowWrap}>
          <div style={sh.chipRow} ref={chipRowRef}>
            {SKIN_COLLECTIONS.map(col=>{
              const isActive = activeCollection===col.id;
              const count = col.id==="all" ? TREE_SHOP_CATALOGUE.length : TREE_SHOP_CATALOGUE.filter(s=>s.collection===col.id).length;
              return (
                <button key={col.id} onClick={()=>{setActiveCollection(col.id);setActiveTag(null);}}
                  style={{...sh.chip, ...(isActive?sh.chipActive:{})}}>
                  <span>{col.icon}</span> {col.label} <span style={{...sh.chipCount,...(isActive?sh.chipCountActive:{})}}>{count}</span>
                </button>
              );
            })}
            {SKIN_TAG_FILTERS.map(tag=>{
              const isActive=activeTag===tag;
              const count=TREE_SHOP_CATALOGUE.filter(skin=>(SKIN_TAGS[skin.id]||[]).includes(tag)).length;
              return <button key={tag} onClick={()=>setActiveTag(isActive?null:tag)}
                aria-pressed={isActive} style={{...sh.chip,...(isActive?sh.chipActive:{})}}>
                <span aria-hidden="true">{SKIN_TAG_EMOJIS[tag]}</span> {tag} <span style={{...sh.chipCount,...(isActive?sh.chipCountActive:{})}}>{count}</span>
              </button>;
            })}
          </div>
        </div>

        {toast && <div style={sh.toast}>{toast}</div>}

        {filtered.length===0 ? (
          <div style={sh.emptyState}>
            <div style={{fontSize:32,marginBottom:6}}>🌱</div>
            <div style={{fontWeight:700,color:"#1a1a2e",marginBottom:4}}>No skins match</div>
            <div style={{fontSize:12.5,color:"#8A9088",marginBottom:14}}>Try a different search or collection.</div>
            <button style={sh.clearFiltersBtn} onClick={()=>{setQuery("");setActiveCollection("all");setActiveTag(null);}}>Clear filters</button>
          </div>
        ) : (
          <div style={sh.grid} className="sg-shop-grid">
            {filtered.map((skin,idx)=>{
              const owned   = ownedSkins.includes(skin.id);
              const active  = activeSkin === skin.id;
              const canBuy  = !owned && coins >= skin.cost;
              const tier    = enhancements[skin.id]||0;
              const tags    = SKIN_TAGS[skin.id]||[];
              return (
                <div key={skin.id} className="sg-card-anim sg-lift-card sg-shop-card" style={{...sh.card,...(active?sh.cardActive:{}),animationDelay:`${Math.min(idx*0.03,0.3)}s`}}>
                  {skin.flagship
                    ? <div style={sh.flagshipBadge}>FLAGSHIP</div>
                    : skin.isNew && !owned && <div style={sh.newBadge}>NEW</div>}
                  {tier>0 && <div style={sh.tierBadge} title={`${(skin.enhanceTiers?.[tier-1]||ENHANCE_TIERS[tier-1]).name}`}>{"✦".repeat(tier)}</div>}
                  <div style={sh.preview}>
                    <LazyShopTree skin={skin} enhance={owned?tier:0} scrolling={scrolling}/>
                  </div>
                  <div style={sh.skinName}>{skin.name}</div>
                  <div style={sh.skinDesc}>{skin.desc}</div>
                  <div style={sh.tagRow} aria-label={`${skin.name} categories`}>
                    {tags.map(tag=><span key={tag} style={sh.tag}><span aria-hidden="true">{SKIN_TAG_EMOJIS[tag]}</span> {tag}</span>)}
                  </div>
                  {active
                    ? <div style={sh.equippedBtn}>✓ Equipped</div>
                    : owned
                      ? <button style={sh.equipBtn} onClick={()=>{onEquip(skin.id);showT(`${skin.name} equipped!`);}}>Equip</button>
                      : <button style={{...sh.buyBtn,...(!canBuy?sh.buyBtnDisabled:{})}}
                          onClick={async()=>{ if(!canBuy){showT("Not enough coins");return;} const ok=await onBuy(skin.id,skin.cost); showT(ok?`${skin.name} unlocked! 🎉`:"Purchase couldn't be completed"); }}
                          disabled={!canBuy}>
                          🪙 {skin.cost}
                        </button>
                  }
                  {skin.progressionStages?.length===5 && <button style={sh.progressionBtn} onClick={()=>setPreviewing(skin.id)}>Preview</button>}
                  {owned && !skin.finalEvolution && (
                    <button style={{...sh.enhanceBtn,...(tier>=3?sh.enhanceBtnMax:{})}}
                      onClick={()=>setEnhancing(skin.id)}>
                      {tier>=3 ? "✨ Radiant" : `✦ Enhance${tier>0?` · ${tier}/3`:""}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <button style={sh.closeBtn} onClick={onClose}>Done</button>
      </SlideOut>
      {enhSkin && (
        <EnhanceModal skin={enhSkin} tier={enhancements[enhSkin.id]||0} coins={coins}
          onUpgrade={onEnhance} onClose={()=>setEnhancing(null)} onBack={()=>setEnhancing(null)}/>
      )}
      {previewSkin && <SkinProgressionPreview skin={previewSkin} onClose={()=>setPreviewing(null)}/>}
    </div>
  );
}

const sh = {
  overlay:{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:300,padding:0,overflow:"hidden"},
  modal:{background:"var(--sg-theme-neutral,#fff)",borderRadius:"26px 26px 0 0",padding:"22px max(14px,env(safe-area-inset-right)) max(34px,calc(env(safe-area-inset-bottom) + 18px)) max(14px,env(safe-area-inset-left))",width:"100%",maxWidth:460,maxHeight:"min(88dvh,88vh)",overflowY:"auto",overflowX:"hidden",overscrollBehavior:"contain",WebkitOverflowScrolling:"touch"},
  header:{position:"relative",display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,margin:"-22px 0 10px",padding:"22px 0 10px",background:"transparent"},
  backBtn:{background:"#F0F2EE",border:"none",borderRadius:"50%",width:32,height:32,fontSize:17,color:"#666",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,lineHeight:1,marginTop:1},
  title:{fontSize:18,fontWeight:700,color:"#1a1a2e",margin:0},
  subtitle:{fontSize:11.5,color:"#9AA69C",fontWeight:600,marginTop:2},
  coinBal:{fontSize:14,fontWeight:700,color:"#B8860B",background:"#FFF8E7",border:"1px solid #F0D060",borderRadius:20,padding:"5px 10px",flexShrink:0,whiteSpace:"nowrap"},

  searchWrap:{position:"relative",display:"flex",alignItems:"center",marginBottom:10},
  searchIcon:{position:"absolute",left:13,fontSize:13,opacity:0.55,pointerEvents:"none"},
  searchInput:{width:"100%",boxSizing:"border-box",padding:"10px 34px 10px 34px",border:"1.5px solid #E8EDE4",background:"var(--sg-theme-neutral,#F9FBF8)",borderRadius:14,fontSize:13.5,color:"#1a1a2e",outline:"none",transition:"border-color .15s, box-shadow .15s"},
  searchClear:{position:"absolute",right:8,background:"#E8EDE4",border:"none",borderRadius:"50%",width:20,height:20,fontSize:10,color:"#666",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",lineHeight:1},

  chipRowWrap:{position:"relative",width:"100%",minWidth:0,maxWidth:"100%",overflow:"hidden",marginBottom:8},
  chipRow:{display:"flex",width:"100%",maxWidth:"100%",gap:7,overflowX:"auto",overflowY:"hidden",paddingBottom:4,scrollbarWidth:"none",cursor:"grab",overscrollBehaviorX:"contain"},
  chipFadeL:{position:"absolute",left:0,top:0,bottom:4,width:26,background:"linear-gradient(to right,#fff,rgba(255,255,255,0))",pointerEvents:"none"},
  chipFadeR:{position:"absolute",right:0,top:0,bottom:4,width:26,background:"linear-gradient(to left,#fff,rgba(255,255,255,0))",pointerEvents:"none"},
  chip:{flexShrink:0,display:"flex",alignItems:"center",gap:5,fontSize:12.5,fontWeight:600,color:"#5A6A5C",background:"#F5F7F2",border:"1.5px solid transparent",borderRadius:20,padding:"7px 13px",cursor:"pointer",whiteSpace:"nowrap"},
  chipActive:{color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#E8F5EE)",border:"1.5px solid var(--sg-theme-border,#BFE3CE)"},
  chipCount:{fontSize:10,fontWeight:700,color:"#9AA69C",background:"var(--sg-theme-neutral,#fff)",borderRadius:8,padding:"1px 5px",marginLeft:1},
  chipCountActive:{color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#D7EEDF)"},

  toast:{background:"#1a1a2e",color:"#fff",borderRadius:10,padding:"8px 14px",fontSize:13,marginBottom:12,textAlign:"center"},

  emptyState:{textAlign:"center",padding:"30px 10px 10px"},
  clearFiltersBtn:{fontSize:12,fontWeight:600,color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#E8F5EE)",border:"none",borderRadius:20,padding:"8px 18px",cursor:"pointer"},

  grid:{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10,marginTop:4,width:"100%",minWidth:0},
  card:{minWidth:0,minHeight:472,background:"var(--sg-theme-neutral,#F9FBF8)",borderRadius:17,padding:"13px 10px 18px",display:"flex",flexDirection:"column",alignItems:"center",border:"1.5px solid #E8EDE4",boxShadow:"0 2px 8px rgba(26,42,32,0.05)",position:"relative"},
  cardActive:{border:"2px solid var(--sg-theme-accent,#2D6A4F)",background:"var(--sg-theme-accent-wash,#F0FBF6)",boxShadow:"0 3px 12px var(--sg-theme-shadow,rgba(45,106,79,0.12))"},
  newBadge:{position:"absolute",top:8,left:8,fontSize:9.5,fontWeight:800,color:"#fff",background:"linear-gradient(135deg,#FF8B6B,#FF6F61)",borderRadius:8,padding:"2px 7px",letterSpacing:0.6,boxShadow:"0 2px 5px rgba(255,111,97,0.35)"},
  flagshipBadge:{position:"absolute",top:8,left:8,fontSize:9,fontWeight:900,color:"#4B3B10",background:"linear-gradient(135deg,#FFF4A8,#E8C84E)",border:"1px solid #D8B83A",borderRadius:8,padding:"2px 7px",letterSpacing:0.8,boxShadow:"0 2px 7px rgba(190,145,25,0.24)",zIndex:2},
  tierBadge:{position:"absolute",top:8,right:9,fontSize:10,fontWeight:800,color:"#B8860B",background:"#FFF8E7",border:"1px solid #F0D060",borderRadius:10,padding:"2px 7px",letterSpacing:1},
  enhanceBtn:{fontSize:11,fontWeight:700,color:"#7A5AA0",background:"#F4EEFA",border:"none",borderRadius:20,padding:"5px 13px",cursor:"pointer",marginTop:6},
  enhanceBtnMax:{color:"#B8860B",background:"#FFF8E7"},
  preview:{height:220,width:"100%",borderRadius:12,background:"radial-gradient(ellipse 72% 58% at center 82%, rgba(45,106,79,0.08), transparent 74%)",display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden"},
  skinName:{width:"100%",minWidth:0,fontSize:13,fontWeight:800,color:"#1a1a2e",marginTop:8,marginBottom:7,textAlign:"center",lineHeight:1.25,overflowWrap:"anywhere"},
  skinDesc:{width:"100%",minHeight:27,fontSize:9.75,color:"#929A93",marginBottom:7,textAlign:"center",lineHeight:1.35,display:"-webkit-box",WebkitBoxOrient:"vertical",WebkitLineClamp:2,overflow:"hidden",overflowWrap:"anywhere"},
  tagRow:{width:"100%",minHeight:42,display:"flex",alignItems:"flex-start",justifyContent:"center",alignContent:"flex-start",gap:4,flexWrap:"wrap",marginBottom:16},
  tag:{fontSize:9.5,fontWeight:750,lineHeight:1,color:"var(--sg-theme-accent-strong,#397553)",background:"var(--sg-theme-accent-wash,#E8F5EE)",border:"1px solid var(--sg-theme-border,#CBE7D5)",borderRadius:99,padding:"4px 7px",whiteSpace:"nowrap"},
  freeBadge:{fontSize:10.5,color:"var(--sg-theme-accent,#56B68B)",fontWeight:600,marginBottom:4,minHeight:14},
  costBadge:{fontSize:10.5,color:"#B8860B",fontWeight:700,marginBottom:4,minHeight:14},
  equippedBtn:{width:"100%",maxWidth:132,textAlign:"center",fontSize:11,color:"var(--sg-theme-accent-strong,#2D6A4F)",fontWeight:700,padding:"6px 10px",background:"var(--sg-theme-accent-wash,#E8F5EE)",borderRadius:20,marginTop:2},
  equipBtn:{width:"100%",maxWidth:150,height:40,boxSizing:"border-box",fontSize:12,fontWeight:700,color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#E8F5EE)",border:"none",borderRadius:20,padding:"0 10px",cursor:"pointer",marginTop:0},
  buyBtn:{width:"100%",maxWidth:150,height:40,boxSizing:"border-box",fontSize:12,fontWeight:700,color:"#fff",background:"var(--sg-theme-accent,#2D6A4F)",border:"none",borderRadius:20,padding:"0 10px",cursor:"pointer",marginTop:0,whiteSpace:"normal"},
  buyBtnDisabled:{background:"#ccc",cursor:"not-allowed"},
  progressionBtn:{width:"100%",maxWidth:150,height:40,boxSizing:"border-box",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:700,color:"#fff",background:"var(--sg-theme-accent,#2D6A4F)",border:"1px solid var(--sg-theme-accent,#2D6A4F)",borderRadius:20,padding:"0 9px",cursor:"pointer",margin:"12px 0 12px",textAlign:"center",whiteSpace:"normal"},
  closeBtn:{display:"block",width:"100%",marginTop:18,padding:"13px 0",background:"#F5F7F2",border:"none",borderRadius:14,fontSize:15,fontWeight:600,color:"#666",cursor:"pointer"},
};

// ── Tree Enhancement ──────────────────────────────────────────────────────────
// Per-skin permanent upgrades. The preview is the REAL renderer (TreeSVG with
// the enhance prop) so what you see is exactly what your forest gets — no
// separate preview art to drift out of sync.
function EnhanceModal({ skin, tier, coins, onUpgrade, onClose, onBack }) {
  const [previewTier, setPreviewTier] = useState(tier);
  const [bloom, setBloom] = useState(0);
  const [upgrading,setUpgrading]=useState(false);
  const [upgradeError,setUpgradeError]=useState("");
  const nextTier = tier < 3 ? tier + 1 : null;
  const cost = nextTier ? enhanceCost(skin, nextTier) : 0;
  const short = nextTier ? Math.max(0, cost - coins) : 0;
  const canAfford = nextTier && short === 0;
  const tierMeta = n => skin.enhanceTiers?.[n-1] || ENHANCE_TIERS[n-1];
  const pv = previewTier === 0
    ? { name:"Base", icon:"🌱", blurb:`${skin.name} as it grows today.` }
    : tierMeta(previewTier);
  const locked = previewTier > tier;

  const doUpgrade = async() => {
    if(!canAfford||upgrading) return;
    setUpgrading(true);setUpgradeError("");
    const ok=await onUpgrade(skin.id,cost);
    setUpgrading(false);
    if(!ok){setUpgradeError("Couldn't complete that enhancement. Your balance has been refreshed.");return;}
    setBloom(b=>b+1);setPreviewTier(nextTier);
  };

  return (
    <div style={em.overlay} className="sg-overlay-anim" onClick={onClose}>
      <SlideOut onDismiss={onBack || onClose} aria-label="Enhance skin" style={em.modal} className="sg-sheet-anim">
        <div style={em.header} className="lumora-sheet-header">
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            {onBack && <button style={em.back} onClick={onBack} aria-label="Back">←</button>}
            <div>
              <div style={em.kicker}>ENHANCE</div>
              <h3 style={em.title}>{skin.name}</h3>
            </div>
          </div>
          <div className="lumora-sheet-actions">
            <span style={em.coinBal}><AnimatedNumber value={coins} prefix="🪙 "/></span>
            {!onBack&&<DialogCloseButton onClick={onClose} aria-label="Close enhance skin"/>}
          </div>
        </div>

        {/* Live preview — arrows step through tiers; future tiers show locked */}
        <div style={em.previewWrap}>
          <button style={{...em.arrow,opacity:previewTier<=0?0.25:1}} disabled={previewTier<=0}
            onClick={()=>setPreviewTier(t=>Math.max(0,t-1))}>‹</button>
          <div style={em.previewStage}>
            {bloom>0 && <div key={bloom} style={em.bloomRing} className="sg-bloom"/>}
            <div style={{...em.previewTree,...(locked?{filter:"grayscale(35%) opacity(0.75)"}:{})}} className="sg-preview-settle" key={`pv-${previewTier}`}>
              <TreeSVG progress={1} color={skin.canopy||"#56B68B"} paused={false} large skin={skin.id} enhance={previewTier}/>
            </div>
            {locked && <div style={em.lockBadge}>🔒 Tier {previewTier}</div>}
          </div>
          <button style={{...em.arrow,opacity:previewTier>=3?0.25:1}} disabled={previewTier>=3}
            onClick={()=>setPreviewTier(t=>Math.min(3,t+1))}>›</button>
        </div>

        {/* Progress pips — filled = owned */}
        <div style={em.pipsRow}>
          {[1,2,3].map(t=>(
            <div key={t} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,flex:1}}>
              <div style={{...em.pipBar,...(t<=tier?em.pipBarOn:{}),...(t===previewTier?{outline:"2px solid color-mix(in srgb, var(--sg-theme-accent) 45%, transparent)",outlineOffset:2}:{})}}/>
              <span style={{...em.pipLabel,...(t<=tier?{color:"var(--sg-theme-accent-strong,#2D6A4F)",fontWeight:700}:{})}}>{tierMeta(t).name}</span>
            </div>
          ))}
        </div>

        {/* Detail for the previewed tier */}
        <div style={em.detailCard} className="sg-view-anim" key={`d-${previewTier}`}>
          <div style={em.detailName}>{pv.icon} {pv.name}{previewTier>0 && previewTier<=tier && <span style={em.ownedTag}>✓ owned</span>}{locked && <span style={em.lockedTag}>locked</span>}</div>
          <div style={em.detailBlurb}>{pv.blurb}</div>
        </div>

        {/* Upgrade action */}
        {nextTier ? (
          <>
            <button style={{...em.upgradeBtn,...(!canAfford||upgrading?em.upgradeBtnDisabled:{})}}
              disabled={!canAfford||upgrading} onClick={doUpgrade}>
              {upgrading ? "Enhancing…" : canAfford
                ? `Enhance to ${tierMeta(nextTier).name} · 🪙 ${cost}`
                : `Enhance to ${tierMeta(nextTier).name} · 🪙 ${cost}`}
            </button>
            {!canAfford && <div style={em.shortNote}>You need {short} more coins.</div>}
            {upgradeError&&<div style={em.shortNote}>{upgradeError}</div>}
            <div style={em.applyNote}>Applies whenever you study as {skin.name}.</div>
          </>
        ) : (
          <div style={em.maxedCard}>✨ Fully enhanced — every {skin.name} you plant is Radiant.</div>
        )}

        <button style={em.doneBtn} onClick={onClose}>Done</button>
      </SlideOut>
    </div>
  );
}
const em = {
  overlay:{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:320},
  modal:{background:"var(--sg-theme-neutral,#fff)",borderRadius:"24px 24px 0 0",padding:"24px 20px 36px",width:"100%",maxWidth:440,maxHeight:"88vh",overflowY:"auto"},
  header:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10},
  back:{background:"var(--sg-theme-control-track,#F0F2EE)",border:"none",borderRadius:"50%",width:32,height:32,fontSize:17,color:"var(--sg-theme-muted,#666)",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,lineHeight:1},
  kicker:{fontSize:10,fontWeight:800,letterSpacing:1.5,color:"var(--sg-theme-accent-strong,#2D6A4F)"},
  title:{fontSize:19,fontWeight:700,color:"#1a1a2e",margin:0,letterSpacing:-0.2},
  coinBal:{fontSize:14,fontWeight:700,color:"#B8860B",background:"#FFF8E7",border:"1px solid #F0D060",borderRadius:20,padding:"4px 12px"},
  previewWrap:{display:"flex",alignItems:"center",gap:4,margin:"4px 0 6px"},
  previewStage:{flex:1,height:230,display:"flex",alignItems:"flex-end",justifyContent:"center",position:"relative",background:"var(--sg-theme-soft-gradient,linear-gradient(180deg,#F2F8F0 0%,#E9F3E5 100%))",borderRadius:18,overflow:"hidden",boxShadow:"inset 0 1px 3px var(--sg-theme-shadow,rgba(26,42,32,0.06))"},
  previewTree:{transform:"scale(0.82)",transformOrigin:"bottom center",paddingBottom:6},
  arrow:{background:"var(--sg-theme-control-track,#F0F2EE)",border:"none",borderRadius:"50%",width:36,height:36,fontSize:20,color:"var(--sg-theme-text,#4A5A50)",cursor:"pointer",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",lineHeight:1},
  lockBadge:{position:"absolute",top:10,right:10,background:"rgba(26,26,46,0.82)",color:"#fff",fontSize:11,fontWeight:700,borderRadius:14,padding:"5px 11px",backdropFilter:"blur(3px)"},
  bloomRing:{position:"absolute",left:"50%",bottom:70,width:60,height:60,marginLeft:-30,borderRadius:"50%",background:"radial-gradient(circle,rgba(255,240,180,0.85) 0%,rgba(180,230,190,0.4) 45%,transparent 70%)",pointerEvents:"none"},
  pipsRow:{display:"flex",gap:8,margin:"12px 2px 4px"},
  pipBar:{height:6,width:"100%",borderRadius:4,background:"var(--sg-theme-control-track,#E7ECE5)",transition:"background 0.4s ease"},
  pipBarOn:{background:"var(--sg-theme-primary-gradient,linear-gradient(90deg,#56B68B,#2D6A4F))"},
  pipLabel:{fontSize:10.5,color:"#9AA69C",fontWeight:600},
  detailCard:{background:"var(--sg-theme-neutral,#F9FBF8)",border:"1px solid var(--sg-theme-border,#EEF2EC)",borderRadius:14,padding:"13px 15px",marginTop:12},
  detailName:{fontSize:14,fontWeight:700,color:"#1a1a2e",display:"flex",alignItems:"center",gap:7},
  ownedTag:{fontSize:10,fontWeight:700,color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#E8F5EE)",borderRadius:10,padding:"2px 8px"},
  lockedTag:{fontSize:10,fontWeight:700,color:"#8A8FA0",background:"#EEF0F4",borderRadius:10,padding:"2px 8px"},
  detailBlurb:{fontSize:12.5,color:"#7A857C",lineHeight:1.55,marginTop:4},
  upgradeBtn:{display:"block",width:"100%",marginTop:14,padding:"14px 0",background:"var(--sg-theme-primary-gradient,linear-gradient(135deg,#2D6A4F,#3E8E68))",border:"none",borderRadius:14,fontSize:15,fontWeight:700,color:"#fff",cursor:"pointer",boxShadow:"0 4px 14px var(--sg-theme-shadow,rgba(45,106,79,0.25))"},
  upgradeBtnDisabled:{background:"#D5DBD3",boxShadow:"none",cursor:"not-allowed",color:"#fff"},
  shortNote:{textAlign:"center",fontSize:12.5,color:"#C0392B",fontWeight:600,marginTop:8},
  applyNote:{textAlign:"center",fontSize:11.5,color:"#A9B2A9",marginTop:8,lineHeight:1.5},
  maxedCard:{textAlign:"center",fontSize:13.5,fontWeight:600,color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-soft-gradient,linear-gradient(135deg,#EAF6EE,#F3FAF0))",border:"1px solid var(--sg-theme-border,#D7EBDC)",borderRadius:14,padding:"15px 14px",marginTop:14,lineHeight:1.5},
  doneBtn:{display:"block",width:"100%",marginTop:12,padding:"13px 0",background:"var(--sg-theme-control-track,#F5F7F2)",border:"none",borderRadius:14,fontSize:15,fontWeight:600,color:"var(--sg-theme-muted,#666)",cursor:"pointer"},
};

// ── Badges / Achievements Modal ───────────────────────────────────────────────
export function BadgesModal({ unlocked, history, claimedRewards, onClaimReward, onClose, onBack }) {
  const earned = BADGES.filter(b=>unlocked.includes(b.id)).length;
  return (
    <div style={bg.overlay} className="sg-overlay-anim" onClick={onClose}>
      <SlideOut onDismiss={onBack || onClose} aria-label="Achievements" style={bg.modal} className="sg-sheet-anim">
        <div style={bg.header} className="lumora-sheet-header">
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            {onBack && <button style={bg.backBtn} onClick={onBack} aria-label="Back">←</button>}
            <h3 style={bg.title}>🏅 Achievements</h3>
          </div>
          <div className="lumora-sheet-actions">
            <span style={bg.count}>{earned}/{BADGES.length}</span>
            {!onBack&&<DialogCloseButton onClick={onClose} aria-label="Close achievements"/>}
          </div>
        </div>
        <p style={bg.sub}>Earn coins as you build your study habit.</p>
        <div style={bg.milestonePath}>
          <MilestonePath history={history} claimedRewards={claimedRewards} onClaimReward={onClaimReward}/>
        </div>
        <div style={bg.grid}>
          {BADGES.map((b,idx)=>{
            const got = unlocked.includes(b.id);
            return (
              <div key={b.id} className="sg-card-anim" style={{...bg.card,...(got?bg.cardGot:bg.cardLocked),animationDelay:`${Math.min(idx*0.03,0.27)}s`}}>
                <div style={{...bg.emoji,filter:got?"none":"grayscale(100%)",opacity:got?1:0.4}}>{got?b.emoji:"🔒"}</div>
                <div style={{...bg.name,color:got?"#1a1a2e":"#aaa"}}>{b.name}</div>
                <div style={bg.desc}>{b.desc}</div>
                <div style={{...bg.reward,...(got?bg.rewardGot:{})}}>
                  {got ? "✓ Earned" : `🪙 ${BADGE_REWARDS[b.tier]}`}
                </div>
              </div>
            );
          })}
        </div>
        <button style={bg.closeBtn} onClick={onClose}>Done</button>
      </SlideOut>
    </div>
  );
}
const bg = {
  overlay:{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:300},
  modal:{background:"var(--sg-theme-neutral,#fff)",borderRadius:"24px 24px 0 0",padding:"24px 20px 36px",width:"100%",maxWidth:440,maxHeight:"85vh",overflowY:"auto"},
  header:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4},
  backBtn:{background:"#F0F2EE",border:"none",borderRadius:"50%",width:32,height:32,fontSize:17,color:"#666",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,lineHeight:1},
  title:{fontSize:18,fontWeight:700,color:"#1a1a2e",margin:0},
  sub:{fontSize:12,color:"#aaa",margin:"4px 0 0"},
  milestonePath:{margin:"16px 0 20px"},
  count:{fontSize:14,fontWeight:700,color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#E8F5EE)",borderRadius:20,padding:"4px 12px"},
  grid:{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:10,marginTop:14},
  card:{borderRadius:16,padding:"16px 10px 12px",display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",border:"1.5px solid #E8EDE4"},
  cardGot:{background:"var(--sg-theme-accent-wash,#F0FBF6)",border:"2px solid var(--sg-theme-accent,#2D6A4F)"},
  cardLocked:{background:"#F7F8F6"},
  emoji:{fontSize:32,marginBottom:6,transition:"filter 0.3s"},
  name:{fontSize:13,fontWeight:700,marginBottom:3},
  desc:{fontSize:10,color:"#aaa",lineHeight:1.35,marginBottom:8,minHeight:26},
  reward:{fontSize:11,fontWeight:700,color:"#B8860B",background:"#FFF8E7",borderRadius:14,padding:"4px 12px"},
  rewardGot:{color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#E8F5EE)"},
  closeBtn:{display:"block",width:"100%",marginTop:18,padding:"13px 0",background:"#F5F7F2",border:"none",borderRadius:14,fontSize:15,fontWeight:600,color:"#666",cursor:"pointer"},
};

// ── Admin Console ─────────────────────────────────────────────────────────────
// Cross-user moderation tools plus self-only testing grants. Rendering requires
// both the console allowlist and a verified roles/{uid}.admin document.
function AdminPanel({ admin, selfTools, animationMode, onAnimationModeChange, onClose, onBack }) {
  const [target, setTarget]   = useState("");
  const [info, setInfo]       = useState(null);   // inspect result
  const [coinVal, setCoinVal] = useState("");
  const [mins, setMins]       = useState("");
  const [forDate, setForDate] = useState("");
  const [msg, setMsg]         = useState(null);    // {type,text}
  const [busy, setBusy]       = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showSessionEditor, setShowSessionEditor] = useState(false);

  const flash = (type,text) => { setMsg({type,text}); setTimeout(()=>setMsg(null), 3000); };
  const needTarget = () => { if(!target.trim()){ flash("err","Enter a username first"); return true; } return false; };

  const [srcName, setSrcName]   = useState("");
  const [confirmMerge, setConfirmMerge] = useState(false);

  const doMerge = async () => {
    if(needTarget()) return;
    if(!confirmMerge){ setConfirmMerge(true); setTimeout(()=>setConfirmMerge(false), 4000); return; }
    setBusy(true);
    const r = await fbAdminMergeIdentity(admin.user, srcName, target);
    setBusy(false); setConfirmMerge(false);
    if(r.ok){ flash("ok",`Merged "${r.source}"${r.autoDetected?" (auto-detected)":""} into ${target} · ${r.sessions} sessions · +${r.coinsGained} 🪙`); setSrcName(""); doInspect(); }
    else flash("err", r.error);
  };

  const doInspect = async () => {
    if(needTarget()) return;
    setBusy(true); setInfo(null);
    const r = await fbAdminInspect(target);
    setBusy(false);
    if(r.ok){ setInfo(r); } else { flash("err", r.error); }
  };
  const doSetCoins = async () => {
    if(needTarget()) return;
    const v = Math.floor(Number(coinVal));
    if(!Number.isFinite(v) || v<0){ flash("err","Enter a valid coin amount"); return; }
    setBusy(true);
    const r = await fbAdminSetUserCoins(admin.user, target, v);
    setBusy(false);
    if(r.ok){ flash("ok",`Set ${target}'s coins to ${v}`); setCoinVal(""); doInspect(); } else flash("err", r.error);
  };
  const doAdjustTime = async () => {
    if(needTarget()) return;
    const m = Math.round(Number(mins));
    if(!Number.isFinite(m) || m===0){ flash("err","Enter minutes (+ to add, − to remove)"); return; }
    setBusy(true);
    const r = await fbAdminAdjustTime(admin.user, target, m, "admin", m>0?(forDate||null):null);
    setBusy(false);
    if(r.ok){
      const wks = r.weeks?.length || 0;
      const dateNote = (m>0 && forDate) ? ` on ${forDate}` : "";
      flash("ok",`${m>0?"Added":"Removed"} ${Math.abs(m)} min for ${target}${dateNote} · ${wks} board${wks!==1?"s":""} synced`);
      setMins(""); setForDate(""); doInspect();
    } else flash("err", r.error);
  };
  const doResync = async () => {
    if(needTarget()) return;
    setBusy(true);
    const r = await fbAdminResyncLeaderboard(admin.user, target);
    setBusy(false);
    if(r.ok){
      flash("ok",`Resynced ${target}: ${r.weeksFixed} week${r.weeksFixed!==1?"s":""} corrected${r.phantomRowsRemoved?`, ${r.phantomRowsRemoved} phantom row${r.phantomRowsRemoved!==1?"s":""} removed`:""} · true total ${fmtMins(r.trueTotalSecs)}`);
      doInspect();
    } else flash("err", r.error);
  };
  const doReset = async () => {
    if(needTarget()) return;
    if(!confirmReset){ setConfirmReset(true); setTimeout(()=>setConfirmReset(false), 4000); return; }
    setBusy(true);
    const r = await fbAdminResetHistory(admin.user, target);
    setBusy(false); setConfirmReset(false);
    if(r.ok){ flash("ok",`Wiped ${target}'s history`); doInspect(); } else flash("err", r.error);
  };

  return (
    <div style={ap.overlay} className="sg-overlay-anim" onClick={onClose}>
      <SlideOut onDismiss={onBack || onClose} aria-label="Admin console" style={ap.modal} className="sg-sheet-anim">
        <div style={ap.header} className="lumora-sheet-header">
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            {onBack && <button style={ap.back} onClick={onBack} aria-label="Back">←</button>}
            <div>
              <div style={{...ap.kicker,color:"#8B5CB8"}}>ADMIN CONSOLE</div>
              <h3 style={ap.title}>Lumora controls 🛠</h3>
            </div>
          </div>
          <DialogCloseButton onClick={onClose} aria-label="Close admin console"/>
        </div>

        <div style={{...ap.warn,background:"#F6F0FC",borderColor:"#D9C2F0",color:"#7A5AA0"}}>
          <span style={{fontSize:16}}>✓</span>
          <span>Firebase admin role verified. Cross-user actions are logged; test grants below only change your account.</span>
        </div>

        <AdminFeedbackSection enabled={FEEDBACK_ENABLED}/>
        <div style={{...ap.section,border:"1.5px solid #D9C2F0"}}>
          <div style={{...ap.secTitle,color:"#7A5AA0"}}>Background testing kit</div>
          <div style={{fontSize:12,color:"#849087",lineHeight:1.45,marginBottom:10}}>
            Add test currency and unlock every current character style and background.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
            <button style={{...ap.saveBtn,marginTop:0,background:"#A78BC9"}} onClick={()=>selfTools.setCoins(selfTools.coins+1000)}>+1,000 🪙</button>
            <button style={{...ap.saveBtn,marginTop:0,background:"#A78BC9"}} onClick={()=>selfTools.setCoins(selfTools.coins+10000)}>+10,000 🪙</button>
            <button style={{...ap.saveBtn,gridColumn:"1 / -1",marginTop:0,background:"#8B5CB8"}} onClick={selfTools.unlockAll}>Unlock all test cosmetics</button>
          </div>
          <div style={{...hm.motionCard,padding:"14px 0 0",marginTop:12,borderTop:"1px solid #EEE6F5"}}>
            <div>
              <div style={hm.motionTitle}>Animation level</div>
              <div style={hm.motionSub}>None pauses interface and character motion</div>
            </div>
            <div style={hm.motionOptions} role="group" aria-label="Admin animation level">
              {[["device","Device"],["full","Full"],["off","None"]].map(([id,label])=><button key={id} type="button"
                aria-pressed={animationMode===id} style={{...hm.motionOption,...(animationMode===id?hm.motionOptionOn:{})}}
                onClick={()=>onAnimationModeChange(id)}>{label}</button>)}
            </div>
          </div>
        </div>

        {/* Target user */}
        <div style={ap.section}>
          <div style={ap.secTitle}>Target user</div>
          <div style={{display:"flex",gap:8}}>
            <input style={{...ap.input,marginBottom:0,flex:1}} placeholder="username"
              value={target} onChange={e=>{setTarget(e.target.value);setInfo(null);}} autoCapitalize="none"/>
            <button style={{...ap.saveBtn,width:"auto",padding:"0 18px",marginTop:0,background:"#8B5CB8"}}
              disabled={busy} onClick={doInspect}>Look up</button>
          </div>
          {info && (
            <div style={{marginTop:12,padding:"12px 14px",background:"#FAFCF9",borderRadius:12,border:"1px solid #EEF2EC",fontSize:13,lineHeight:1.7}}>
              <b style={{color:"#1a1a2e"}}>{info.username}</b><br/>
              🪙 {info.coins} coins · ⏳ {fmtHrs(info.totalSecs)} · {info.sessions} sessions<br/>
              <span style={{color:"#999"}}>Recovery Q: {info.hasRecovery===null?"not checked":info.hasRecovery?"set":"none"}</span>
            </div>
          )}
        </div>

        {msg && <div style={{...ap.msg,textAlign:"center",color:msg.type==="ok"?"var(--sg-theme-accent-strong,#2D6A4F)":"#D9534F"}}>{msg.text}</div>}

        {/* Coins */}
        <div style={ap.section}>
          <div style={ap.secTitle}>Set coins</div>
          <div style={{display:"flex",gap:8}}>
            <input style={{...ap.input,marginBottom:0,flex:1}} type="number" min="0" placeholder="New balance"
              value={coinVal} onChange={e=>setCoinVal(e.target.value)}/>
            <button style={{...ap.saveBtn,width:"auto",padding:"0 18px",marginTop:0}} disabled={busy} onClick={doSetCoins}>Apply</button>
          </div>
        </div>

        {/* Study time */}
        <div style={ap.section}>
          <div style={ap.secTitle}>Adjust study time</div>
          <div style={{fontSize:11.5,color:"#999",marginBottom:9,lineHeight:1.4}}>
            Edits their session history AND syncs the weekly + all-time leaderboards.
            Negative numbers remove time from their newest sessions first — perfect for a stopwatch someone forgot to stop.
          </div>
          <div style={{display:"flex",gap:8,marginBottom:8}}>
            <input style={{...ap.input,marginBottom:0,flex:1}} type="number" placeholder="Minutes (e.g. 60 or −30)"
              value={mins} onChange={e=>setMins(e.target.value)}/>
            <button style={{...ap.saveBtn,width:"auto",padding:"0 18px",marginTop:0,background:"#5B8DEF"}} disabled={busy} onClick={doAdjustTime}>Apply</button>
          </div>
          {Number(mins)>0 && (
            <div>
              <input style={{...ap.input,marginBottom:4}} type="date" value={forDate}
                max={new Date().toISOString().slice(0,10)} onChange={e=>setForDate(e.target.value)}/>
              <div style={{fontSize:10.5,color:"#aaa",lineHeight:1.4}}>
                Which day did they actually study? Defaults to today if left blank — but if you're
                backfilling missed time from an earlier day, set it here, or a real session they
                study today will double up with this correction on today's chart and streak.
              </div>
            </div>
          )}
        </div>

        {/* Edit individual sessions */}
        <div style={ap.section}>
          <div style={ap.secTitle}>Edit individual sessions</div>
          <div style={{fontSize:11.5,color:"#999",marginBottom:9,lineHeight:1.4}}>
            Browse and fix a specific session for this user — including one you
            previously added above, in either direction, any age. "Adjust study
            time" only ever adds a new net correction; this reaches back into
            an existing entry.
          </div>
          <button style={{...ap.saveBtn,marginTop:0,background:"#B8860B"}}
            disabled={busy} onClick={()=>{ if(needTarget())return; setShowSessionEditor(true); }}>
            📋 Edit sessions for "{target||"target above"}"
          </button>
        </div>

        {/* Resync leaderboard from history */}
        <div style={ap.section}>
          <div style={ap.secTitle}>Resync leaderboard</div>
          <div style={{fontSize:11.5,color:"#999",marginBottom:9,lineHeight:1.4}}>
            Rebuilds every week (and all-time) this user appears in directly from
            their session history, overwriting whatever's currently on the boards.
            Use this if history has a session a board is missing — a page left
            open across a week boundary could silently write to the wrong week.
          </div>
          <button style={{...ap.saveBtn,marginTop:0,background:"#3E7A8C"}}
            disabled={busy} onClick={doResync}>
            🔄 Resync "{target||"target above"}" from history
          </button>
        </div>

        {/* Merge duplicate identity */}

        <div style={{...ap.section,border:"1.5px solid #D9C2F0"}}>
          <div style={{...ap.secTitle,color:"#8B5CB8"}}>Merge duplicate identity</div>
          <div style={{fontSize:11.5,color:"#999",marginBottom:9,lineHeight:1.4}}>
            For accounts split by inconsistent capitalization OR by accented names stored with a different Unicode encoding (e.g. "Hoàng Tử Cô Đơn" vs "hoàng tử cô đơn") — both look the same but can be different data underneath. Combines sessions, coins, skins, enhancements and leaderboard time into the <b>Target user</b> above, then deletes the stray copy.
          </div>
          <input style={{...ap.input,marginBottom:8}} placeholder='Stray username (optional — leave blank to auto-detect)'
            value={srcName} onChange={e=>setSrcName(e.target.value)} autoCapitalize="none"/>
          <div style={{fontSize:10.5,color:"#aaa",marginTop:-4,marginBottom:8,lineHeight:1.4}}>
            Leave this blank and it'll find the stray copy automatically — safer than typing an
            accented name by hand, since even copy-pasting can carry a different encoding.
          </div>
          <button style={{...ap.saveBtn,marginTop:0,background:confirmMerge?"#6B3F94":"#8B5CB8"}} disabled={busy} onClick={doMerge}>
            {confirmMerge ? `Tap again to merge into "${target||"…"}"` : `Merge into "${target||"target above"}"`}
          </button>
        </div>

        {/* Danger zone */}
        <div style={{...ap.section,border:"1.5px solid #F0C9C9"}}>
          <div style={{...ap.secTitle,color:"#C0392B"}}>Danger zone</div>
          <div style={{fontSize:11.5,color:"#999",marginBottom:9,lineHeight:1.4}}>
            Wipes all sessions and resets their streak and stats. This cannot be undone.
          </div>
          <button style={{...ap.saveBtn,marginTop:0,background:confirmReset?"#C0392B":"#E08A7C"}} disabled={busy} onClick={doReset}>
            {confirmReset ? "Tap again to confirm wipe" : "Reset history"}
          </button>
        </div>

        <button style={ap.doneBtn} onClick={onClose}>Done</button>
      </SlideOut>
      {showSessionEditor && (
        <AdminSessionEditor admin={admin.user} username={target}
          onClose={()=>{setShowSessionEditor(false);doInspect();}}
          onBack={()=>setShowSessionEditor(false)}/>
      )}
    </div>
  );
}

// ── Account panel ─────────────────────────────────────────────────────────────
// Reachable from the menu sheet. Lets a logged-in user change their password
// (verifying the current one first) and set/update a recovery question. Uses the
// same simpleHash + Firestore helpers as the rest of auth.
// ── My Sessions ───────────────────────────────────────────────────────────────
// Self-service correction for an over-recorded session (stopwatch left running,
// etc). Reduce-only: the slider's own `max` is the current value, so there's
// no way to drag past it — the constraint is physically self-evident rather
// than something you find out via an error message. Scoped to the last
// SESSION_EDIT_WINDOW_DAYS and excludes admin-set sessions (shown read-only).
function MySessionsPanel({ user, history, queueRows, subjects, onEdit, onClose, onBack }) {
  const [openTs, setOpenTs] = useState(null); // which session's editor is expanded
  const [draftMin, setDraftMin] = useState(0);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const showT = m => { setToast(m); setTimeout(()=>setToast(null), 2400); };

  const cutoff = Date.now() - SESSION_EDIT_WINDOW_DAYS*24*3600*1000;
  const saved = history || [];
  const syncedIds = new Set(saved.map(session => session.sessionId));
  const recent = [
    ...saved.filter(session => session.ts >= cutoff),
    ...queueRows.filter(({entry}) => !syncedIds.has(entry.sessionId))
      .map(({entry,error}) => ({...entry, ts:entry.startTs, local:true, syncError:error})),
  ].sort((a,b) => b.ts - a.ts);

  const subjFor = id => subjects.find(x=>x.id===id) || { emoji:"📘", label:"Session", color:"#56B68B" };
  const dayLabel = ts => {
    const d = new Date(ts), today = startOfDay(new Date()).getTime(), day = startOfDay(d).getTime();
    const diff = Math.round((today-day)/86400000);
    if(diff===0) return "Today";
    if(diff===1) return "Yesterday";
    return d.toLocaleDateString(undefined,{weekday:"long", month:"short", day:"numeric"});
  };
  const timeLabel = ts => new Date(ts).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});

  const openEditor = (s) => {
    setOpenTs(s.ts);
    setDraftMin(Math.floor(s.secs/60));
  };

  const save = async (s) => {
    const newSecs = draftMin*60;
    if(newSecs >= s.secs) return; // slider ceiling already prevents this, defensive no-op
    setBusy(true);
    const r = await fbUserEditSession(user, s.ts, newSecs);
    setBusy(false);
    if(r.ok){ showT(`Updated · ${r.coinsDelta<0?`${r.coinsDelta} 🪙`:"no coin change"}`); setOpenTs(null); onEdit(r); }
    else showT(r.error);
  };

  const remove = async (s) => {
    setBusy(true);
    const r = await fbUserEditSession(user, s.ts, 0);
    setBusy(false);
    if(r.ok){ showT(`Session removed · ${r.coinsDelta} 🪙`); setOpenTs(null); onEdit(r); }
    else showT(r.error);
  };

  return (
    <div style={ms.overlay} className="sg-overlay-anim" onClick={onClose}>
      <SlideOut onDismiss={onBack || onClose} aria-label="My Sessions" style={ms.sheet} className="sg-sheet-anim">
        <div style={ms.header} className="lumora-sheet-header">
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            {onBack && <button style={ms.back} onClick={onBack} aria-label="Back">←</button>}
            <div>
              <h3 style={ms.title}>My Sessions</h3>
              <div style={ms.subtitle}>View your saved study sessions</div>
            </div>
          </div>
          {!onBack&&<DialogCloseButton onClick={onClose} aria-label="Close my sessions"/>}
        </div>
        {toast && <div style={ms.toast}>{toast}</div>}
        {queueRows.some(row=>!row.error)&&<div role="status" style={{padding:12,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}><span>Some sessions are waiting to sync.</span><button type="button" style={{...fs.endBtn,flex:"none",padding:"8px 14px",minHeight:44}} onClick={()=>window.dispatchEvent(new Event("lumora-study-queued"))}>Retry</button></div>}

        {recent.length===0 ? (
          <div style={ms.empty}>No recent study sessions yet.</div>
        ) : (
          <div style={ms.list}>
            {recent.map(s => {
              const subj = subjFor(s.subject);
              const readOnly = s.local || s.admin;
              const isOpen = !readOnly && openTs === s.ts;
              const Row = readOnly ? "div" : "button";
              const minMin = 1, maxMin = Math.floor(s.secs/60);
              return (
                <div key={s.sessionId || s.ts} style={ms.card} className="sg-card-anim">
                  <Row style={readOnly?{...ms.row,cursor:"default"}:ms.row}
                    {...(!readOnly && {type:"button",onClick:()=>isOpen ? setOpenTs(null) : openEditor(s)})}>
                    <span style={{...ms.icon, background:(subj.color||"#56B68B")+"22"}}>{subj.emoji}</span>
                    <span style={{flex:1,textAlign:"left"}}>
                      <span style={ms.subjLabel}>{subj.label}{s.edited && <span style={ms.editedTag}>edited</span>}{s.admin && <span style={ms.adminTag}>🛠 admin</span>}</span>
                      <span style={ms.when}>{dayLabel(s.ts)} · {timeLabel(s.ts)}</span>
                      {s.local&&<span style={ms.when}>{s.syncError || (LAUNCH_SERVICES_ENABLED ? "Pending sync" : "Saved on this device")}</span>}
                    </span>
                    <span style={ms.dur}>{fmtMins(s.secs)}</span>
                    {!readOnly && <span style={ms.chev}>{isOpen?"︿":"›"}</span>}
                  </Row>

                  {isOpen && (
                    <div style={ms.editor} className="sg-view-anim">
                      <div style={ms.editorRow}>
                        <span style={ms.editorNow}>{fmtMins(draftMin*60)}</span>
                        <span style={ms.editorWas}>was {fmtMins(s.secs)}</span>
                      </div>
                      <input type="range" min={minMin} max={maxMin} value={draftMin}
                        onChange={e=>setDraftMin(Number(e.target.value))}
                        style={ms.slider}/>
                      <div style={ms.editorPreview}>
                        {draftMin*60 < s.secs
                          ? <span>🪙 {draftMin-Math.floor(s.secs/60)} coins on save</span>
                          : <span style={{color:"var(--sg-theme-muted,#59675e)"}}>Drag left to reduce</span>}
                      </div>
                      <button style={{...ms.saveBtn,...(draftMin*60>=s.secs?ms.saveBtnDisabled:{})}}
                        disabled={busy || draftMin*60>=s.secs} onClick={()=>save(s)}>
                        Save {fmtMins(draftMin*60)}
                      </button>
                      <button style={ms.removeBtn} disabled={busy} onClick={()=>remove(s)}>
                        Remove this session entirely
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <button style={ms.closeBtn} onClick={onClose}>Done</button>
      </SlideOut>
    </div>
  );
}
const ms = {
  overlay:{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:340},
  sheet:{background:"var(--sg-theme-neutral,#fff)",borderRadius:"24px 24px 0 0",padding:"20px 16px 28px",width:"100%",maxWidth:440,maxHeight:"85vh",overflowY:"auto"},
  header:{marginBottom:6},
  back:{background:"#F0F2EE",border:"none",borderRadius:"50%",width:32,height:32,fontSize:17,color:"var(--sg-theme-text,#33463A)",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,marginTop:2},
  title:{fontSize:19,fontWeight:700,color:"var(--sg-theme-text,#1a1a2e)",margin:0,letterSpacing:-0.2},
  subtitle:{fontSize:12,color:"var(--sg-theme-muted,#59675e)",marginTop:2,lineHeight:1.4,maxWidth:280},
  toast:{background:"#1a1a2e",color:"#fff",fontSize:12.5,fontWeight:600,borderRadius:10,padding:"8px 12px",margin:"8px 0",textAlign:"center"},
  empty:{textAlign:"center",color:"var(--sg-theme-muted,#59675e)",fontSize:13.5,padding:"36px 12px"},
  list:{display:"flex",flexDirection:"column",gap:8,marginTop:12},
  card:{background:"var(--sg-theme-neutral,#F9FBF8)",border:"1px solid #EEF2EC",borderRadius:14,overflow:"hidden"},
  row:{display:"flex",alignItems:"center",gap:10,width:"100%",background:"transparent",border:"none",padding:"11px 12px",cursor:"pointer",textAlign:"left"},
  icon:{width:34,height:34,borderRadius:10,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,flexShrink:0},
  subjLabel:{display:"block",fontSize:13.5,fontWeight:700,color:"var(--sg-theme-text,#1a1a2e)"},
  editedTag:{fontSize:9.5,fontWeight:700,color:"#8B5CB8",background:"#F4EEFA",borderRadius:8,padding:"1px 6px",marginLeft:6},
  adminTag:{fontSize:9.5,fontWeight:700,color:"var(--sg-theme-muted,#59675e)",background:"#F0F2EE",borderRadius:8,padding:"1px 6px",marginLeft:6},
  when:{display:"block",fontSize:11,color:"var(--sg-theme-muted,#59675e)",marginTop:1},
  dur:{fontSize:13.5,fontWeight:700,color:"var(--sg-theme-accent-strong,#2D6A4F)",flexShrink:0},
  chev:{fontSize:15,color:"var(--sg-theme-muted,#59675e)",fontWeight:700,flexShrink:0,width:14,textAlign:"center"},
  editor:{padding:"2px 14px 14px",borderTop:"1px solid #EEF2EC",marginTop:2},
  editorRow:{display:"flex",alignItems:"baseline",justifyContent:"space-between",marginTop:10,marginBottom:6},
  editorNow:{fontSize:20,fontWeight:800,color:"var(--sg-theme-text,#1a1a2e)"},
  editorWas:{fontSize:11.5,color:"var(--sg-theme-muted,#59675e)"},
  slider:{width:"100%",accentColor:"var(--sg-theme-accent,#2D6A4F)",cursor:"pointer"},
  editorPreview:{fontSize:12,fontWeight:600,color:"#C0392B",margin:"8px 0"},
  saveBtn:{display:"block",width:"100%",padding:"11px 0",background:"var(--sg-theme-accent,#2D6A4F)",border:"none",borderRadius:12,fontSize:13.5,fontWeight:700,color:"#fff",cursor:"pointer"},
  saveBtnDisabled:{background:"#D5DBD3",cursor:"not-allowed"},
  removeBtn:{display:"block",width:"100%",padding:"9px 0",background:"transparent",border:"none",fontSize:12,fontWeight:600,color:"#C0392B",cursor:"pointer",marginTop:6},
  closeBtn:{display:"block",width:"100%",marginTop:16,padding:"13px 0",background:"var(--sg-theme-primary-gradient,linear-gradient(135deg,#2D6A4F,#56B68B))",border:"none",borderRadius:14,fontSize:15,fontWeight:750,color:"#fff",cursor:"pointer",boxShadow:"0 5px 16px var(--sg-theme-shadow,rgba(45,106,79,.2))"},
};

// ── Admin Session Editor ──────────────────────────────────────────────────────
// Full-control counterpart to MySessionsPanel: any direction, any age, and can
// touch sessions the admin previously added (unlike the self-service tool,
// which locks those out for good reason). Reuses the same visual language
// (the `ms` styles above) so it doesn't feel like a bolted-on second product.
function AdminSessionEditor({ admin, username, onClose, onBack }) {
  const [sessions, setSessions] = useState(null); // null = loading
  const [openTs, setOpenTs] = useState(null);
  const [draftMin, setDraftMin] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [visibleCount, setVisibleCount] = useState(25);
  const showT = m => { setToast(m); setTimeout(()=>setToast(null), 2600); };

  const load = async () => {
    setSessions(null);
    const hist = await fbLoadHistory(username);
    setSessions([...hist].sort((a,b)=>b.ts-a.ts));
  };
  useEffect(() => { load(); }, [username]);

  const dayLabel = ts => {
    const d = new Date(ts), today = startOfDay(new Date()).getTime(), day = startOfDay(d).getTime();
    const diff = Math.round((today-day)/86400000);
    if(diff===0) return "Today";
    if(diff===1) return "Yesterday";
    if(diff<7) return d.toLocaleDateString(undefined,{weekday:"long"});
    return d.toLocaleDateString(undefined,{month:"short", day:"numeric", year: d.getFullYear()!==new Date().getFullYear()?"numeric":undefined});
  };
  const timeLabel = ts => new Date(ts).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});

  const openEditor = (s) => { setOpenTs(s.ts); setDraftMin(String(Math.floor(s.secs/60))); };

  const save = async (s) => {
    const newSecs = Math.round(Number(draftMin)*60);
    if(!Number.isFinite(newSecs) || newSecs<0){ showT("Enter a valid number of minutes"); return; }
    setBusy(true);
    const r = await fbAdminEditSession(admin, username, s.ts, newSecs);
    setBusy(false);
    if(r.ok){ showT(`Saved · ${r.coinsDelta!==0?`${r.coinsDelta>0?"+":""}${r.coinsDelta} 🪙`:"no coin change"}${r.wasAdminSession?" (admin entry, coins untouched)":""}`); setOpenTs(null); load(); }
    else showT(r.error);
  };
  const remove = async (s) => {
    setBusy(true);
    const r = await fbAdminEditSession(admin, username, s.ts, 0);
    setBusy(false);
    if(r.ok){ showT(`Session removed${r.coinsDelta?` · ${r.coinsDelta} 🪙`:""}`); setOpenTs(null); load(); }
    else showT(r.error);
  };

  const shown = sessions ? sessions.slice(0, visibleCount) : [];

  return (
    <div style={ms.overlay} className="sg-overlay-anim" onClick={onClose}>
      <SlideOut onDismiss={onBack || onClose} aria-label="Admin session editor" style={ms.sheet} className="sg-sheet-anim">
        <div style={ms.header} className="lumora-sheet-header">
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            {onBack && <button style={ms.back} onClick={onBack} aria-label="Back">←</button>}
            <div>
              <h3 style={ms.title}>Sessions — {username}</h3>
              <div style={ms.subtitle}>Full control: any direction, any age, admin entries included</div>
            </div>
          </div>
          {!onBack&&<DialogCloseButton onClick={onClose} aria-label="Close admin session editor"/>}
        </div>
        {toast && <div style={ms.toast}>{toast}</div>}

        {sessions===null ? (
          <div style={ms.empty}>Loading…</div>
        ) : sessions.length===0 ? (
          <div style={ms.empty}>No sessions recorded.</div>
        ) : (
          <>
            <div style={ms.list}>
              {shown.map(s => {
                const isOpen = openTs === s.ts;
                const draftSecs = Math.round((Number(draftMin)||0)*60);
                return (
                  <div key={s.ts} style={ms.card} className="sg-card-anim">
                    <button style={ms.row} onClick={()=> isOpen ? setOpenTs(null) : openEditor(s)}>
                      <span style={{...ms.icon, background:"#B8860B22"}}>{s.admin?"🛠":"📘"}</span>
                      <span style={{flex:1,textAlign:"left"}}>
                        <span style={ms.subjLabel}>
                          {s.subject}
                          {s.edited && <span style={ms.editedTag}>edited</span>}
                          {s.admin && <span style={ms.adminTag}>admin entry</span>}
                        </span>
                        <span style={ms.when}>{dayLabel(s.ts)} · {timeLabel(s.ts)}</span>
                      </span>
                      <span style={ms.dur}>{fmtMins(s.secs)}</span>
                      <span style={ms.chev}>{isOpen?"︿":"›"}</span>
                    </button>

                    {isOpen && (
                      <div style={ms.editor} className="sg-view-anim">
                        <div style={{display:"flex",alignItems:"center",gap:8,marginTop:10,marginBottom:8}}>
                          <input type="number" min="0" step="1" value={draftMin}
                            onChange={e=>setDraftMin(e.target.value)}
                            style={ase.numInput} placeholder="minutes"/>
                          <span style={ms.editorWas}>was {fmtMins(s.secs)}</span>
                        </div>
                        {!s.admin && Number.isFinite(draftSecs) && draftSecs!==s.secs && (
                          <div style={ms.editorPreview}>
                            <span style={{color: draftSecs<s.secs ? "#C0392B" : "#2D6A4F"}}>
                              🪙 {(Math.floor(draftSecs/60)-Math.floor(s.secs/60))} coins on save
                            </span>
                          </div>
                        )}
                        {s.admin && <div style={{...ms.editorPreview,color:"#aaa"}}>Admin entry — coins untouched either way</div>}
                        <button style={{...ms.saveBtn,...(busy?ms.saveBtnDisabled:{})}} disabled={busy} onClick={()=>save(s)}>
                          Save {Number.isFinite(draftSecs)?fmtMins(draftSecs):""}
                        </button>
                        <button style={ms.removeBtn} disabled={busy} onClick={()=>remove(s)}>
                          Remove this session entirely
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {sessions.length > visibleCount && (
              <button style={ase.showMoreBtn} onClick={()=>setVisibleCount(v=>v+25)}>
                Show {Math.min(25, sessions.length-visibleCount)} more ({sessions.length-visibleCount} left)
              </button>
            )}
          </>
        )}

        <button style={ms.closeBtn} onClick={onClose}>Done</button>
      </SlideOut>
    </div>
  );
}
const ase = {
  numInput:{flex:1,padding:"10px 12px",border:"1.5px solid #E5E9E2",borderRadius:10,fontSize:15,fontWeight:700,color:"#1a1a2e"},
  showMoreBtn:{display:"block",width:"100%",padding:"10px 0",background:"transparent",border:"none",fontSize:12.5,fontWeight:600,color:"#8B5CB8",cursor:"pointer",marginTop:4},
};

function AccountPanel({ user, admin, onClose, onBack }) {
  const readLinkedProviders=()=>auth.currentUser?.providerData?.map(provider=>provider.providerId)||[];
  const [adminCoins, setAdminCoins] = useState("");
  const [loading, setLoading]   = useState(true);
  const [recQ, setRecQ]         = useState(null);   // currently-set recovery question (or null)
  // change password
  const [curPw, setCurPw]       = useState("");
  const [newPw, setNewPw]       = useState("");
  const [confPw, setConfPw]     = useState("");
  const [pwMsg, setPwMsg]       = useState(null);   // {type:"ok"|"err", text}
  const [pwBusy, setPwBusy]     = useState(false);
  // recovery
  const [selQ, setSelQ]         = useState(RECOVERY_QUESTIONS[0]);
  const [ans, setAns]           = useState("");
  const [recMsg, setRecMsg]     = useState(null);
  const [recBusy, setRecBusy]   = useState(false);
  const [linkedProviders, setLinkedProviders] = useState(readLinkedProviders);
  const [linkMsg, setLinkMsg] = useState(null);
  const [linkBusy, setLinkBusy] = useState("");
  const [linkEmail, setLinkEmail] = useState(()=>auth.currentUser?.email||"");
  const [linkPassword, setLinkPassword] = useState("");
  const [linkPasswordConfirm, setLinkPasswordConfirm] = useState("");

  useEffect(()=>{ (async()=>{
    const info = await fbGetAccountInfo(user);
    if(info.ok){ setRecQ(info.recoveryQuestion); if(info.recoveryQuestion) setSelQ(info.recoveryQuestion); }
    setLinkedProviders(readLinkedProviders());
    setLinkEmail(auth.currentUser?.email||"");
    setLoading(false);
  })(); },[user]);

  const providerLinked=providerId=>linkedProviders.includes(providerId);
  const hasPasswordProvider=providerLinked("password");

  const changePassword = async () => {
    setPwMsg(null);
    if(!curPw){ setPwMsg({type:"err",text:"Enter your current password"}); return; }
    if(newPw.length<6){ setPwMsg({type:"err",text:"New password must be at least 6 characters"}); return; }
    if(newPw!==confPw){ setPwMsg({type:"err",text:"New passwords don't match"}); return; }
    if(newPw===curPw){ setPwMsg({type:"err",text:"New password must be different"}); return; }
    setPwBusy(true);
    const res = await fbChangePassword(user, curPw, newPw);
    setPwBusy(false);
    if(res.ok){
      setPwMsg({type:"ok",text:"Password updated ✓"});
      setCurPw(""); setNewPw(""); setConfPw("");
    } else setPwMsg({type:"err",text:res.error});
  };

  const saveRecovery = async () => {
    setRecMsg(null);
    if(!ans.trim()){ setRecMsg({type:"err",text:"Enter an answer"}); return; }
    setRecBusy(true);
    const res = await fbSetRecovery(user, selQ, ans);
    setRecBusy(false);
    if(res.ok){ setRecMsg({type:"ok",text:"Recovery question saved ✓"}); setRecQ(selQ); setAns(""); }
    else setRecMsg({type:"err",text:res.error});
  };

  const linkSocial = async kind => {
    const providerName=kind==="google"?"Google":"Apple";
    setLinkMsg(null);
    setLinkBusy(kind);
    const res=await fbLinkSocialProvider(kind);
    setLinkBusy("");
    if(res.ok){
      setLinkedProviders(readLinkedProviders());
      setLinkMsg({type:"ok",text:res.alreadyLinked?`${providerName} is already linked.`:`${providerName} sign-in linked ✓`});
    }else setLinkMsg({type:"err",text:res.error});
  };

  const linkEmailAndPassword = async () => {
    setLinkMsg(null);
    if(linkPassword!==linkPasswordConfirm){
      setLinkMsg({type:"err",text:"Passwords don't match."});
      return;
    }
    setLinkBusy("password");
    const res=await fbLinkEmailProvider(linkEmail,linkPassword);
    setLinkBusy("");
    if(res.ok){
      setLinkedProviders(readLinkedProviders());
      setLinkPassword("");setLinkPasswordConfirm("");
      setLinkMsg({type:"ok",text:res.alreadyLinked?"Email sign-in is already linked.":"Email and password sign-in linked ✓"});
    }else setLinkMsg({type:"err",text:res.error});
  };

  return (
    <div style={ap.overlay} className="sg-overlay-anim" onClick={onClose}>
      <SlideOut onDismiss={onBack || onClose} aria-label="Account settings" style={ap.modal} className="sg-sheet-anim">
        <div style={ap.header} className="lumora-sheet-header">
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            {onBack && <button style={ap.back} onClick={onBack} aria-label="Back">←</button>}
            <div>
              <div style={ap.kicker}>ACCOUNT</div>
              <h3 style={ap.title}>{user}</h3>
            </div>
          </div>
          <DialogCloseButton onClick={onClose} aria-label="Close account settings"/>
        </div>

        {loading ? (
          <p style={ap.loading}>Loading…</p>
        ) : (
          <>
            {/* No-recovery warning nudge */}
            {AUTH_FUNCTIONS_ENABLED && !recQ && (
              <div style={ap.warn}>
                <span style={{fontSize:16}}>⚠️</span>
                <span>No recovery question set — you won't be able to reset your password if you forget it.</span>
              </div>
            )}

            {/* Change password is available only after password sign-in is linked. */}
            {hasPasswordProvider && <div style={ap.section}>
              <div style={ap.secTitle}>Change password</div>
              <input style={ap.input} type="password" placeholder="Current password"
                value={curPw} onChange={e=>setCurPw(e.target.value)} autoComplete="current-password"/>
              <input style={ap.input} type="password" placeholder="New password"
                value={newPw} onChange={e=>setNewPw(e.target.value)} autoComplete="new-password"/>
              <input style={ap.input} type="password" placeholder="Confirm new password"
                value={confPw} onChange={e=>setConfPw(e.target.value)} autoComplete="new-password"/>
              {pwMsg && <div style={{...ap.msg,color:pwMsg.type==="ok"?"var(--sg-theme-accent-strong,#2D6A4F)":"#D9534F"}}>{pwMsg.text}</div>}
              <button style={{...ap.saveBtn,opacity:pwBusy?0.6:1}} disabled={pwBusy} onClick={changePassword}>
                {pwBusy?"Saving…":"Update password"}
              </button>
            </div>}

            <div style={ap.section}>
              <div style={ap.secTitle}>Linked sign-in methods</div>
              <div style={{fontSize:12.5,color:"#777",lineHeight:1.5,marginBottom:10}}>
                Pair more ways to sign in without creating a separate Lumora profile.
              </div>
              <div style={ap.linkedMethods} aria-label="Currently linked sign-in methods">
                {providerLinked("google.com")&&<span style={ap.linkedMethod}>G&nbsp; Google ✓</span>}
                {providerLinked("apple.com")&&<span style={ap.linkedMethod}>&nbsp; Apple ✓</span>}
                {hasPasswordProvider&&<span style={ap.linkedMethod}>✉&nbsp; Email ✓</span>}
              </div>
              {linkMsg && <div style={{...ap.msg,color:linkMsg.type==="ok"?"var(--sg-theme-accent-strong,#2D6A4F)":"#D9534F"}}>{linkMsg.text}</div>}
              {!providerLinked("google.com")&&<button style={{...ap.providerBtn,opacity:linkBusy?0.6:1}}
                disabled={!!linkBusy} onClick={()=>linkSocial("google")}>
                <span style={ap.providerIcon}>G</span><span>{linkBusy==="google"?"Linking Google…":"Link Google account"}</span>
              </button>}
              {APPLE_SIGN_IN_ENABLED&&!providerLinked("apple.com")&&<button style={{...ap.providerBtn,...ap.appleProviderBtn,opacity:linkBusy?0.6:1}}
                disabled={!!linkBusy} onClick={()=>linkSocial("apple")}>
                <span style={ap.providerIcon}></span><span>{linkBusy==="apple"?"Linking Apple…":"Link Apple account"}</span>
              </button>}
              {!hasPasswordProvider&&<div style={ap.emailLinkBox}>
                <div style={ap.emailLinkTitle}>Add email and password</div>
                <input style={ap.input} type="email" placeholder="Email address" autoComplete="email"
                  value={linkEmail} onChange={e=>setLinkEmail(e.target.value)}/>
                <input style={ap.input} type="password" placeholder="Create a password" autoComplete="new-password"
                  value={linkPassword} onChange={e=>setLinkPassword(e.target.value)}/>
                <input style={ap.input} type="password" placeholder="Confirm password" autoComplete="new-password"
                  value={linkPasswordConfirm} onChange={e=>setLinkPasswordConfirm(e.target.value)}/>
                <button style={{...ap.saveBtn,opacity:linkBusy?0.6:1}} disabled={!!linkBusy} onClick={linkEmailAndPassword}>
                  {linkBusy==="password"?"Linking email…":"Link email sign-in"}
                </button>
              </div>}
              {providerLinked("google.com")&&providerLinked("apple.com")&&hasPasswordProvider&&(
                <div style={ap.allLinked}>All available sign-in methods are linked.</div>
              )}
            </div>

            {/* Recovery question */}
            {AUTH_FUNCTIONS_ENABLED ? <div style={ap.section}>
              <div style={ap.secTitle}>Recovery question</div>
              {recQ && <div style={ap.current}>Current: <b>{recQ}</b></div>}
              <select style={ap.select} value={selQ} onChange={e=>setSelQ(e.target.value)}>
                {RECOVERY_QUESTIONS.map(q=><option key={q} value={q}>{q}</option>)}
              </select>
              <input style={ap.input} type="text" placeholder="Your answer"
                value={ans} onChange={e=>setAns(e.target.value)}/>
              {recMsg && <div style={{...ap.msg,color:recMsg.type==="ok"?"var(--sg-theme-accent-strong,#2D6A4F)":"#D9534F"}}>{recMsg.text}</div>}
              <button style={{...ap.saveBtn,opacity:recBusy?0.6:1}} disabled={recBusy} onClick={saveRecovery}>
                {recBusy?"Saving…":(recQ?"Update recovery question":"Set recovery question")}
              </button>
            </div> : <div style={ap.section}>
              <div style={ap.secTitle}>Recovery question</div>
              <div style={{fontSize:12.5,color:"#777",lineHeight:1.5}}>
                Recovery questions will be available after Lumora Cloud Functions are enabled.
              </div>
            </div>}
          </>
        )}

        {admin && (
          <div style={{...ap.section,border:"1.5px dashed #C9A0E8",background:"#FCFAFF"}}>
            <div style={{...ap.secTitle,color:"#8B5CB8"}}>🛠 Admin · your account</div>
            <div style={{fontSize:12.5,color:"#999",marginBottom:10}}>Balance: <b style={{color:"#B8860B"}}>🪙 {admin.coins}</b></div>
            <div style={{display:"flex",gap:8,marginBottom:9}}>
              <input style={{...ap.input,marginBottom:0,flex:1}} type="number" min="0" placeholder="Set my coins"
                value={adminCoins} onChange={e=>setAdminCoins(e.target.value)}/>
              <button style={{...ap.saveBtn,width:"auto",padding:"0 18px",marginTop:0,background:"#8B5CB8"}}
                onClick={()=>{ const n=parseInt(adminCoins,10); if(!isNaN(n)&&n>=0){ admin.setCoins(n); setAdminCoins(""); } }}>Set</button>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
              <button style={{...ap.saveBtn,marginTop:0,background:"#A78BC9"}} onClick={()=>admin.setCoins(admin.coins+1000)}>+1,000 🪙</button>
              <button style={{...ap.saveBtn,marginTop:0,background:"#A78BC9"}} onClick={()=>admin.setCoins(admin.coins+10000)}>+10,000 🪙</button>
              <button style={{...ap.saveBtn,gridColumn:"1 / -1",marginTop:0,background:"#8B5CB8"}} onClick={admin.grantAllSkins}>Unlock all test cosmetics</button>
            </div>
            <p style={{fontSize:11,color:"#B79FD0",marginTop:10,marginBottom:0,lineHeight:1.4}}>User tools (edit others, moderate) live in the menu → Admin Console.</p>
          </div>
        )}
        <div style={ap.section}>
          <DeleteAccountLink style={{color:"var(--sg-theme-text,#891F45)",textDecoration:"underline",fontWeight:700}}/>
        </div>
        <button style={ap.doneBtn} onClick={onClose}>Done</button>
      </SlideOut>
    </div>
  );
}
const ap = {
  overlay:{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:340},
  modal:{background:"var(--sg-theme-sheet,#F7FAF6)",borderRadius:"24px 24px 0 0",padding:"22px 18px 30px",width:"100%",maxWidth:440,maxHeight:"90vh",overflowY:"auto",boxShadow:"0 -8px 32px rgba(0,0,0,0.18)"},
  header:{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:16},
  back:{background:"var(--sg-theme-control-track,#EAEFE7)",border:"none",borderRadius:"50%",width:30,height:30,fontSize:16,color:"var(--sg-theme-muted,#666)",cursor:"pointer",flexShrink:0,lineHeight:1,marginTop:4},
  kicker:{fontSize:10,fontWeight:700,color:"var(--sg-theme-accent-strong,#7AA56B)",letterSpacing:"1.5px",marginBottom:2},
  title:{fontSize:21,fontWeight:800,color:"#1a1a2e",margin:0,letterSpacing:"-0.5px"},
  loading:{textAlign:"center",color:"#888",padding:"30px 0"},
  warn:{display:"flex",gap:9,alignItems:"flex-start",background:"#FFF6E5",border:"1.5px solid #F0D98C",borderRadius:14,padding:"12px 14px",fontSize:12.5,color:"#8A6D2F",lineHeight:1.45,marginBottom:16,fontWeight:600},
  section:{background:"var(--sg-theme-neutral,#fff)",borderRadius:16,padding:"16px 15px",marginBottom:14,boxShadow:"0 1px 4px rgba(0,0,0,0.05)"},
  secTitle:{fontSize:14,fontWeight:800,color:"#1a1a2e",marginBottom:12},
  current:{fontSize:12,color:"#888",marginBottom:10,lineHeight:1.4},
  input:{display:"block",width:"100%",boxSizing:"border-box",padding:"11px 13px",border:"1.5px solid var(--sg-theme-border,#E0E8DC)",borderRadius:12,fontSize:14,marginBottom:9,background:"var(--sg-theme-panel-solid,#FAFCF9)",color:"var(--sg-theme-text,#1a1a2e)",outline:"none"},
  select:{display:"block",width:"100%",boxSizing:"border-box",padding:"11px 13px",border:"1.5px solid var(--sg-theme-border,#E0E8DC)",borderRadius:12,fontSize:13.5,marginBottom:9,background:"var(--sg-theme-panel-solid,#FAFCF9)",color:"var(--sg-theme-text,#1a1a2e)",outline:"none",cursor:"pointer"},
  msg:{fontSize:12.5,fontWeight:600,margin:"2px 2px 10px"},
  saveBtn:{display:"block",width:"100%",padding:"12px 0",background:"var(--sg-theme-accent,#2D6A4F)",border:"none",borderRadius:12,fontSize:14,fontWeight:700,color:"#fff",cursor:"pointer",marginTop:3},
  linkedMethods:{display:"flex",flexWrap:"wrap",gap:7,marginBottom:11},
  linkedMethod:{display:"inline-flex",alignItems:"center",padding:"6px 9px",borderRadius:999,background:"var(--sg-theme-accent-wash,#E8F5EE)",color:"var(--sg-theme-accent-strong,#2D6A4F)",fontSize:11,fontWeight:750},
  providerBtn:{display:"flex",alignItems:"center",justifyContent:"center",gap:9,width:"100%",padding:"11px 12px",marginTop:8,border:"1.5px solid var(--sg-theme-border,#DDE5DB)",borderRadius:12,background:"var(--sg-theme-panel-solid,#fff)",color:"var(--sg-theme-text,#26362D)",fontSize:13.5,fontWeight:700,cursor:"pointer"},
  appleProviderBtn:{background:"#1F2421",borderColor:"#1F2421",color:"#fff"},
  providerIcon:{display:"inline-grid",placeItems:"center",width:20,fontSize:16,fontWeight:800,lineHeight:1},
  emailLinkBox:{marginTop:10,paddingTop:12,borderTop:"1px solid var(--sg-theme-border,#E0E8DC)"},
  emailLinkTitle:{fontSize:12.5,fontWeight:750,color:"var(--sg-theme-text,#33463A)",marginBottom:9},
  allLinked:{padding:"10px 12px",borderRadius:11,background:"var(--sg-theme-accent-wash,#E8F5EE)",color:"var(--sg-theme-accent-strong,#2D6A4F)",fontSize:12,fontWeight:700,textAlign:"center"},
  doneBtn:{display:"block",width:"100%",marginTop:6,padding:"14px 0",background:"var(--sg-theme-control-track,#F0F2EE)",border:"none",borderRadius:14,fontSize:15,fontWeight:700,color:"var(--sg-theme-muted,#666)",cursor:"pointer"},
};

const formatAnnouncementDate = ms => {
  if(!ms)return "Just now";
  try{return new Intl.DateTimeFormat(undefined,{day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(ms));}
  catch{return new Date(ms).toLocaleString();}
};

function AnnouncementComposer({initial=null,busy,onCancel,onSubmit}){
  const [draft,setDraft]=useState(()=>({
    title:initial?.title||"",message:initial?.message||"",category:initial?.category||"",
  }));
  const [preview,setPreview]=useState(false);
  const setField=(key,value)=>setDraft(current=>({...current,[key]:value}));
  return (
    <section className="sg-announcement-composer" style={announceStyles.composer} aria-label={initial?"Edit announcement":"New announcement"}>
      <div style={announceStyles.sectionTop}>
        <strong style={announceStyles.sectionTitle}>{initial?"Edit announcement":"New announcement"}</strong>
        <button type="button" style={announceStyles.textBtn} onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
      {preview ? (
        <div style={announceStyles.preview}>
          <div style={announceStyles.official}>🌿 OFFICIAL STUDYGROVE ANNOUNCEMENT</div>
          {draft.category&&<span style={announceStyles.category}>{draft.category}</span>}
          <h3 className="sg-announcement-title" style={announceStyles.postTitle}>{draft.title||"Untitled announcement"}</h3>
          <div className="sg-announcement-copy" style={announceStyles.message}>{draft.message||"Your message preview will appear here."}</div>
        </div>
      ) : (
        <>
          <label style={announceStyles.label}>Title
            <input value={draft.title} maxLength={100} onChange={e=>setField("title",e.target.value)}
              style={announceStyles.input} placeholder="A short, clear title"/>
          </label>
          <label style={announceStyles.label}>Message
            <textarea value={draft.message} maxLength={5000} onChange={e=>setField("message",e.target.value)}
              style={announceStyles.textarea} placeholder="Write the full announcement…"/>
          </label>
          <label style={announceStyles.label}>Category <span style={announceStyles.optional}>optional</span>
            <select value={draft.category} onChange={e=>setField("category",e.target.value)} style={announceStyles.input}>
              <option value="">No category</option>
              <option value="Update">Update</option>
              <option value="Event">Event</option>
              <option value="Important">Important</option>
            </select>
          </label>
        </>
      )}
      <div style={announceStyles.composerActions}>
        <button type="button" style={announceStyles.secondaryBtn} onClick={()=>setPreview(value=>!value)} disabled={busy}>
          {preview?"Edit draft":"Preview"}
        </button>
        <button type="button" style={{...announceStyles.primaryBtn,...(busy?announceStyles.disabled:{})}}
          onClick={()=>onSubmit(draft)} disabled={busy||!draft.title.trim()||!draft.message.trim()}>
          {busy?"Saving…":initial?"Save changes":"Publish"}
        </button>
      </div>
    </section>
  );
}

function Announcements({user,isAdmin,theme,lastReadAt,onRead}){
  const password="";
  const [open,setOpen]=useState(false);
  const [current,setCurrent]=useState(null);
  const [currentLoading,setCurrentLoading]=useState(true);
  const [currentError,setCurrentError]=useState("");
  const [selectedId,setSelectedId]=useState("");
  const [selected,setSelected]=useState(null);
  const [archiveOpen,setArchiveOpen]=useState(false);
  const [archive,setArchive]=useState([]);
  const [archiveCursor,setArchiveCursor]=useState(null);
  const [archiveMore,setArchiveMore]=useState(false);
  const [archiveLoading,setArchiveLoading]=useState(false);
  const [archiveError,setArchiveError]=useState("");
  const [composer,setComposer]=useState(null);
  const [adminBusy,setAdminBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const [expanded,setExpanded]=useState(false);
  const closeButtonRef=useRef(null);
  const panelRef=useRef(null);

  useEffect(()=>fbWatchCurrentAnnouncement(value=>{
    setCurrent(value);setCurrentLoading(false);setCurrentError("");
  },()=>{setCurrentLoading(false);setCurrentError("Announcements couldn't be loaded.");}),[]);

  useEffect(()=>{
    if(!selectedId||selectedId===current?.id){setSelected(null);return;}
    return fbWatchAnnouncement(selectedId,value=>setSelected(value),()=>setCurrentError("That announcement couldn't be loaded."));
  },[selectedId,current?.id]);

  useEffect(()=>{
    if(!current?.id)return;
    if(!open)setSelectedId(current.id);
    setArchive([]);setArchiveCursor(null);setArchiveMore(false);setArchiveOpen(false);
  },[current?.id,open]);

  const markRead=useCallback(()=>{
    if(!current?.publishedAtMs||current.publishedAtMs<=Number(lastReadAt||0))return;
    onRead(current.publishedAtMs);
  },[current?.publishedAtMs,lastReadAt,onRead]);
  useEffect(()=>{if(open)markRead();},[open,markRead]);

  useEffect(()=>{
    if(!open)return;
    const marker=`announcements_${Date.now()}`;
    window.history.pushState({...window.history.state,sgAnnouncements:marker},"");
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const closeFromHistory=()=>setOpen(false);
    const onKey=e=>{
      if(e.key==="Escape"){
        e.preventDefault();
        if(window.history.state?.sgAnnouncements===marker)window.history.back();
        else setOpen(false);
      }else if(e.key==="Tab"&&panelRef.current){
        const focusable=[...panelRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        )].filter(node=>node.offsetParent!==null);
        if(!focusable.length)return;
        const first=focusable[0],last=focusable.at(-1);
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
      }
    };
    window.addEventListener("popstate",closeFromHistory);
    document.addEventListener("keydown",onKey);
    requestAnimationFrame(()=>closeButtonRef.current?.focus());
    return ()=>{
      document.body.style.overflow=previousOverflow;
      window.removeEventListener("popstate",closeFromHistory);
      document.removeEventListener("keydown",onKey);
    };
  },[open]);

  const openPanel=()=>{
    setSelectedId(current?.id||"");setComposer(null);setFeedback("");setOpen(true);
  };
  const closePanel=()=>{
    if(window.history.state?.sgAnnouncements)window.history.back();
    else setOpen(false);
  };
  const loadArchive=async({append=false}={})=>{
    if(archiveLoading)return;
    setArchiveLoading(true);setArchiveError("");
    try{
      const result=await fbLoadAnnouncementArchive(append?archiveCursor:null,5);
      const filtered=result.items.filter(item=>item.id!==current?.id);
      setArchive(items=>append?[...items,...filtered]:filtered);
      setArchiveCursor(result.cursor);setArchiveMore(result.hasMore);
    }catch{setArchiveError("Previous announcements couldn't be loaded.");}
    finally{setArchiveLoading(false);}
  };
  const toggleArchive=()=>{
    const next=!archiveOpen;setArchiveOpen(next);
    if(next&&!archive.length)loadArchive();
  };
  const activePost=selectedId&&selectedId!==current?.id?selected:current;
  const handleAdminSubmit=async draft=>{
    if(adminBusy)return;
    setAdminBusy(true);setFeedback("");
    try{
      if(composer?.mode==="edit"){
        await fbEditAnnouncement(user,password,composer.id,draft);
        setFeedback("Announcement updated. Replies and reactions were preserved.");
      }else{
        const id=await fbPublishAnnouncement(user,password,draft);
        setSelectedId(id);
        setFeedback("Announcement published.");
      }
      setComposer(null);
    }catch(e){setFeedback(e.message||"The announcement couldn't be saved.");}
    finally{setAdminBusy(false);}
  };
  const archiveCurrent=async()=>{
    if(adminBusy||!activePost)return;
    setAdminBusy(true);setFeedback("");
    try{
      await fbArchiveAnnouncement(user,password,activePost.id);
      setFeedback("Announcement moved to the archive.");
    }catch(e){setFeedback(e.message||"The announcement couldn't be archived.");}
    finally{setAdminBusy(false);}
  };
  const deletePost=async()=>{
    if(adminBusy||!activePost)return;
    if(!window.confirm(`Delete “${activePost.title}”? Its discussion will no longer be visible.`))return;
    setAdminBusy(true);setFeedback("");
    try{
      await fbDeleteAnnouncement(user,password,activePost.id);
      setSelectedId(current?.id===activePost.id?"":current?.id||"");
      setFeedback("Announcement deleted.");
    }catch(e){setFeedback(e.message||"The announcement couldn't be deleted.");}
    finally{setAdminBusy(false);}
  };
  const unread=!!current?.publishedAtMs&&current.publishedAtMs>Number(lastReadAt||0);
  const longMessage=(activePost?.message||"").length>520;

  return createPortal((
    <div className={`sg-announcement-root ${theme==="dark"?"sg-announcement-root--dark":""}`}>
      <button type="button" className="sg-announcement-launcher" onClick={openPanel}
        aria-label={`Open announcements${unread?", unread announcement":""}`} aria-haspopup="dialog">
        <span aria-hidden="true">📣</span>
        <span className="sg-announcement-launcher-label">Announcements</span>
        {unread&&<span className="sg-announcement-unread" aria-hidden="true"/>}
      </button>
      {open&&(
        <>
          <div className="sg-announcement-backdrop" onClick={closePanel} aria-hidden="true"/>
          <aside ref={panelRef} className="sg-announcement-panel" role="dialog" aria-modal="true" aria-labelledby="announcement-panel-title">
            <div style={announceStyles.panelHeader}>
              <div style={{minWidth:0}}>
                <div style={announceStyles.panelKicker}>STUDYGROVE COMMUNITY</div>
                <h2 id="announcement-panel-title" style={announceStyles.panelTitle}>Announcements</h2>
              </div>
              <DialogCloseButton ref={closeButtonRef} onClick={closePanel} aria-label="Close announcements"/>
            </div>
            <div className="sg-announcement-scroll">
              {isAdmin&&!composer&&(
                <button type="button" style={announceStyles.newBtn} onClick={()=>setComposer({mode:"new"})}>
                  ＋ New announcement
                </button>
              )}
              {composer&&(
                <AnnouncementComposer key={`${composer.mode}_${composer.id||"new"}`}
                  initial={composer.mode==="edit"?activePost:null} busy={adminBusy}
                  onCancel={()=>setComposer(null)} onSubmit={handleAdminSubmit}/>
              )}
              {feedback&&<div style={feedback.toLowerCase().includes("couldn")||feedback.toLowerCase().includes("only")?announceStyles.error:announceStyles.success} role="status">{feedback}</div>}
              {currentLoading ? (
                <div style={announceStyles.loading} aria-live="polite">
                  <div className="sg-skeleton" style={{height:18,width:"50%",marginBottom:10}}/>
                  <div className="sg-skeleton" style={{height:120}}/>
                </div>
              ) : currentError ? (
                <div style={announceStyles.error} role="alert">{currentError}</div>
              ) : !current ? (
                <div style={announceStyles.empty}>
                  <div style={{fontSize:30,marginBottom:8}}>🌱</div>
                  <strong>No announcements yet</strong>
                  <span>{isAdmin?"Publish the first Lumora update when you're ready.":"Official Lumora updates will appear here."}</span>
                </div>
              ) : activePost ? (
                <>
                  {activePost.id!==current.id&&(
                    <button type="button" style={announceStyles.backCurrent} onClick={()=>{setSelectedId(current.id);setExpanded(false);}}>
                      ← Current announcement
                    </button>
                  )}
                  <article style={announceStyles.post}>
                    <div style={announceStyles.postTop}>
                      <div style={announceStyles.official}>🌿 OFFICIAL STUDYGROVE ANNOUNCEMENT</div>
                      {activePost.category&&<span style={announceStyles.category}>{activePost.category}</span>}
                    </div>
                    <h3 className="sg-announcement-title" style={announceStyles.postTitle}>{activePost.title}</h3>
                    <time style={announceStyles.postTime} dateTime={new Date(activePost.publishedAtMs||activePost.createdAtMs||0).toISOString()}>
                      {formatAnnouncementDate(activePost.publishedAtMs||activePost.createdAtMs)}
                      {activePost.editedAtMs?" · edited":""}
                    </time>
                    <div className={`sg-announcement-copy ${longMessage&&!expanded?"sg-announcement-clamp":""}`} style={announceStyles.message}>
                      {activePost.message}
                    </div>
                    {longMessage&&(
                      <button type="button" style={announceStyles.readMore} onClick={()=>setExpanded(value=>!value)}>
                        {expanded?"Show less":"Read more"}
                      </button>
                    )}
                    {isAdmin&&(
                      <div style={announceStyles.adminActions}>
                        <button type="button" style={announceStyles.adminAction} onClick={()=>setComposer({mode:"edit",id:activePost.id})} disabled={adminBusy}>Edit</button>
                        {activePost.status==="published"&&<button type="button" style={announceStyles.adminAction} onClick={archiveCurrent} disabled={adminBusy}>Archive</button>}
                        <button type="button" style={{...announceStyles.adminAction,color:"#B75D4A"}} onClick={deletePost} disabled={adminBusy}>Delete</button>
                      </div>
                    )}
                  </article>
                  <section style={announceStyles.archiveSection}>
                    <button type="button" style={announceStyles.archiveToggle} onClick={toggleArchive} aria-expanded={archiveOpen}>
                      <span>Previous announcements</span>
                      <span className="sg-centered-chevron" style={{transform:archiveOpen?"rotate(180deg)":"none",transition:"transform .2s ease"}}>▾</span>
                    </button>
                    {archiveOpen&&(
                      <div style={announceStyles.archiveList}>
                        {archiveError&&<div style={announceStyles.error}>{archiveError}</div>}
                        {!archiveLoading&&!archive.length&&!archiveError&&<div style={announceStyles.archiveEmpty}>No previous announcements.</div>}
                        {archive.map(item=>(
                          <button type="button" key={item.id} className="sg-announcement-archive-row"
                            style={{...announceStyles.archiveRow,...(item.id===activePost.id?announceStyles.archiveRowActive:{})}}
                            onClick={()=>{setSelectedId(item.id);setExpanded(false);}}>
                            <span style={{minWidth:0,textAlign:"left"}}>
                              <span className="sg-announcement-title" style={announceStyles.archiveTitle}>{item.title}</span>
                              <span style={announceStyles.archiveMeta}>
                                {item.category&&<>{item.category} · </>}{formatAnnouncementDate(item.publishedAtMs)}
                              </span>
                            </span>
                            <span style={announceStyles.archiveCount}>💬 {Number(item.replyCount)||0}</span>
                          </button>
                        ))}
                        {archiveLoading&&<div className="sg-skeleton" style={{height:54}}/>}
                        {archiveMore&&!archiveLoading&&(
                          <button type="button" style={announceStyles.loadMoreBtn} onClick={()=>loadArchive({append:true})}>Load more</button>
                        )}
                      </div>
                    )}
                  </section>
                </>
              ) : (
                <div style={announceStyles.loading}>Loading announcement…</div>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  ),document.body);
}

const announceStyles = {
  panelHeader:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"calc(17px + env(safe-area-inset-top)) 16px 13px",borderBottom:"1px solid #E3EAE0",background:"var(--sg-theme-neutral,rgba(255,255,255,.86))",backdropFilter:"blur(10px)"},
  panelKicker:{fontSize:9.5,fontWeight:800,letterSpacing:"1.3px",color:"var(--sg-theme-accent-strong,#7AA56B)"},
  panelTitle:{fontSize:20,fontWeight:800,letterSpacing:"-.4px",margin:"2px 0 0",color:"#213127"},
  newBtn:{display:"block",width:"100%",padding:"10px 12px",margin:"14px 0 10px",border:"1px solid #D7E4D3",borderRadius:12,background:"var(--sg-theme-neutral,#fff)",color:"var(--sg-theme-accent-strong,#376048)",fontSize:12.5,fontWeight:750,cursor:"pointer"},
  loading:{padding:"18px 0"},
  empty:{display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",gap:5,color:"#718076",fontSize:12.5,lineHeight:1.45,padding:"46px 18px"},
  error:{background:"#FFF1ED",border:"1px solid #F0C7BB",borderRadius:11,padding:"9px 11px",fontSize:11.5,color:"#A65343",lineHeight:1.4,margin:"10px 0"},
  success:{background:"#EFF8ED",border:"1px solid #CFE4CA",borderRadius:11,padding:"9px 11px",fontSize:11.5,color:"#3C6A48",lineHeight:1.4,margin:"10px 0"},
  post:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E1E9DE",borderRadius:16,padding:"14px",margin:"14px 0 12px",boxShadow:"0 2px 8px rgba(31,52,37,.045)"},
  postTop:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:8},
  official:{fontSize:8.5,fontWeight:800,letterSpacing:".75px",color:"#63806B",lineHeight:1.25},
  category:{display:"inline-flex",alignItems:"center",borderRadius:20,padding:"3px 7px",background:"#EEF5EB",color:"#55715D",fontSize:9.5,fontWeight:750,whiteSpace:"nowrap"},
  postTitle:{fontSize:18,fontWeight:800,letterSpacing:"-.35px",lineHeight:1.2,color:"#22332A",margin:"0 0 5px"},
  postTime:{display:"block",fontSize:10.5,color:"#98A099",marginBottom:11},
  message:{fontSize:13.5,lineHeight:1.62,color:"#46544A"},
  readMore:{border:0,background:"transparent",padding:"7px 0 2px",color:"#4E7A5D",fontSize:11.5,fontWeight:750,cursor:"pointer"},
  reactions:{display:"flex",alignItems:"center",gap:5,flexWrap:"wrap",marginTop:10},
  reaction:{display:"inline-flex",alignItems:"center",gap:3,minHeight:27,padding:"3px 7px",border:"1px solid #E2E8DF",borderRadius:16,background:"var(--sg-theme-neutral,#F9FBF8)",fontSize:13,cursor:"pointer",color:"#637068"},
  reactionActive:{borderColor:"#A8CEAD",background:"#EEF8ED",boxShadow:"0 0 0 2px rgba(93,157,104,.08)"},
  reactionCount:{fontSize:9.5,fontWeight:750},
  adminActions:{display:"flex",alignItems:"center",gap:5,marginTop:11,paddingTop:9,borderTop:"1px solid #EEF2EC"},
  adminAction:{border:"1px solid #E0E7DD",borderRadius:9,background:"#FAFCF9",padding:"6px 9px",color:"#58705F",fontSize:10.5,fontWeight:700,cursor:"pointer"},
  backCurrent:{border:0,background:"transparent",color:"#4E795B",fontSize:11.5,fontWeight:750,padding:"13px 1px 0",cursor:"pointer"},
  discussion:{margin:"0 0 12px"},
  discussionHead:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:8},
  discussionTitle:{fontSize:13,fontWeight:800,color:"#33473A",margin:0},
  replyTotal:{fontSize:10.5,color:"#909B92"},
  replyComposer:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E1E9DE",borderRadius:13,padding:9},
  replyInput:{display:"block",width:"100%",border:0,outline:0,resize:"vertical",minHeight:54,maxHeight:180,background:"transparent",fontFamily:"inherit",fontSize:12.5,lineHeight:1.45,color:"#36443A"},
  replyComposerFoot:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,borderTop:"1px solid #F0F3EF",paddingTop:7},
  charCount:{fontSize:9.5,color:"#A2AAA3"},
  replyBtn:{border:0,borderRadius:9,background:"#477458",color:"#fff",padding:"7px 12px",fontSize:11,fontWeight:750,cursor:"pointer"},
  disabled:{opacity:.5,cursor:"not-allowed"},
  replyLoading:{padding:"10px 0"},
  emptyReplies:{textAlign:"center",fontSize:11.5,color:"#8C978E",padding:"22px 10px"},
  replyList:{display:"flex",flexDirection:"column",gap:7,marginTop:9},
  reply:{display:"flex",alignItems:"flex-start",gap:8,background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E5EBE3",borderRadius:12,padding:"9px 9px 8px"},
  replyAvatar:{width:27,height:27,borderRadius:"50%",display:"grid",placeItems:"center",flex:"0 0 27px",background:"#DDEBDD",color:"#3E684B",fontSize:11,fontWeight:800},
  replyBody:{minWidth:0,flex:1},
  replyMeta:{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:7},
  replyUser:{fontSize:11.5,color:"#34483A",lineHeight:1.25},
  replyTime:{fontSize:8.5,color:"#A0A7A1",whiteSpace:"nowrap"},
  replyMessage:{fontSize:11.5,lineHeight:1.48,color:"#536058",marginTop:3},
  replyActions:{display:"flex",alignItems:"flex-end",justifyContent:"space-between",gap:7},
  deleteReplyBtn:{border:0,background:"transparent",color:"#9C766D",fontSize:9.5,fontWeight:650,padding:"5px 1px",cursor:"pointer"},
  deletedReply:{fontSize:10.5,fontStyle:"italic",color:"#A2AAA3",padding:"9px 11px",border:"1px dashed #E1E6DF",borderRadius:10},
  archiveSection:{borderTop:"1px solid #E1E8DF",paddingTop:4,marginTop:16},
  archiveToggle:{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",border:0,background:"transparent",padding:"12px 1px",color:"#53685A",fontSize:12,fontWeight:750,cursor:"pointer"},
  archiveList:{display:"flex",flexDirection:"column",gap:6,paddingBottom:8},
  archiveRow:{width:"100%",border:"1px solid #E3E9E1",borderRadius:11,background:"var(--sg-theme-neutral,#fff)",padding:"9px 10px",cursor:"pointer",color:"#405047"},
  archiveRowActive:{borderColor:"#A9CDAE",background:"#F1F8F0"},
  archiveTitle:{display:"block",fontSize:11.5,fontWeight:750,lineHeight:1.3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},
  archiveMeta:{display:"block",fontSize:9.5,color:"#969F97",marginTop:2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},
  archiveCount:{fontSize:9.5,color:"#7F8B82",whiteSpace:"nowrap"},
  archiveEmpty:{textAlign:"center",fontSize:11,color:"#98A099",padding:"14px 8px"},
  loadMoreBtn:{display:"block",width:"100%",border:"1px solid #DFE7DD",borderRadius:9,background:"var(--sg-theme-neutral,#F9FBF8)",padding:"7px 10px",color:"#607265",fontSize:10.5,fontWeight:700,cursor:"pointer",margin:"7px 0"},
  composer:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid #DDE8DA",borderRadius:15,padding:12,margin:"14px 0 10px"},
  sectionTop:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:10},
  sectionTitle:{fontSize:13,color:"#33483A"},
  sectionTitleSmall:{fontSize:11.5,color:"#506158"},
  textBtn:{border:0,background:"transparent",color:"#7C8A7F",fontSize:10.5,fontWeight:700,cursor:"pointer"},
  label:{display:"block",fontSize:10.5,fontWeight:700,color:"#68766C",marginBottom:8},
  optional:{fontWeight:500,color:"#A0A8A1"},
  input:{display:"block",width:"100%",marginTop:4,padding:"9px 10px",border:"1px solid #DCE5D9",borderRadius:10,outline:0,background:"#FBFCFA",fontFamily:"inherit",fontSize:12.5,color:"#334139"},
  textarea:{display:"block",width:"100%",marginTop:4,padding:"9px 10px",border:"1px solid #DCE5D9",borderRadius:10,outline:0,background:"#FBFCFA",fontFamily:"inherit",fontSize:12.5,lineHeight:1.45,color:"#334139"},
  composerActions:{display:"flex",alignItems:"center",justifyContent:"flex-end",gap:7,marginTop:10},
  secondaryBtn:{border:"1px solid #DDE5DA",borderRadius:9,background:"var(--sg-theme-neutral,#F8FAF7)",padding:"8px 10px",color:"#617066",fontSize:10.5,fontWeight:700,cursor:"pointer"},
  primaryBtn:{border:0,borderRadius:9,background:"var(--sg-theme-accent,#3F6E50)",padding:"8px 12px",color:"#fff",fontSize:10.5,fontWeight:750,cursor:"pointer"},
  preview:{border:"1px solid #E3E9E1",borderRadius:11,background:"#FAFCF9",padding:11},
};

function PrivacyDataPanel({onClose,onBack,sharePresence,onPresenceChange}){
  return <div style={pd.overlay} className="sg-overlay-anim" onClick={onClose}>
    <SlideOut onDismiss={onBack || onClose} style={pd.sheet} className="sg-sheet-anim" aria-labelledby="privacy-data-title">
      <div style={pd.header} className="lumora-sheet-header sg-sheet-theme-header">
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <button style={ap.back} onClick={onBack||onClose} aria-label="Back">←</button>
          <div><div style={ap.kicker}>PRIVACY & DATA</div><h3 id="privacy-data-title" style={ap.title}>Privacy Policy</h3></div>
        </div>
        <DialogCloseButton onClick={onClose} aria-label="Close privacy policy"/>
      </div>
      <label className="launch-controls"><span><input type="checkbox" checked={sharePresence} onChange={event=>onPresenceChange(event.target.checked)}/> Share study status with accepted friends</span></label>
      <iframe title="Lumora Privacy Policy" srcDoc={PRIVACY_POLICY_WITHOUT_BRANDING} className="sg-privacy-policy-frame" style={pd.policyFrame}/>
    </SlideOut>
  </div>;
}
const pd={
  overlay:{...ap.overlay,zIndex:355},
  sheet:{...ap.modal,maxWidth:720,height:"94vh",maxHeight:"94vh",padding:"0",overflow:"hidden",display:"flex",flexDirection:"column",background:"var(--sg-theme-neutral,#fff)"},
  header:{...ap.header,flexShrink:0,position:"relative",zIndex:2,background:"var(--sg-theme-neutral,#FCFDFB)",padding:"20px clamp(18px,5vw,28px) 15px",marginBottom:0,borderBottom:"1px solid #E9EDE8"},
  policyFrame:{display:"block",width:"100%",flex:"1 1 auto",minHeight:0,border:0,background:"var(--sg-theme-neutral,#fff)"},
};
export function HeaderMenu({ initialAccountOpen=false, user, avatar, skinId, coins, streak, badgeCount, plannerNotificationCount, achievementsNotificationCount, friendRequestsNotificationCount, isAdmin, canAddTestCoins, activeView, onNavigate, themeStyle, backgroundId, animationMode, onAnimationModeChange, onTreeShop, onPremium, premiumActive, onBadges, onSessions, onProfile, onAccount, onPrivacyData, onFeedback, onSoundSettings, onNotifications, onCharacterEditor, onReplayOnboarding, onAdmin, onAddTestCoins, onLogout, onClose }) {
  const [accountOpen,setAccountOpen]=useState(initialAccountOpen);
  const accountButton=useRef(null);
  const [grantingCoins,setGrantingCoins]=useState(false);
  const [customisationOpen,setCustomisationOpen]=useState(false);
  const customisationButton=useRef(null);
  const backToMenu=()=>{
    setCustomisationOpen(false);
    requestAnimationFrame(()=>customisationButton.current?.focus());
  };
  const viewItems = [
    { id:"timer", icon:"⏱", label:"Focus", sub:"Timer and study session" },
    { id:"leaderboard", icon:"🏆", label:"Board", sub:"Rankings and groups", notificationCount:friendRequestsNotificationCount, notificationLabel:"incoming friend requests" },
    { id:"planner", icon:"▦", label:"Planner", sub:"Tasks and deadlines", notificationCount:plannerNotificationCount, notificationLabel:"planner notifications" },
    { id:"stats", icon:"📊", label:"Stats", sub:"Progress and history" },
  ];
  const customisationItems = [
    { icon:"🎨", label:"Edit character", sub:"Hair, skin and eye colour", onClick:onCharacterEditor },
    { icon:"🧑‍🎓", label:"Skins", sub:"Growth looks and unlocks", onClick:onTreeShop },
  ];
  const items = [
    { icon:"🎨", label:"Customisation", sub:"Character and skins", onClick:()=>setCustomisationOpen(open=>!open), ref:customisationButton },
    { icon:"🏅", label:"Achievements",  sub:`${badgeCount}/${BADGES.length} earned`, notificationCount:achievementsNotificationCount, notificationLabel:"unclaimed achievement rewards", onClick:onBadges },
    { icon:"📝", label:"My Sessions",   sub:"View your saved sessions", onClick:onSessions },
    ...(isAdmin ? [{ icon:"🛠", label:"Admin Console", sub:"User & moderation tools", onClick:onAdmin }] : []),
  ];
  const accountItems = [
    { icon:"⚙️", label:"Account settings", sub:"Sign-in, password and recovery", onClick:onAccount },
    { icon:"♫", label:"Sound & Audio", sub:"Effects, volume and previews", onClick:onSoundSettings },
    ...(onNotifications ? [{icon:"◷",id:"lumora-menu-notifications",label:"Notifications",sub:"Study sessions and reminders",onClick:onNotifications}] : []),
    ...(onPremium ? [{icon:"✦",label:"Subscriptions",id:"lumora-menu-subscriptions",sub:premiumActive?"Lumora Premium is active":"Plans and subscription settings",onClick:onPremium}] : []),
  ];
  const boringItems = [
    { icon:"⚙️", label:"Account", sub:"Sign-in, audio and preferences", onClick:()=>setAccountOpen(open=>!open) },
    { icon:"◇", label:"Privacy & Data", sub:"Read the Lumora privacy policy", onClick:onPrivacyData },
    { icon:"💡", label:"Suggest an improvement", sub:"Share an idea or report a problem", onClick:onFeedback },
    { icon:"👋", label:"Replay onboarding", sub:"Replay the full welcome flow", onClick:onReplayOnboarding },
  ];
  return createPortal((
    <div className="sg-shell" style={{...themeStyle,display:"contents"}} data-background={backgroundId}>
      <div style={hm.overlay} className="sg-overlay-anim" onClick={onClose}>
        <SlideOut onDismiss={onClose} style={hm.sheet} className="sg-sheet-anim sg-main-menu-sheet"
          aria-label="Menu"
          onKeyDown={event=>{if(event.key!=="Escape")return;if(accountOpen&&(!customisationOpen||event.target.closest("#sg-account-options")||event.target===accountButton.current)){event.stopPropagation();setAccountOpen(false);requestAnimationFrame(()=>accountButton.current?.focus());}else if(customisationOpen){event.stopPropagation();backToMenu();}}}>
        <header className="lumora-sheet-header lumora-menu-header"><h2>Menu</h2><DialogCloseButton onClick={onClose} aria-label="Close menu"/></header>
        <button type="button" style={hm.profile} className="sg-tap-card" onClick={onProfile} aria-label={`View ${user}'s study profile`}>
          <ProfileAvatar username={user} allow size={56} avatar={avatar} skinId={skinId}/>
          <div style={{flex:1,minWidth:0,textAlign:"left"}}>
            <div style={hm.name}>{user}</div>
            <div style={hm.meta}><AnimatedNumber value={coins} prefix="🪙 "/> · 🔥 {streak} day{streak!==1?"s":""}</div>
            <div style={hm.profileLink}>View study profile</div>
          </div>
          <span style={hm.chev} aria-hidden="true">›</span>
        </button>
        {canAddTestCoins && <button
          type="button"
          style={hm.testCoins}
          disabled={grantingCoins}
          onClick={async()=>{
            setGrantingCoins(true);
            await onAddTestCoins?.();
            setGrantingCoins(false);
          }}
        >
          <span aria-hidden="true">🪙</span>
          <span>{grantingCoins?"Adding…":"Add 1,000 test coins"}</span>
        </button>}
        <div style={hm.sectionLabel}>VIEWS</div>
        <div style={hm.list}>
          {viewItems.map(it=>{
            const isActive=activeView===it.id;
            return <button key={it.id} type="button" className="sg-tap-card" aria-current={isActive?"page":undefined}
              style={{...hm.item,...(isActive?hm.viewItemActive:{})}} onClick={()=>onNavigate(it.id)}>
              <span style={hm.itemIcon}>{it.icon}</span>
              <span style={{flex:1,textAlign:"left"}}>
                <span style={{...hm.itemLabel,...(isActive?hm.viewLabelActive:{})}}>{it.label}</span>
                <span style={hm.itemSub}>{it.sub}</span>
              </span>
              {it.notificationCount>0&&<span className="sg-notification-count" aria-label={`${it.notificationCount} ${it.notificationLabel}`}>
                {it.notificationCount>9?"9+":it.notificationCount}
              </span>}
              <span style={isActive?hm.activeMark:hm.chev} aria-hidden="true">{isActive?"✓":"›"}</span>
            </button>;
          })}
        </div>
        <div style={hm.divider}/>
        <div style={hm.sectionLabel}>SETTINGS</div>
        <div style={hm.list}>
          {items.map(it=>(
            <Fragment key={it.label}><button ref={it.ref} className="sg-tap-card" style={hm.item} onClick={it.onClick} aria-expanded={it.label==="Customisation"?customisationOpen:undefined} aria-controls={it.label==="Customisation"?"sg-customisation-options":undefined}>
              <span style={hm.itemIcon}>{it.icon}</span>
              <span style={{flex:1,textAlign:"left"}}>
                <span style={hm.itemLabel}>{it.label}</span>
                <span style={hm.itemSub}>{it.sub}</span>
              </span>
              {it.notificationCount>0&&<span className="sg-notification-count" aria-label={`${it.notificationCount} ${it.notificationLabel}`}>
                {it.notificationCount>9?"9+":it.notificationCount}
              </span>}
              <span style={hm.chev}>{it.label==="Customisation"?(customisationOpen?"⌃":"⌄"):"›"}</span>
            </button>
            {it.label==="Customisation"&&customisationOpen&&<div id="sg-customisation-options" className="sg-stats-menu-options" role="group" aria-label="Customisation options">{customisationItems.map(option=><button key={option.label} type="button" className="sg-tap-card" style={hm.item} onClick={option.onClick}><span style={hm.itemIcon} aria-hidden="true">{option.icon}</span><span style={{flex:1,textAlign:"left"}}><span style={hm.itemLabel}>{option.label}</span><span style={hm.itemSub}>{option.sub}</span></span><span style={hm.chev}>›</span></button>)}</div>}
            </Fragment>
          ))}
        </div>
        <div style={hm.divider}/>
        <div style={hm.sectionLabel}>THE BORING STUFF</div>
        <div style={hm.list}>
          {boringItems.map(it=>(
            <Fragment key={it.label}><button type="button" ref={it.label==="Account"?accountButton:undefined} className="sg-tap-card" style={hm.item} onClick={it.onClick} aria-expanded={it.label==="Account"?accountOpen:undefined} aria-controls={it.label==="Account"?"sg-account-options":undefined}>
              <span style={hm.itemIcon}>{it.icon}</span>
              <span style={{flex:1,textAlign:"left"}}>
                <span style={hm.itemLabel}>{it.label}</span>
                <span style={hm.itemSub}>{it.sub}</span>
              </span>
              <span style={hm.chev} aria-hidden="true">{it.label==="Account"?(accountOpen?"⌃":"⌄"):"›"}</span>
            </button>
            {it.label==="Account"&&accountOpen&&<div id="sg-account-options" className="sg-stats-menu-options" role="group" aria-label="Account options">{accountItems.map(option=><button key={option.label} id={option.id} type="button" className="sg-tap-card" style={hm.item} onClick={option.onClick}><span style={hm.itemIcon} aria-hidden="true">{option.icon}</span><span style={{flex:1,textAlign:"left"}}><span style={hm.itemLabel}>{option.label}</span><span style={hm.itemSub}>{option.sub}</span></span><span style={hm.chev} aria-hidden="true">›</span></button>)}</div>}
            </Fragment>
          ))}
        </div>
        <div style={hm.divider}/>
        <div style={hm.motionCard}>
          <div>
            <div style={hm.motionTitle}>Animations</div>
            <div style={hm.motionSub}>Reduce motion and background effects</div>
          </div>
          <div style={hm.motionOptions} role="group" aria-label="Animation level">
            {[
              ["device","Device"],
              ["full","Full"],
              ["off","None"],
            ].map(([id,label])=><button key={id} type="button" aria-pressed={animationMode===id}
              style={{...hm.motionOption,...(animationMode===id?hm.motionOptionOn:{})}}
              onClick={()=>onAnimationModeChange(id)}>{label}</button>)}
          </div>
        </div>
        <button type="button" style={hm.row} onClick={onLogout}>
          <span style={hm.itemIcon} aria-hidden="true">↩</span>
          <span style={{flex:1,textAlign:"left",fontSize:14,fontWeight:600,color:"#E07B54"}}>Sign out</span>
        </button>
        <button style={hm.closeBtn} onClick={onClose}>Close</button>
        </SlideOut>
      </div>
    </div>
  ),document.body);
}
const hm = {
  customisationHeader:{display:"flex",alignItems:"center",gap:12,padding:"4px 0 18px"},
  customisationTitle:{fontSize:19,fontWeight:800,color:"var(--sg-theme-text,#1a1a2e)",margin:"0 0 4px"},
  backBtn:{width:40,height:40,flexShrink:0,border:"1px solid var(--sg-theme-border,#EEF2EC)",borderRadius:12,background:"var(--sg-theme-neutral,#F9FBF8)",color:"var(--sg-theme-text,#1a1a2e)",fontSize:20,cursor:"pointer"},
  overlay:{position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:350},
  sheet:{background:"var(--sg-theme-neutral,#fff)",borderRadius:"24px 24px 0 0",padding:"10px 16px 28px",width:"100%",maxWidth:440,maxHeight:"92vh",overflowY:"auto",boxShadow:"0 -4px 24px rgba(0,0,0,0.15)"},
  grabber:{width:36,height:4,borderRadius:4,background:"#E0E0E0",margin:"0 auto 14px"},
  profile:{display:"flex",alignItems:"center",gap:12,padding:"14px 12px",width:"100%",background:"var(--sg-theme-neutral,#F9FBF8)",border:"1px solid var(--sg-theme-border,#EEF2EC)",borderRadius:14,cursor:"pointer",marginBottom:10},
  testCoins:{display:"flex",alignItems:"center",justifyContent:"center",gap:7,width:"100%",minHeight:40,margin:"-2px 0 10px",border:"1px solid #E8D28A",borderRadius:13,background:"#FFF8E7",color:"#8B6815",fontSize:12,fontWeight:750,cursor:"pointer"},
  avatar:{width:42,height:42,borderRadius:"50%",background:"var(--sg-theme-accent,#2D6A4F)",color:"#fff",fontSize:18,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center"},
  name:{fontSize:17,fontWeight:800,color:"var(--sg-theme-text,#1a1a2e)",overflowWrap:"anywhere"},
  meta:{fontSize:12,color:"var(--sg-theme-muted,#777)",marginTop:3},
  profileLink:{fontSize:11,fontWeight:750,color:"var(--sg-theme-accent-strong,#63317D)",marginTop:5},
  sectionLabel:{fontSize:10,fontWeight:800,letterSpacing:"1.2px",color:"var(--sg-theme-muted,#888)",padding:"2px 6px 7px"},
  list:{display:"flex",flexDirection:"column",gap:4},
  item:{display:"flex",alignItems:"center",gap:12,width:"100%",background:"var(--sg-theme-neutral,#F9FBF8)",border:"1px solid var(--sg-theme-border,#EEF2EC)",borderRadius:14,padding:"12px 14px",cursor:"pointer",transition:"background 0.15s"},
  viewItemActive:{background:"var(--sg-theme-panel-solid,#fff)",borderColor:"var(--sg-theme-accent,#2D6A4F)",boxShadow:"0 2px 10px var(--sg-theme-shadow,rgba(0,0,0,.08))"},
  itemIcon:{fontSize:20,width:24,textAlign:"center",flexShrink:0},
  itemLabel:{display:"block",fontSize:14,fontWeight:700,color:"#1a1a2e"},
  viewLabelActive:{color:"var(--sg-theme-accent-strong,#2D6A4F)"},
  itemSub:{display:"block",fontSize:11,color:"#aaa",marginTop:1},
  chev:{fontSize:18,color:"#ccc",fontWeight:700},
  activeMark:{fontSize:15,color:"var(--sg-theme-accent-strong,#2D6A4F)",fontWeight:800},
  divider:{height:1,background:"var(--sg-theme-border,#EEF2EC)",margin:"12px 0"},
  motionCard:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,padding:"7px 8px 10px"},
  motionTitle:{fontSize:13,fontWeight:750,color:"var(--sg-theme-text,#33463A)"},
  motionSub:{fontSize:9.5,color:"var(--sg-theme-muted,#98A099)",marginTop:2},
  motionOptions:{display:"flex",gap:3,padding:3,borderRadius:11,background:"var(--sg-theme-control-track,#EEF2EC)",flexShrink:0},
  motionOption:{border:0,borderRadius:8,background:"transparent",padding:"6px 8px",fontSize:9.5,fontWeight:750,color:"var(--sg-theme-muted,#7A867D)",cursor:"pointer"},
  motionOptionOn:{background:"var(--sg-theme-neutral,#fff)",color:"var(--sg-theme-accent-strong,#2D6A4F)",boxShadow:"0 1px 4px rgba(30,55,38,.12)"},
  row:{display:"flex",alignItems:"center",gap:12,width:"100%",background:"transparent",border:"none",borderRadius:12,padding:"11px 14px",cursor:"pointer"},
  closeBtn:{display:"block",width:"100%",marginTop:10,padding:"13px 0",background:"var(--sg-theme-control-track,#F5F7F2)",border:"none",borderRadius:14,fontSize:15,fontWeight:600,color:"var(--sg-theme-muted,#666)",cursor:"pointer"},
};


const ASSESSMENT_TYPES = ["Exam","Assignment","Test","Practical","Oral"];
const ASSESSMENT_FAMILY_META = {
  math:{label:"Mathematics",emoji:"📐",color:"#5B8DEF"},
  english:{label:"English",emoji:"📖",color:"#E07B54"},
  pe:{label:"Physical Education",emoji:"🏃",color:"#56B68B"},
  chemistry:{label:"Chemistry",emoji:"⚗️",color:"#7E71C9"},
  biology:{label:"Biology",emoji:"🧬",color:"#4E9A6B"},
  physics:{label:"Physics",emoji:"⚡",color:"#6786C8"},
  history:{label:"History",emoji:"📜",color:"#B47C52"},
  geography:{label:"Geography",emoji:"🌍",color:"#4D9BA6"},
  computing:{label:"Computing",emoji:"💻",color:"#687384"},
  art:{label:"Art",emoji:"🎨",color:"#C57BDB"},
  music:{label:"Music",emoji:"🎵",color:"#B56E9E"},
  languages:{label:"Languages",emoji:"💬",color:"#D18A58"},
  business:{label:"Business",emoji:"📊",color:"#B58A3D"},
  psychology:{label:"Psychology",emoji:"🧠",color:"#9272B4"},
  legal:{label:"Legal Studies",emoji:"⚖️",color:"#7586A0"},
  science:{label:"Science",emoji:"🔬",color:"#4B9B8C"},
  general:{label:"General Study",emoji:"📚",color:"#7AA56B"},
};
const newAssessmentId = () => {
  try { return crypto.randomUUID(); }
  catch { return `assessment-${Date.now()}-${Math.random().toString(36).slice(2,8)}`; }
};
const assessmentDateParts = value => {
  const exact=String(value||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(exact)return {year:+exact[1],month:+exact[2],day:+exact[3]};
  const parsed=new Date(value);
  if(isNaN(parsed.getTime()))return null;
  return {year:parsed.getFullYear(),month:parsed.getMonth()+1,day:parsed.getDate()};
};
const assessmentDayNumber = value => {
  const p=assessmentDateParts(value);
  return p ? Math.floor(Date.UTC(p.year,p.month-1,p.day)/86400000) : Number.POSITIVE_INFINITY;
};
const assessmentDateKey = value => {
  const p=assessmentDateParts(value);
  return p ? `${p.year}-${String(p.month).padStart(2,"0")}-${String(p.day).padStart(2,"0")}` : "";
};
const notificationExamDates = items => (Array.isArray(items)?items:[]).filter(Boolean).map(item=>({
  id:item.id,date:assessmentDateKey(item.date),time:item.time,completed:item.completed===true,
}));
const assessmentDaysRemaining = (value,now=new Date()) => {
  const today=Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
  return assessmentDayNumber(value)-today;
};
const assessmentLocalDate = value => {
  const p=assessmentDateParts(value);
  return p ? new Date(p.year,p.month-1,p.day,12,0,0,0) : null;
};
const formatAssessmentDate = (value,short=false) => {
  const d=assessmentLocalDate(value);
  if(!d)return "Date unavailable";
  return d.toLocaleDateString("en-AU",short
    ? {weekday:"short",day:"numeric",month:"short"}
    : {weekday:"short",day:"numeric",month:"short",year:"numeric"});
};
const assessmentDaysLabel = days => days===0 ? "Today" : days===1 ? "Tomorrow" : days>1 ? `${days} days` : `${Math.abs(days)}d ago`;
const assessmentUrgency = days => days<=3 ? "#D96F58" : days<=7 ? "#D6A53E" : "#56A77A";
const resolveAssessmentSubject = (assessment,subjects=[]) => {
  const raw=String(assessment?.subject||"").trim();
  const normalise=v=>String(v||"").trim().toLowerCase();
  const exact=subjects.find(s=>normalise(s.id)===normalise(raw)||normalise(s.label)===normalise(raw));
  if(exact)return exact;
  const haystack=raw||String(assessment?.name||"");
  const family=getSubjectBackdropFamily({id:haystack,label:haystack});
  const configured=subjects.find(s=>getSubjectBackdropFamily(s).id===family.id);
  if(configured)return configured;
  const fallback=ASSESSMENT_FAMILY_META[family.id]||ASSESSMENT_FAMILY_META.general;
  return {...fallback,label:raw||fallback.label,id:family.id};
};
const assessmentSort = (a,b) =>
  assessmentDayNumber(a.date)-assessmentDayNumber(b.date) ||
  String(a.time||"").localeCompare(String(b.time||"")) ||
  String(a.name||"").localeCompare(String(b.name||""));

function ExamCountdownModal({ exams, subjects, editIndex=null, onSave, onClose }) {
  const isNew=editIndex===null || editIndex<0 || !exams[editIndex];
  const original=isNew
    ? {id:newAssessmentId(),name:"",subject:"",date:"",type:"",time:"",location:"",notes:"",reminder:false}
    : {...exams[editIndex],id:exams[editIndex].id||newAssessmentId()};
  const [draft,setDraft]=useState(original);
  const [more,setMore]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const titleId=useId();
  const update=(key,value)=>setDraft(d=>({...d,[key]:value,...(key==="reminder"&&value?{reminderDismissed:false}:{})}));

  useEffect(()=>{
    const onKey=e=>{if(e.key==="Escape")onClose();};
    document.addEventListener("keydown",onKey);
    return()=>document.removeEventListener("keydown",onKey);
  },[onClose]);

  const save=async e=>{
    e.preventDefault();
    const name=String(draft.name||"").trim();
    if(!name||!draft.date){setError("Add an assessment name and date.");return;}
    setSaving(true);setError("");
    const clean={...draft,name,subject:String(draft.subject||"").trim(),location:String(draft.location||"").trim(),notes:String(draft.notes||"").trim()};
    const next=isNew ? [...exams,clean] : exams.map((x,i)=>i===editIndex?clean:x);
    const ok=await onSave(next);
    setSaving(false);
    if(ok===false){setError("Couldn’t save this assessment. Check your connection and try again.");return;}
    onClose();
  };
  const remove=async()=>{
    if(isNew||!window.confirm(`Delete “${draft.name||"this assessment"}”?`))return;
    setSaving(true);setError("");
    const ok=await onSave(exams.filter((_,i)=>i!==editIndex));
    setSaving(false);
    if(ok===false){setError("Couldn’t delete this assessment. Try again.");return;}
    onClose();
  };

  return (
    <div style={ec.overlay} className="sg-overlay-anim" onClick={onClose}>
      <form style={ec.modal} className="sg-pop-anim sg-assessment-editor" onSubmit={save}
        onClick={e=>e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div style={ec.header}>
          <div>
            <div style={ec.kicker}>UPCOMING ASSESSMENTS</div>
            <h3 id={titleId} style={ec.title}>{isNew?"Add assessment":"Edit assessment"}</h3>
          </div>
          <DialogCloseButton onClick={onClose} aria-label="Close assessment editor"/>
        </div>

        <label style={ec.label}>
          Assessment name
          <input autoFocus style={ec.input} placeholder="e.g. Chemistry Test" value={draft.name||""}
            onChange={e=>update("name",e.target.value)} maxLength={80}/>
        </label>
        <div style={ec.essentialGrid} className="sg-assessment-essential">
          <div style={ec.label}>
            <span>Subject</span>
            <TaskDropdown value={subjects.find(subject=>[subject.id,subject.label].some(value=>String(value).toLowerCase()===String(draft.subject||"").toLowerCase()))?.label||draft.subject||""}
              label="Assessment subject" placeholder="Select subject" placeholderIcon="◇"
              options={subjects.map(subject=>({value:subject.label,label:subject.label,icon:subject.emoji||"📘"}))}
              onChange={subject=>update("subject",subject)}/>
          </div>
          <div style={ec.label}>
            <span>Date</span>
            <TaskDatePicker value={draft.date||""} label="Assessment date" emptyLabel="Date" onChange={date=>update("date",date)}/>
          </div>
        </div>

        <button type="button" style={ec.moreBtn} onClick={()=>setMore(v=>!v)} aria-expanded={more}>
          <span>{more?"Hide details (optional)":"Show details (optional)"}</span>
          <span className="sg-centered-chevron" style={{...ec.moreChevron,transform:more?"rotate(180deg)":"none"}}>▾</span>
        </button>
        {more&&(
          <div style={ec.details} className="sg-view-anim">
            <div style={ec.essentialGrid} className="sg-assessment-essential">
              <div style={ec.label}>
                <span>Type</span>
                <TaskDropdown value={draft.type||""} label="Assessment type" placeholder="Not set" placeholderIcon="◇"
                  options={ASSESSMENT_TYPES.map((type,index)=>({value:type,label:type,icon:["📚","📄","✓","🔬","🎙️"][index]}))}
                  onChange={type=>update("type",type)}/>
              </div>
              <div style={ec.label}>
                <span>Start time</span>
                <AssessmentTimePicker value={draft.time||""} onChange={time=>update("time",time)}/>
              </div>
            </div>
            <label style={ec.label}>
              Location
              <input style={ec.input} placeholder="Optional" value={draft.location||""}
                onChange={e=>update("location",e.target.value)} maxLength={60}/>
            </label>
            <label style={ec.label}>
              Notes
              <textarea style={{...ec.input,...ec.textarea}} placeholder="Short preparation note" value={draft.notes||""}
                onChange={e=>update("notes",e.target.value)} maxLength={180}/>
            </label>
            <label style={ec.reminderRow}>
              <input type="checkbox" checked={Boolean(draft.reminder)} onChange={e=>update("reminder",e.target.checked)}/>
              <span><b>Approaching reminder</b><small style={{display:"block",marginTop:3}}>Show once when this assessment is three days away.</small></span>
            </label>
          </div>
        )}

        {error&&<div style={ec.error} role="alert">{error}</div>}
        <div style={ec.actions}>
          {!isNew&&<button type="button" style={ec.deleteBtn} onClick={remove} disabled={saving}>Delete</button>}
          <span style={{flex:1}}/>
          <button type="button" style={ec.cancelBtn} onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" style={ec.saveBtn} disabled={saving}>{saving?"Saving…":"Save"}</button>
        </div>
      </form>
    </div>
  );
}

const ec = {
  overlay:{position:"fixed",inset:0,background:"rgba(18,32,23,.44)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:300,padding:10},
  modal:{background:"var(--sg-theme-neutral,#fff)",borderRadius:20,padding:"22px 20px",width:"100%",maxWidth:430,height:"min(92dvh,760px)",maxHeight:"calc(100dvh - 20px)",display:"flex",flexDirection:"column",boxShadow:"0 12px 36px rgba(25,45,32,.2)",overflowY:"auto"},
  header:{display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:12,marginBottom:16},
  kicker:{fontSize:9,fontWeight:800,color:"var(--sg-theme-accent-strong,#7AA56B)",letterSpacing:"1.1px",marginBottom:2},
  title:{fontSize:19,fontWeight:800,color:"#1A2E22",margin:0,letterSpacing:"-.35px"},
  label:{display:"flex",flexDirection:"column",gap:5,fontSize:11,fontWeight:700,color:"#69756D",marginBottom:11,minWidth:0},
  input:{display:"block",width:"100%",minWidth:0,padding:"10px 11px",border:"1.5px solid #DDE6DA",borderRadius:11,fontSize:13,color:"#26362C",background:"var(--sg-theme-neutral,#fff)",outline:"none",fontFamily:"inherit"},
  essentialGrid:{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:9},
  moreBtn:{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",border:"none",background:"#F5F8F3",borderRadius:11,padding:"9px 11px",fontSize:11.5,fontWeight:700,color:"#627269",cursor:"pointer",marginTop:1},
  moreChevron:{fontSize:14,color:"#89968E",transition:"transform .2s ease"},
  details:{borderTop:"1px solid #EDF1EA",paddingTop:12,marginTop:12},
  textarea:{resize:"vertical",minHeight:66,lineHeight:1.4},
  reminderRow:{display:"flex",alignItems:"flex-start",gap:9,padding:"10px 11px",background:"#F4F8F2",borderRadius:11,fontSize:11.5,color:"#506057",cursor:"pointer"},
  error:{fontSize:11.5,color:"#A14F46",background:"#FBEDEA",border:"1px solid #F0D7D1",borderRadius:10,padding:"8px 10px",marginTop:10},
  actions:{display:"flex",alignItems:"center",gap:7,marginTop:"auto",paddingTop:17},
  deleteBtn:{padding:"9px 10px",background:"#FAECE9",border:"none",borderRadius:10,fontSize:11.5,fontWeight:700,color:"#A4574C",cursor:"pointer"},
  cancelBtn:{padding:"10px 12px",background:"#F1F4F0",border:"none",borderRadius:11,fontSize:12.5,fontWeight:700,color:"#657168",cursor:"pointer"},
  saveBtn:{padding:"10px 17px",background:"var(--sg-theme-accent,#2D6A4F)",border:"none",borderRadius:11,fontSize:12.5,fontWeight:750,color:"#fff",cursor:"pointer"},
};

function TaskDatePicker({value,onChange,label="Task due date",emptyLabel="Due Date"}){
  const selected=value?new Date(`${value}T00:00:00`):null;
  const [open,setOpen]=useState(false);
  const rootRef=useRef(null);
  const [month,setMonth]=useState(()=>selected||new Date());
  useEffect(()=>{if(selected)setMonth(selected);},[value]);
  useEffect(()=>{
    if(!open)return;
    const close=event=>{if(!rootRef.current?.contains(event.target))setOpen(false);};
    const escape=event=>{if(event.key==="Escape")setOpen(false);};
    document.addEventListener("pointerdown",close);
    document.addEventListener("keydown",escape);
    return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",escape);};
  },[open]);
  const days=useMemo(()=>{
    const first=new Date(month.getFullYear(),month.getMonth(),1);
    const start=new Date(first);
    start.setDate(first.getDate()-first.getDay());
    return Array.from({length:42},(_,index)=>{
      const date=new Date(start);date.setDate(start.getDate()+index);return date;
    });
  },[month]);
  const todayKey=taskDateKey(new Date());
  const choose=date=>{onChange(taskDateKey(date));setOpen(false);};
  return <div ref={rootRef} className="sg-task-date-picker">
    <button type="button" className="sg-task-date-button" onClick={()=>setOpen(show=>!show)} aria-expanded={open} aria-haspopup="dialog" aria-label={label}>
      <span aria-hidden="true">▦</span>
      <span>{value?formatAssessmentDate(value,true):emptyLabel}</span>
      <span aria-hidden="true" className="sg-centered-chevron">▾</span>
    </button>
    {open&&<div className="sg-task-calendar sg-pop-anim" role="dialog" aria-label={label}>
      <div className="sg-task-calendar-header">
        <button type="button" aria-label="Previous month" onClick={()=>setMonth(date=>new Date(date.getFullYear(),date.getMonth()-1,1))}>‹</button>
        <strong>{month.toLocaleDateString("en-AU",{month:"long",year:"numeric"})}</strong>
        <button type="button" aria-label="Next month" onClick={()=>setMonth(date=>new Date(date.getFullYear(),date.getMonth()+1,1))}>›</button>
      </div>
      <div className="sg-task-calendar-weekdays" aria-hidden="true">
        {["S","M","T","W","T","F","S"].map((day,index)=><span key={`${day}-${index}`}>{day}</span>)}
      </div>
      <div className="sg-task-calendar-grid">
        {days.map(date=>{
          const key=taskDateKey(date);
          return <button type="button" key={key} className="sg-task-calendar-day"
            data-outside={date.getMonth()!==month.getMonth()} data-today={key===todayKey} data-selected={key===value}
            aria-label={date.toLocaleDateString("en-AU",{day:"numeric",month:"long",year:"numeric"})}
            onClick={()=>choose(date)}>{date.getDate()}</button>;
        })}
      </div>
      <div className="sg-task-calendar-footer">
        <button type="button" onClick={()=>{onChange("");setOpen(false);}}>Clear</button>
        <button type="button" onClick={()=>choose(new Date())}>Today</button>
      </div>
    </div>}
  </div>;
}

function AssessmentTimePicker({value,onChange}){
  const rootRef=useRef(null);
  const [open,setOpen]=useState(false);
  const toParts=current=>{
    const match=/^(\d{1,2}):(\d{2})$/.exec(String(current||""));
    const hour24=match?Math.min(23,Number(match[1])):9;
    return {hour:String(hour24%12||12),minute:match?match[2]:"00",period:hour24>=12?"PM":"AM"};
  };
  const [parts,setParts]=useState(()=>toParts(value));
  useEffect(()=>{if(!open)setParts(toParts(value));},[value,open]);
  useEffect(()=>{
    if(!open)return;
    const close=event=>{if(!rootRef.current?.contains(event.target))setOpen(false);};
    document.addEventListener("pointerdown",close);
    return()=>document.removeEventListener("pointerdown",close);
  },[open]);
  const display=()=>{
    const match=/^(\d{1,2}):(\d{2})$/.exec(String(value||""));
    if(!match)return "Set time";
    const hour=Number(match[1]);
    return `${String(hour%12||12).padStart(2,"0")}:${match[2]} ${hour>=12?"PM":"AM"}`;
  };
  const apply=()=>{
    const hour=Math.max(1,Math.min(12,Number(parts.hour)||12));
    const minute=Math.max(0,Math.min(59,Number(parts.minute)||0));
    const hour24=(hour%12)+(parts.period==="PM"?12:0);
    onChange(`${String(hour24).padStart(2,"0")}:${String(minute).padStart(2,"0")}`);
    setOpen(false);
  };
  return <div ref={rootRef} className="sg-time-picker">
    <button type="button" className="sg-time-picker-trigger" aria-label="Assessment start time" aria-expanded={open} aria-haspopup="dialog" onClick={()=>{setParts(toParts(value));setOpen(current=>!current);}}>
      <span className="sg-time-picker-icon" aria-hidden="true">◷</span><span>{display()}</span><span aria-hidden="true">▾</span>
    </button>
    {open&&<div className="sg-time-picker-panel sg-pop-anim" role="dialog" aria-label="Choose assessment start time">
      <div className="sg-time-picker-fields">
        <input type="number" min="1" max="12" value={parts.hour} aria-label="Hour" onChange={event=>setParts({...parts,hour:event.target.value})}/>
        <b aria-hidden="true">:</b>
        <input type="number" min="0" max="59" value={parts.minute} aria-label="Minute" onChange={event=>setParts({...parts,minute:event.target.value})}/>
      </div>
      <div className="sg-time-picker-period" role="group" aria-label="Time period">
        {["AM","PM"].map(period=><button type="button" key={period} aria-pressed={parts.period===period} onClick={()=>setParts({...parts,period})}>{period}</button>)}
      </div>
      <div className="sg-time-picker-actions">
        <button type="button" onClick={()=>{onChange("");setOpen(false);}}>Clear</button>
        <button type="button" onClick={apply}>Apply</button>
      </div>
    </div>}
  </div>;
}

function TaskDropdown({value,onChange,options,placeholder,placeholderIcon="◇",emptyLabel=placeholder,emptyIcon=placeholderIcon,label,className=""}){
  const [open,setOpen]=useState(false);
  const rootRef=useRef(null);
  const selected=options.find(option=>option.value===value);
  useEffect(()=>{
    if(!open)return;
    const close=event=>{if(!rootRef.current?.contains(event.target))setOpen(false);};
    const escape=event=>{if(event.key==="Escape")setOpen(false);};
    document.addEventListener("pointerdown",close);
    document.addEventListener("keydown",escape);
    return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",escape);};
  },[open]);
  return <div ref={rootRef} className={`sg-task-dropdown ${className}`.trim()}>
    <button type="button" className="sg-task-dropdown-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={()=>setOpen(current=>!current)}>
      <span className="sg-task-dropdown-leading" aria-hidden="true">{selected?.icon||placeholderIcon}</span>
      <span>{selected?.label||placeholder}</span>
      <span className="sg-task-dropdown-chevron" aria-hidden="true">▾</span>
    </button>
    {open&&<div className="sg-task-dropdown-menu sg-pop-anim" role="listbox" aria-label={label}>
      {[{value:"",label:emptyLabel,icon:emptyIcon},...options].map(option=><button type="button" key={option.value||"empty"}
        className="sg-task-dropdown-option" role="option" aria-selected={value===option.value}
        onClick={()=>{onChange(option.value);setOpen(false);}}>
        <span className="sg-task-dropdown-option-icon" aria-hidden="true">{option.icon}</span>
        <span>{option.label}</span>
        <span className="sg-task-dropdown-check" aria-hidden="true">{value===option.value?"✓":""}</span>
      </button>)}
    </div>}
  </div>;
}

function ChecklistCard({tasks,loading,error,subjects,selectedTaskId,onSelect,onCreate,onUpdate,onDelete}){
  const [expanded,setExpanded]=useState(true);
  const [adding,setAdding]=useState(false);
  const [draft,setDraft]=useState({title:"",subject:"",dueDate:"",recurrence:"",schedule:""});
  const [editing,setEditing]=useState(null);
  const [deleting,setDeleting]=useState(null);
  const [editDraft,setEditDraft]=useState({title:"",subject:"",dueDate:"",recurrence:"",schedule:""});
  const editBase=useRef(null);
  const [busy,setBusy]=useState("");
  const [completingIds,setCompletingIds]=useState([]);
  const [localError,setLocalError]=useState("");
  const [subjectFilter,setSubjectFilter]=useState("");
  const [filterOpen,setFilterOpen]=useState(false);
  const [taskView,setTaskView]=useState("upcoming");
  const activeTasks=tasks.filter(task=>!task.completed);
  const todayTaskKey=taskDateKey(new Date());
  const tasksForView=taskView==="completed"?tasks.filter(task=>task.completed):taskView==="today"?activeTasks.filter(task=>task.dueDate&&task.dueDate<=todayTaskKey):activeTasks;
  const visible=subjectFilter?tasksForView.filter(task=>task.subject===subjectFilter):tasksForView;
  const filteredSubject=subjects.find(subject=>subject.id===subjectFilter);
  useEffect(()=>{
    if(subjectFilter&&!filteredSubject)setSubjectFilter("");
  },[subjectFilter,filteredSubject]);
  const selected=tasks.find(task=>task.id===selectedTaskId&&!task.completed);
  const run=async(key,action)=>{
    if(busy)return null;
    setBusy(key);setLocalError("");
    try{
      const result=await action();
      if(!result?.ok)setLocalError(result?.error||"That change couldn't be saved.");
      return result;
    }catch(e){
      setLocalError(e.message||"That change couldn't be saved.");
      return null;
    }finally{setBusy("");}
  };
  const add=async event=>{
    event.preventDefault();
    const submitted={...draft};
    setDraft({title:"",subject:"",dueDate:"",recurrence:"",schedule:""});
    setAdding(false);
    setExpanded(true);
    setTaskView("upcoming");
    const result=await run("add",()=>onCreate(submitted));
    if(!result?.ok){setDraft(submitted);setAdding(true);}
  };
  const cancelAdd=()=>{
    setDraft({title:"",subject:"",dueDate:"",recurrence:"",schedule:""});
    setAdding(false);
  };
  const beginEdit=task=>{
    setEditing(task.id);
    setDeleting(null);
    const original={title:task.title,subject:task.subject||"",dueDate:task.dueDate||"",recurrence:task.recurrence||"",schedule:"",occurrenceDate:task.occurrenceDate||""};
    editBase.current=original;
    setEditDraft(original);
  };
  const saveEdit=async task=>{
    const patch=taskEditPatch(editBase.current,editDraft);
    const result=await run(task.id,()=>onUpdate(task.id,patch));
    if(result?.ok){setEditing(null);setDeleting(null);}
  };
  const completeTask=async task=>{
    if(completingIds.length||busy)return;
    setCompletingIds(ids=>[...ids,task.id]);
    try{await run(task.id,async()=>{
      await new Promise(resolve=>setTimeout(resolve,520));
      return onUpdate(task.id,{completed:true,expectedOccurrence:task.occurrenceDate});
    });}
    finally{setCompletingIds(ids=>ids.filter(id=>id!==task.id));}
  };
  const confirmDelete=async task=>{
    const result=await run(task.id,()=>onDelete(task.id));
    if(result?.ok){setDeleting(null);setEditing(null);}
  };
  const viewTabs=<div style={taskStyles.viewTabs} role="group" aria-label="Task date view">
    {[["today","Today"],["upcoming","Upcoming"],["completed","Completed"]].map(([id,label])=>
      <button key={id} type="button" aria-pressed={taskView===id} style={{...taskStyles.viewTab,...(taskView===id?taskStyles.viewTabActive:{})}}
        onClick={()=>{setTaskView(id);setEditing(null);setDeleting(null);}}>{label}</button>)}
  </div>;
  return <section className="sg-task-card" style={{...taskStyles.card,...(filterOpen?taskStyles.cardFilterOpen:{})}} aria-labelledby="study-task-heading"
    onClickCapture={event=>{if(filterOpen&&!event.target.closest("[data-task-filter]"))setFilterOpen(false);}}>
    <button type="button" style={taskStyles.header} onClick={()=>setExpanded(value=>!value)}
      aria-expanded={expanded} aria-controls="study-task-list">
      <span style={taskStyles.headerTitle}>
        <span aria-hidden="true">✓</span>
        <span id="study-task-heading">To do list</span>
      </span>
      <span style={taskStyles.summary}>{loading?"Loading…":`${visible.length} task${visible.length===1?"":"s"}`}</span>
      <span aria-hidden="true" className="sg-centered-chevron" style={{...taskStyles.chevron,transform:expanded?"rotate(180deg)":"none"}}>▾</span>
    </button>
    {!expanded&&selected&&<div style={taskStyles.selectedSummary} title={selected.title}>Next · {selected.title}</div>}
    {expanded&&<div id="study-task-list" style={taskStyles.body}>
      {(error||localError)&&<div role="status" style={taskStyles.error}>{localError||error}</div>}
      <div style={taskStyles.toolbar}>
        <button type="button" style={taskStyles.addButton} onClick={()=>adding?cancelAdd():setAdding(true)} aria-expanded={adding}>＋ Add task</button>
        <div style={taskStyles.filterWrap} data-task-filter>
          <button type="button" style={taskStyles.filterButton} onClick={()=>setFilterOpen(open=>!open)}
            aria-expanded={filterOpen} aria-haspopup="listbox">
            {filteredSubject?.label||"Filter"} <span aria-hidden="true" className="sg-centered-chevron">▾</span>
          </button>
          {filterOpen&&<div role="listbox" aria-label="Filter tasks by subject" style={taskStyles.filterMenu} className="sg-pop-anim">
            <button type="button" role="option" aria-selected={!subjectFilter} style={{...taskStyles.filterOption,...(!subjectFilter?taskStyles.filterOptionActive:{})}}
              onClick={()=>{setSubjectFilter("");setFilterOpen(false);}}>All subjects</button>
            {subjects.map(subject=><button type="button" role="option" aria-selected={subjectFilter===subject.id} key={subject.id}
              style={{...taskStyles.filterOption,...(subjectFilter===subject.id?taskStyles.filterOptionActive:{})}}
              onClick={()=>{setSubjectFilter(subject.id);setFilterOpen(false);}}>{subject.emoji||"📘"} {subject.label}</button>)}
          </div>}
        </div>
      </div>
      {!adding&&viewTabs}
      {adding&&<form onSubmit={add} style={taskStyles.form}>
        <div className="sg-task-edit">
          <input value={draft.title} maxLength={180} autoFocus placeholder="What do you need to study?"
            aria-label="Task title" onChange={event=>setDraft({...draft,title:event.target.value})}/>
          <TaskDropdown value={draft.subject} label="Task subject" placeholder="No subject" placeholderIcon="◇"
            options={subjects.map(item=>({value:item.id,label:item.label,icon:item.emoji||"📘"}))}
            onChange={subject=>setDraft({...draft,subject})}/>
          <TaskDatePicker value={draft.dueDate} onChange={dueDate=>setDraft({...draft,dueDate})}/>
          <input className="sg-task-schedule" value={draft.schedule} placeholder="Schedule: tod, tmr, Mon…" aria-label="Schedule shortcut"
            onChange={event=>{const schedule=event.target.value;const date=taskDateFromShortcut(schedule);setDraft({...draft,schedule,...(date?{dueDate:date}:{})});}}/>
          <TaskDropdown className="sg-task-recurrence" value={draft.recurrence} label="Task recurrence" placeholder="Not recurring" placeholderIcon="⊘" emptyLabel="Not recurring" emptyIcon="⊘"
            options={TASK_RECURRENCE_OPTIONS.map((option,index)=>({...option,icon:["☀","▦","◷"][index]}))}
            onChange={recurrence=>setDraft({...draft,recurrence})}/>
        </div>
        <div className="sg-task-actions">
          <button type="button" style={taskStyles.secondary} onClick={cancelAdd}>Cancel</button>
          <button type="submit" style={taskStyles.primary} disabled={!!busy||!cleanTaskTitle(draft.title)}>
            {busy==="add"?"Saving…":"Add"}
          </button>
        </div>
      </form>}
      {adding&&viewTabs}
      {!loading&&!visible.length&&!adding&&<div style={taskStyles.empty}>
        {taskView==="completed"?"No completed tasks.":taskView==="today"
          ? `No${subjectFilter?` ${filteredSubject?.label||"subject"}`:""} tasks due today or overdue.`
          : subjectFilter?`No active ${filteredSubject?.label||"subject"} tasks.`:tasks.length?"No active tasks. View Completed to see finished tasks.":"Add one small task for your next study block."}
      </div>}
      <div>
        {visible.map(task=>{
          const subject=subjects.find(item=>item.id===task.subject);
          const isSelected=task.id===selectedTaskId&&!task.completed;
          const completing=completingIds.includes(task.id);
          const overdue=!task.completed&&!!task.dueDate&&task.dueDate<todayTaskKey;
          const isEditing=editing===task.id;
          return <div key={task.id} className="sg-task-row" data-completing={completing}>
            <button type="button" className="sg-task-check" data-checked={completing||task.completed} data-overdue={overdue} aria-label={task.completed?`Mark ${task.title} incomplete`:`Mark ${task.title} complete${overdue?" — overdue":""}`}
              disabled={completingIds.length>0||!!busy} onClick={()=>task.completed?run(task.id,()=>onUpdate(task.id,{completed:false,expectedOccurrence:task.occurrenceDate})):completeTask(task)}>
              {task.completed?"✓":""}
            </button>
            <div style={{minWidth:0,...(isEditing?{gridColumn:"2 / -1"}:{})}}>
              {isEditing?<div>
                <div className="sg-task-edit">
                  <input value={editDraft.title} maxLength={180} aria-label="Edit task title"
                    onChange={event=>setEditDraft({...editDraft,title:event.target.value})}/>
                  <TaskDropdown value={editDraft.subject} label="Edit task subject" placeholder="No subject" placeholderIcon="◇"
                    options={subjects.map(item=>({value:item.id,label:item.label,icon:item.emoji||"📘"}))}
                    onChange={subject=>setEditDraft({...editDraft,subject})}/>
                  <TaskDatePicker value={editDraft.dueDate} label="Edit task due date" onChange={dueDate=>setEditDraft({...editDraft,dueDate})}/>
                  <input className="sg-task-schedule" value={editDraft.schedule} placeholder="Schedule: tod, tmr, Mon…" aria-label="Edit schedule shortcut"
                    onChange={event=>{const schedule=event.target.value;const date=taskDateFromShortcut(schedule);setEditDraft({...editDraft,schedule,...(date?{dueDate:date}:{})});}}/>
                  <TaskDropdown className="sg-task-recurrence" value={editDraft.recurrence} label="Edit task recurrence" placeholder="Not recurring" placeholderIcon="⊘" emptyLabel="Not recurring" emptyIcon="⊘"
                    options={TASK_RECURRENCE_OPTIONS.map((option,index)=>({...option,icon:["☀","▦","◷"][index]}))}
                    onChange={recurrence=>setEditDraft({...editDraft,recurrence})}/>
                </div>
                <div className="sg-task-actions">
                  <button type="button" style={taskStyles.secondary} disabled={!!busy} onClick={()=>setDeleting(task.id)}>Delete task</button>
                  <button type="button" style={taskStyles.secondary} onClick={()=>{setEditing(null);setDeleting(null);}}>Cancel</button>
                  <button type="button" style={taskStyles.primary} disabled={!cleanTaskTitle(editDraft.title)||!!busy}
                    onClick={()=>saveEdit(task)}>{busy===task.id?"Saving…":"Save"}</button>
                </div>
                {deleting===task.id&&<div role="group" aria-label="Confirm task deletion" style={taskStyles.error}>
                  <p>Delete “{task.title}”?</p>
                  <div className="sg-task-actions">
                    <button type="button" style={taskStyles.secondary} disabled={!!busy} onClick={()=>setDeleting(null)}>Cancel deletion</button>
                    <button type="button" style={taskStyles.primary} disabled={!!busy} onClick={()=>confirmDelete(task)}>Confirm deletion</button>
                  </div>
                </div>}
              </div>:<>
                <div className="sg-task-title" data-complete={completing||task.completed}>{task.title}</div>
                {(subject||task.dueDate||task.recurrence)&&<div style={taskStyles.meta}>
                  {subject&&<span style={{...taskStyles.subjectLabel,color:subject.color,background:`${subject.color}14`}}>{subject.label}</span>}
                  {task.dueDate&&<span style={taskStyles.dueLabel}>▣ Due {formatAssessmentDate(task.dueDate,true)}</span>}
                  {task.recurrence&&<span style={taskStyles.recurringLabel}>↻ {taskRecurrenceLabel(task.recurrence)}</span>}
                </div>}
              </>}
            </div>
            {!isEditing&&<><button type="button" className="sg-task-icon" aria-pressed={isSelected}
              aria-label={isSelected?`Remove ${task.title} from the next focus session`:`Use ${task.title} in the next focus session`}
              title={isSelected?"Selected for focus":"Use in next focus"}
              disabled={task.completed||!!busy} onClick={()=>onSelect(isSelected?"":task.id)}>◎</button>
            <button type="button" className="sg-task-icon" aria-label={`Edit ${task.title}`}
              disabled={!!busy} onClick={()=>beginEdit(task)}>✎</button></>}
          </div>;
        })}
      </div>
    </div>}
  </section>;
}

const taskStyles={
  card:{background:"var(--sg-theme-neutral,rgba(255,255,255,.9))",border:"1px solid #E2E9DF",borderRadius:15,marginBottom:11,boxShadow:"0 2px 8px rgba(38,69,45,.04)",overflow:"hidden"},
  cardFilterOpen:{position:"relative",zIndex:30,overflow:"visible"},
  header:{width:"100%",minHeight:48,display:"grid",gridTemplateColumns:"minmax(0,1fr) auto 18px",alignItems:"center",gap:8,border:0,background:"transparent",padding:"9px 12px",cursor:"pointer",textAlign:"left"},
  headerTitle:{display:"flex",alignItems:"center",gap:8,color:"#24332A",fontSize:15,fontWeight:800,minWidth:0},
  summary:{fontSize:11,color:"#7D8780",fontWeight:650,whiteSpace:"nowrap"},
  chevron:{color:"#859087",fontSize:15,transition:"transform .18s ease"},
  selectedSummary:{fontSize:10.5,color:"#708078",padding:"0 12px 10px",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},
  body:{padding:"0 12px 11px"},
  toolbar:{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,padding:"3px 0 7px"},
  help:{float:"right",width:22,height:22,border:"1px solid #C8D7C7",borderRadius:"50%",background:"#F5F9F4",color:"#537256",fontSize:12,fontWeight:800,cursor:"pointer",marginTop:-35},
  helpPanel:{clear:"both",margin:"0 0 9px",padding:"8px 10px",borderRadius:10,background:"var(--sg-theme-neutral,#F2F8F1)",color:"#536254",fontSize:11.5,lineHeight:1.5},
  addButton:{minHeight:36,border:"1px solid #CFE0CF",borderRadius:11,background:"var(--sg-theme-neutral,#F2F8F2)",color:"var(--sg-theme-accent-strong,#2D6A4F)",padding:"7px 11px",fontSize:11.5,fontWeight:750,cursor:"pointer"},
  filterWrap:{position:"relative",minWidth:0},
  filterButton:{minHeight:36,maxWidth:170,display:"flex",alignItems:"center",justifyContent:"space-between",gap:7,border:"1px solid var(--sg-theme-border,#CFE0CF)",borderRadius:11,background:"var(--sg-theme-neutral,#F2F8F2)",color:"var(--sg-theme-accent-strong,#2D6A4F)",padding:"7px 10px",fontSize:11,fontWeight:750,cursor:"pointer",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},
  filterMenu:{position:"absolute",zIndex:12,top:"calc(100% + 5px)",right:0,width:170,maxHeight:210,overflowY:"auto",padding:5,border:"1px solid var(--sg-theme-border,#DDE5DA)",borderRadius:12,background:"var(--sg-theme-panel-solid,#fff)",boxShadow:"0 8px 22px var(--sg-theme-shadow,rgba(25,45,31,.14))"},
  filterOption:{display:"block",width:"100%",border:0,borderRadius:8,background:"transparent",color:"var(--sg-theme-text,#34453B)",padding:"8px 9px",fontSize:11.5,fontWeight:650,textAlign:"left",cursor:"pointer"},
  filterOptionActive:{background:"var(--sg-theme-accent-wash,#E8F5EE)",color:"var(--sg-theme-accent-strong,#2D6A4F)"},
  viewTabs:{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:0,overflow:"hidden",border:"1px solid var(--sg-theme-border,#DDE5DA)",borderRadius:10,margin:"0 0 8px",background:"transparent"},
  viewTab:{minHeight:32,border:0,borderRadius:9,background:"transparent",color:"var(--sg-theme-muted,#788177)",fontSize:11,fontWeight:700,cursor:"pointer"},
  viewTabActive:{background:"var(--sg-theme-accent-wash,#E8F5EE)",color:"var(--sg-theme-accent-strong,#2D6A4F)"},
  form:{padding:"2px 0 9px",borderBottom:"1px solid #EDF1EB"},
  primary:{background:"var(--sg-theme-accent,#2D6A4F)",color:"#fff"},
  secondary:{background:"#EEF2ED",color:"#69756C"},
  meta:{display:"flex",flexWrap:"wrap",gap:"5px 7px",marginTop:5,fontSize:10.5,color:"#657168"},
  subjectLabel:{display:"inline-flex",alignItems:"center",padding:"3px 7px",borderRadius:999,fontWeight:750},
  dueLabel:{display:"inline-flex",alignItems:"center",padding:"3px 1px",fontWeight:650},
  recurringLabel:{display:"inline-flex",alignItems:"center",padding:"3px 6px",borderRadius:999,background:"#F1ECFA",color:"#765A9E",fontWeight:750},
  dot:{display:"inline-block",width:6,height:6,borderRadius:"50%",marginRight:4},
  empty:{padding:"13px 4px 8px",textAlign:"center",fontSize:11.5,color:"#9AA29A",lineHeight:1.4},
  error:{fontSize:11,color:"#A34C42",background:"#FFF2EF",border:"1px solid #F3D4CE",borderRadius:9,padding:"7px 9px",marginBottom:7},
};

// ── Accepted-friend and group presence strip ──────────────────────────────────
function StudyingNow({presence,currentUser,compact=false}) {
  const [scrollRef]=useHScroll(presence.map(person=>`${person.username}:${person.ts}`).join('|'));
  return <StudyPresenceStrip presence={presence} currentUser={currentUser} compact={compact} scrollRef={scrollRef}/>;
}

// ── Weekly Targets Modal (hours per subject) ──────────────────────────────────
function WeeklyTargetsModal({ subjects, targets, onSave, onClose }) {
  const [vals, setVals] = useState(()=>{
    const o = {}; subjects.forEach(s=>{ o[s.id] = targets[s.id]>0 ? String(targets[s.id]) : ""; }); return o;
  });
  const set = (id,v) => { if(/^\d{0,2}(\.\d?)?$/.test(v)) setVals(p=>({...p,[id]:v})); };
  const save = () => {
    const out = {};
    subjects.forEach(s=>{ const n=parseFloat(vals[s.id]); if(n>0) out[s.id]=n; });
    onSave(out); onClose();
  };
  const totalH = subjects.reduce((a,s)=>a+(parseFloat(vals[s.id])||0),0);
  return (
    <div style={wt.overlay} className="sg-overlay-anim" onClick={onClose}>
      <SlideOut style={wt.modal} className="sg-pop-anim" aria-labelledby="weekly-targets-title" onDismiss={onClose}>
        <div style={wt.titleRow} className="lumora-sheet-header">
          <h3 id="weekly-targets-title" style={wt.title}>Weekly Targets</h3>
          <DialogCloseButton onClick={onClose} aria-label="Close weekly targets"/>
        </div>
        <p style={wt.sub}>Set focus hours per subject each week.</p>
        {subjects.map(s=>(
          <div key={s.id} style={wt.row}>
            <span style={{...wt.dot,background:s.color}}/>
            <span style={wt.emoji}>{s.emoji}</span>
            <span style={wt.name}>{s.label}</span>
            <input style={wt.input} inputMode="decimal" placeholder="0" value={vals[s.id]}
              onChange={e=>set(s.id,e.target.value)}/>
            <span style={wt.unit}>h/wk</span>
          </div>
        ))}
        <div style={wt.totalRow}>Total: <b>{totalH ? totalH.toFixed(totalH%1?1:0) : 0}h</b> / week</div>
        <div style={{display:"flex",gap:8,marginTop:18}}>
          <button style={wt.cancelBtn} onClick={onClose}>Cancel</button>
          <button style={wt.saveBtn} onClick={save}>Save targets</button>
        </div>
      </SlideOut>
    </div>
  );
}
const wt = {
  overlay:{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:300,padding:20},
  modal:{background:"var(--sg-theme-neutral,#fff)",borderRadius:20,padding:"24px 20px",width:"100%",maxWidth:360,boxShadow:"0 8px 32px rgba(0,0,0,0.18)",maxHeight:"82vh",overflowY:"auto"},
  titleRow:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:4,background:"var(--sg-theme-neutral,#fff)"},
  title:{fontSize:18,fontWeight:700,color:"#1a1a2e",margin:0},
  sub:{fontSize:14,color:"#aaa",margin:"0 0 16px",lineHeight:1.45},
  row:{display:"flex",alignItems:"center",gap:8,marginBottom:10},
  dot:{width:9,height:9,borderRadius:"50%",flexShrink:0},
  emoji:{fontSize:16},
  name:{flex:1,fontSize:14,fontWeight:500,color:"#333"},
  input:{width:54,padding:"7px 8px",border:"1.5px solid #E0E8DC",borderRadius:10,fontSize:14,outline:"none",textAlign:"center"},
  unit:{fontSize:11,color:"#aaa",width:34},
  totalRow:{fontSize:13,color:"#666",marginTop:8,textAlign:"right"},
  cancelBtn:{flex:1,padding:"11px 0",background:"#f5f5f5",border:"none",borderRadius:12,fontSize:14,fontWeight:600,color:"#666",cursor:"pointer"},
  saveBtn:{flex:2,padding:"11px 0",background:"var(--sg-theme-accent,#2D6A4F)",border:"none",borderRadius:12,fontSize:14,fontWeight:700,color:"#fff",cursor:"pointer"},
};

// ── Expandable upcoming assessments ──────────────────────────────────────────
function AssessmentRow({ item, dayCount, onEdit }) {
  const urgency=assessmentUrgency(item.days);
  return (
    <div style={eb.row}>
      <span style={{...eb.subjectMarker,background:item.subjectMeta.color}} aria-hidden="true"/>
      <div style={eb.rowMain}>
        <div className="sg-assessment-name" style={eb.rowName}>{item.name}</div>
        <div style={eb.rowSubject}>
          <span>{item.subjectMeta.emoji} {item.subjectMeta.label}</span>
          {item.type&&<><span aria-hidden="true">·</span><span>{item.type}</span></>}
          {dayCount>1&&<span style={eb.sameDayTag} title={`${dayCount} assessments on this day`}>{dayCount} same day</span>}
        </div>
        {(item.location||item.notes)&&(
          <div style={eb.rowExtra} title={[item.location,item.notes].filter(Boolean).join(" · ")}>
            {[item.location&&`⌖ ${item.location}`,item.notes].filter(Boolean).join(" · ")}
          </div>
        )}
      </div>
      <div style={eb.rowWhen}>
        <span style={eb.rowDate}>{formatAssessmentDate(item.date)}{item.time?` · ${item.time}`:""}</span>
        <span style={{...eb.rowDays,color:item.days>=0?urgency:"#929C95"}}>{assessmentDaysLabel(item.days)}</span>
      </div>
      <button type="button" style={eb.rowEdit} onClick={()=>onEdit(item.sourceIndex)}
        aria-label={`Edit ${item.name}`} title="Edit assessment">✎</button>
    </div>
  );
}

function ExamBanner({ exams, subjects, loading=false, error="", onEdit, onAdd, onChange }) {
  const [open,setOpen]=useState(false);
  const [selectedDate,setSelectedDate]=useState("");
  const [viewAll,setViewAll]=useState(false);
  const [archiveOpen,setArchiveOpen]=useState(false);
  const rootRef=useRef(null);
  const panelId=useId();
  const now=new Date();
  const todayNumber=assessmentDayNumber(assessmentDateKey(now));

  const records=useMemo(()=>exams.map((exam,sourceIndex)=>{
    const dayNumber=assessmentDayNumber(exam.date);
    return {...exam,sourceIndex,dayNumber,days:dayNumber-todayNumber,
      key:exam.id||`legacy-${sourceIndex}-${exam.name||""}-${exam.date||""}`,
      subjectMeta:resolveAssessmentSubject(exam,subjects)};
  }),[exams,subjects,todayNumber]);
  const valid=records.filter(item=>Number.isFinite(item.dayNumber));
  const upcoming=valid.filter(item=>item.days>=0&&!item.completed).sort(assessmentSort);
  const completed=valid.filter(item=>item.days<0||item.completed).sort((a,b)=>assessmentSort(b,a));
  const invalid=records.filter(item=>!Number.isFinite(item.dayNumber));
  const nearest=upcoming[0]||null;
  const dateCounts=useMemo(()=>{
    const counts={};
    valid.forEach(item=>{const key=assessmentDateKey(item.date);counts[key]=(counts[key]||0)+1;});
    return counts;
  },[valid]);

  const weekDays=useMemo(()=>Array.from({length:7},(_,i)=>{
    const date=new Date(now.getFullYear(),now.getMonth(),now.getDate()+i,12);
    const key=assessmentDateKey(date);
    return {date,key,items:upcoming.filter(item=>assessmentDateKey(item.date)===key)};
  // The calendar strip intentionally rolls over only when the local day changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }),[todayNumber,exams,subjects]);

  useEffect(()=>{
    if(!open)return;
    const onOutside=e=>{if(rootRef.current&&!rootRef.current.contains(e.target))setOpen(false);};
    const onKey=e=>{if(e.key==="Escape")setOpen(false);};
    document.addEventListener("pointerdown",onOutside);
    document.addEventListener("keydown",onKey);
    return()=>{document.removeEventListener("pointerdown",onOutside);document.removeEventListener("keydown",onKey);};
  },[open]);

  const selectedItems=selectedDate ? upcoming.filter(item=>assessmentDateKey(item.date)===selectedDate) : upcoming;
  const visibleItems=selectedDate||viewAll ? selectedItems : selectedItems.slice(0,5);
  const nextSeven=visibleItems.filter(item=>item.days<=7);
  const later=visibleItems.filter(item=>item.days>7);
  const dueReminder=upcoming.find(item=>item.reminder&&!item.reminderDismissed&&item.days<=3);
  const duplicateDay=Object.entries(dateCounts).find(([,count])=>count>1);
  let clusterMessage="";
  if(duplicateDay){
    clusterMessage=`${duplicateDay[1]} assessments fall on ${formatAssessmentDate(duplicateDay[0],true)}.`;
  }else{
    for(let i=1;i<Math.min(upcoming.length,6);i++){
      const gap=upcoming[i].dayNumber-upcoming[i-1].dayNumber;
      if(gap<=2){clusterMessage="Busy stretch · two assessments are close together.";break;}
    }
  }
  const urgency=nearest?assessmentUrgency(nearest.days):"#7AA56B";

  const dismissReminder=async()=>{
    if(!dueReminder)return;
    await onChange(exams.map((exam,i)=>i===dueReminder.sourceIndex?{...exam,reminderDismissed:true}:exam));
  };
  const renderSection=(label,items)=>{
    if(!items.length)return null;
    return (
      <section style={eb.section} aria-label={label}>
        <div style={eb.sectionTitle}>{label}</div>
        <div style={eb.list}>
          {items.map(item=><AssessmentRow key={item.key} item={item}
            dayCount={dateCounts[assessmentDateKey(item.date)]||1} onEdit={onEdit}/>)}
        </div>
      </section>
    );
  };

  if(loading)return (
    <div style={eb.loadingCard} aria-label="Loading upcoming assessments" aria-busy="true">
      <span className="sg-skeleton" style={eb.loadingIcon}/>
      <span style={{flex:1}}>
        <span className="sg-skeleton" style={eb.loadingLine}/>
        <span className="sg-skeleton" style={{...eb.loadingLine,width:"48%",marginTop:6}}/>
      </span>
    </div>
  );

  return (
    <div ref={rootRef} className="sg-assessment-card" style={{...eb.card,borderColor:nearest?`${urgency}55`:"#DDE6DA"}}>
      <div style={eb.summaryWrap}>
        <button type="button" className="sg-assessment-summary" style={{...eb.summary,padding:"10px 12px",background:nearest?`${urgency}0C`:"#F9FBF8","--sg-assessment-fill":nearest?`${urgency}0C`:"#F9FBF8"}}
          onClick={()=>setOpen(v=>!v)} aria-expanded={open} aria-controls={panelId}>
          <span className="sg-assessment-grid-icon" style={eb.calendarIcon} aria-hidden="true">▦</span>
          <span style={eb.summaryText}>
            <span className="sg-assessment-name" style={eb.summaryName}>{nearest?nearest.name:"Upcoming assessments"}</span>
            <span style={eb.summaryMeta}>
              {nearest
                ? `${nearest.subjectMeta.label} · ${formatAssessmentDate(nearest.date,true)}${nearest.time?` · ${nearest.time}`:""}`
                : "Nothing scheduled"}
            </span>
          </span>
          {nearest&&<span style={{...eb.summaryDays,color:urgency}}>{assessmentDaysLabel(nearest.days)}</span>}
          {upcoming.length>1&&<span style={eb.more}>+{upcoming.length-1} more</span>}
          <span className={`sg-centered-chevron sg-assessment-chevron${open?" sg-assessment-chevron--open":""}`}
            style={eb.chevron} aria-hidden="true">▾</span>
        </button>
      </div>

      <div id={panelId} className={`sg-assessment-panel${open?" sg-assessment-panel--open":""}`}
        aria-hidden={!open}>
        <div className="sg-assessment-panel-inner">
          <div style={eb.panel}>
            <div style={eb.weekHeader}>
              <span style={eb.weekTitle}>Next seven days</span>
              {selectedDate&&<button type="button" style={eb.clearDay} onClick={()=>setSelectedDate("")}>Clear filter</button>}
            </div>
            <div className="sg-assessment-week" style={eb.week} aria-label="Seven-day assessment overview">
              {weekDays.map((day,index)=>{
                const active=selectedDate===day.key;
                return (
                  <button type="button" key={day.key} style={{...eb.day,...(active?eb.dayActive:{})}}
                    onClick={()=>setSelectedDate(active?"":day.key)} aria-pressed={active}
                    aria-label={`${formatAssessmentDate(day.key)}${day.items.length?`, ${day.items.length} assessment${day.items.length===1?"":"s"}`:", no assessments"}`}>
                    <span style={eb.dayName}>{index===0?"TODAY":day.date.toLocaleDateString("en-AU",{weekday:"narrow"})}</span>
                    <span style={eb.dayNumber}>{day.date.getDate()}</span>
                    <span style={eb.dayDots}>
                      {day.items.slice(0,3).map(item=><span key={item.key} style={{...eb.dayDot,background:item.subjectMeta.color}}/>)}
                    </span>
                  </button>
                );
              })}
            </div>

            {dueReminder&&(
              <div style={eb.reminder} role="status">
                <span aria-hidden="true">◷</span>
                <span style={eb.reminderText}><b>{dueReminder.name}</b> is {assessmentDaysLabel(dueReminder.days).toLowerCase()}.</span>
                <button type="button" style={eb.dismissReminder} onClick={dismissReminder} aria-label="Dismiss this reminder">×</button>
              </div>
            )}
            {clusterMessage&&<div style={eb.cluster} role="note"><span aria-hidden="true">◇</span>{clusterMessage}</div>}
            {error&&<div style={eb.error} role="alert">{error}</div>}
            {invalid.length>0&&(
              <div style={eb.error} role="alert">
                {invalid.length} assessment{invalid.length===1?" needs":"s need"} a valid date.
                <button type="button" style={eb.inlineEdit} onClick={()=>onEdit(invalid[0].sourceIndex)}>Edit</button>
              </div>
            )}

            {!selectedItems.length?(
              <div style={eb.emptyState}>
                <span style={eb.emptyIcon}>🌿</span>
                <b>{selectedDate?"No assessments on this day":"Your calendar is clear"}</b>
                <span>{selectedDate?"Choose another day or clear the filter.":"Add an assessment when you’re ready."}</span>
              </div>
            ):(
              <>
                {renderSection("Next 7 days",nextSeven)}
                {renderSection("Later",later)}
              </>
            )}

            {completed.length>0&&(
              <section style={eb.archive}>
                <button type="button" style={eb.archiveButton} onClick={()=>setArchiveOpen(v=>!v)}
                  aria-expanded={archiveOpen}>
                  <span>Completed <small>({completed.length})</small></span>
                  <span className="sg-centered-chevron" style={{...eb.archiveChevron,transform:archiveOpen?"rotate(180deg)":"none"}}>▾</span>
                </button>
                {archiveOpen&&<div style={eb.archiveList} className="sg-view-anim">
                  {completed.map(item=><AssessmentRow key={item.key} item={item}
                    dayCount={dateCounts[assessmentDateKey(item.date)]||1} onEdit={onEdit}/>)}
                </div>}
              </section>
            )}

            <div style={eb.footer}>
              <button type="button" style={eb.footerBtn} onClick={()=>setViewAll(v=>!v)}
                disabled={upcoming.length<=5&&!viewAll}>
                {viewAll?"Show next 5":"View all"}
              </button>
              <button type="button" style={eb.addBtn} onClick={onAdd}>＋ Add assessment</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const eb = {
  card:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid",borderRadius:15,marginBottom:10,overflow:"hidden",boxShadow:"0 1px 3px rgba(30,55,37,.045)",minWidth:0},
  summaryWrap:{position:"relative",minWidth:0},
  summary:{display:"grid",gridTemplateColumns:"30px minmax(0,1fr) auto auto 18px",alignItems:"center",gap:8,width:"100%",minWidth:0,padding:"10px 43px 10px 12px",border:"none",background:"var(--sg-theme-neutral,#fff)",cursor:"pointer",textAlign:"left",color:"#26362C"},
  calendarIcon:{width:28,height:28,display:"grid",placeItems:"center",borderRadius:9,background:"transparent",fontSize:22,fontWeight:800,lineHeight:1},
  summaryText:{display:"flex",flexDirection:"column",gap:2,minWidth:0},
  summaryName:{fontSize:12.8,fontWeight:750,color:"#1C3023",lineHeight:1.25},
  summaryMeta:{fontSize:9.8,fontWeight:600,color:"#8B968E",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},
  summaryDays:{fontSize:10.8,fontWeight:800,whiteSpace:"nowrap"},
  more:{fontSize:9.5,fontWeight:700,color:"#89948C",background:"rgba(255,255,255,.7)",borderRadius:10,padding:"3px 6px",whiteSpace:"nowrap"},
  chevron:{gridColumn:5,justifySelf:"center",fontSize:17,color:"#8C978F",lineHeight:1,display:"inline-block"},
  panel:{borderTop:"1px solid var(--sg-theme-border,#EDF1EA)",padding:"12px 11px 10px",background:"color-mix(in srgb,var(--sg-theme-panel,#F4F8F3) 76%,var(--sg-theme-panel-solid,#FCFDFC))",minWidth:0},
  weekHeader:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:7},
  weekTitle:{fontSize:9.5,fontWeight:800,color:"#7D8981",textTransform:"uppercase",letterSpacing:".65px"},
  clearDay:{border:"none",background:"none",padding:2,fontSize:9.5,fontWeight:700,color:"#4F8669",cursor:"pointer"},
  week:{background:"color-mix(in srgb,var(--sg-theme-accent-wash,#F3F7F1) 58%,var(--sg-theme-panel-solid,#F3F7F1))",border:"1px solid var(--sg-theme-border,#E5ECE2)",borderRadius:11,padding:6,overflow:"hidden"},
  day:{position:"relative",minWidth:0,height:62,display:"grid",gridTemplateRows:"9px 16px 5px",alignContent:"center",justifyItems:"center",rowGap:7,border:"1px solid transparent",borderRadius:8,background:"transparent",color:"#748078",cursor:"pointer",padding:"5px 1px"},
  dayActive:{background:"var(--sg-theme-panel-solid,var(--sg-theme-neutral,#fff))",borderColor:"var(--sg-theme-accent,#BFDAC8)",color:"var(--sg-theme-accent-strong,#2D6A4F)",boxShadow:"0 1px 3px var(--sg-theme-shadow,rgba(35,65,43,.08))"},
  dayName:{height:9,fontSize:8,fontWeight:800,letterSpacing:".3px",lineHeight:"9px",maxWidth:"100%",overflow:"hidden"},
  dayNumber:{height:16,fontSize:13,fontWeight:750,lineHeight:"16px"},
  dayDots:{height:5,display:"flex",alignItems:"center",justifyContent:"center",gap:2},
  dayDot:{width:4,height:4,borderRadius:"50%"},
  reminder:{display:"grid",gridTemplateColumns:"18px minmax(0,1fr) 24px",alignItems:"center",gap:6,background:"#EEF7F0",border:"1px solid #D4E8D9",borderRadius:10,padding:"7px 7px 7px 9px",marginTop:9,fontSize:10.5,color:"#4C6654"},
  reminderText:{minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},
  dismissReminder:{width:23,height:23,border:"none",borderRadius:8,background:"rgba(255,255,255,.72)",color:"#738179",fontSize:15,cursor:"pointer",lineHeight:1},
  cluster:{display:"flex",alignItems:"center",gap:6,background:"#FFF8E8",border:"1px solid #F1E0B5",borderRadius:10,padding:"7px 9px",marginTop:8,fontSize:9.8,fontWeight:650,color:"#8B7338"},
  error:{display:"flex",alignItems:"center",gap:7,background:"#FFF5F2",border:"1px solid #EFD7D1",borderRadius:10,padding:"7px 9px",marginTop:8,fontSize:10,color:"#985A50"},
  inlineEdit:{marginLeft:"auto",border:"none",background:"none",color:"#8D5148",fontWeight:800,fontSize:10,cursor:"pointer"},
  section:{marginTop:11},
  sectionTitle:{fontSize:9,fontWeight:800,color:"#95A098",textTransform:"uppercase",letterSpacing:".65px",margin:"0 2px 5px"},
  list:{display:"flex",flexDirection:"column",gap:5},
  row:{display:"grid",gridTemplateColumns:"4px minmax(0,1fr) auto 28px",alignItems:"center",gap:8,background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E8EDE6",borderRadius:11,padding:"8px 7px 8px 6px",minWidth:0},
  subjectMarker:{width:4,height:31,borderRadius:4},
  rowMain:{minWidth:0},
  rowName:{fontSize:11.5,fontWeight:750,color:"#293C30",lineHeight:1.22},
  rowSubject:{display:"flex",alignItems:"center",gap:4,flexWrap:"wrap",fontSize:8.8,fontWeight:650,color:"#8C978F",marginTop:2},
  sameDayTag:{fontSize:7.8,fontWeight:800,color:"#967837",background:"#FFF4D6",borderRadius:7,padding:"2px 4px"},
  rowExtra:{fontSize:8.5,color:"#A0A8A2",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",marginTop:2,maxWidth:"100%"},
  rowWhen:{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:2,maxWidth:108,minWidth:0},
  rowDate:{fontSize:8.6,fontWeight:650,color:"#7D8880",textAlign:"right",lineHeight:1.25},
  rowDays:{fontSize:9.8,fontWeight:800,whiteSpace:"nowrap"},
  rowEdit:{width:28,height:28,display:"grid",placeItems:"center",border:"none",borderRadius:9,background:"#F1F5EF",color:"#728078",fontSize:11,cursor:"pointer"},
  emptyState:{display:"flex",flexDirection:"column",alignItems:"center",gap:3,textAlign:"center",padding:"18px 10px 13px",fontSize:11.5,color:"#53635A"},
  emptyIcon:{fontSize:18,marginBottom:2},
  archive:{borderTop:"1px solid #E8EDE6",marginTop:11,paddingTop:7},
  archiveButton:{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",border:"none",background:"transparent",padding:"5px 3px",fontSize:10.5,fontWeight:750,color:"#7C8880",cursor:"pointer"},
  archiveChevron:{fontSize:14,transition:"transform .2s ease"},
  archiveList:{display:"flex",flexDirection:"column",gap:5,paddingTop:5},
  footer:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,borderTop:"1px solid #E8EDE6",marginTop:10,paddingTop:9},
  footerBtn:{border:"none",background:"transparent",padding:"6px 5px",fontSize:10.5,fontWeight:750,color:"#6F7D74",cursor:"pointer"},
  addBtn:{border:"1px solid #D4E2D1",background:"var(--sg-theme-neutral,#F2F8F1)",borderRadius:10,padding:"7px 10px",fontSize:10.5,fontWeight:750,color:"var(--sg-theme-accent-strong,#3F7658)",cursor:"pointer"},
  loadingCard:{display:"flex",alignItems:"center",gap:10,background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E1E8DF",borderRadius:15,padding:"11px 12px",marginBottom:10},
  loadingIcon:{display:"block",width:30,height:30,borderRadius:9,flexShrink:0},
  loadingLine:{display:"block",height:8,width:"72%",borderRadius:6},
};

// ── Login Screen ──────────────────────────────────────────────────────────────
const RECOVERY_QUESTIONS = [
  "What was the name of your first pet?",
  "What primary school did you go to?",
  "What's your favourite subject?",
  "What city were you born in?",
  "What's your mother's maiden name?",
];

function OnboardingWelcome({ onNext, onSignIn }) {
  return (
    <main style={S.onboardingWelcome}>
      <section style={S.onboardingWelcomeInner} aria-labelledby="onboarding-welcome-title">
        <div style={S.onboardingWelcomeCopy}>
          <span style={S.onboardingEyebrow}>WELCOME TO</span>
          <h1 id="onboarding-welcome-title" style={S.onboardingTitle}>Lumora</h1>
          <p style={S.onboardingBody}>
            Please answer a few quick questions to personalise your experience.
          </p>
        </div>

        <div className="lumora-onboarding-illustration" style={S.onboardingMascotWrap} aria-hidden="true">
          <ImageAsset src={ONBOARDING_WELCOME_IMAGE} alt="" fetchPriority="high" style={S.onboardingMascot}/>
        </div>

        <button id="onboarding-next" type="button" style={S.onboardingNextButton} onClick={onNext}>
          <span>Next</span>
          <span aria-hidden="true" className="lumora-onboarding-arrow" style={S.onboardingNextArrow}>→</span>
        </button>
        {onSignIn&&<button type="button" style={{...S.linkBtn,marginTop:10}} onClick={onSignIn}>I already have an account</button>}
      </section>
    </main>
  );
}

function OnboardingBackButton({ onBack }) {
  return (
    <button type="button" onClick={onBack} style={S.onboardingBackButton} aria-label="Go back">
      <span aria-hidden="true" className="lumora-onboarding-arrow is-back" style={S.onboardingBackArrow}>←</span>
      <span>Back</span>
    </button>
  );
}

function OnboardingEducation({ onNext, onBack, initialValue="" }) {
  const initialIsOption=EDUCATION_OPTIONS.includes(initialValue);
  const [selection,setSelection]=useState(initialValue?(initialIsOption?initialValue:"Other"):"");
  const [other,setOther]=useState(initialValue&&!initialIsOption?initialValue:"");
  const canContinue=Boolean(selection);

  const continueOnboarding=()=>{
    if(!canContinue)return;
    onNext(selection==="Other"?(other.trim()||"Other"):selection);
  };

  return (
    <main style={S.onboardingWelcome}>
      <section style={S.onboardingQuestionInner} aria-labelledby="onboarding-education-title">
        <div style={S.onboardingQuestionCopy}>
          <span style={S.onboardingEyebrow}>LET'S GET TO KNOW YOU</span>
          <h1 id="onboarding-education-title" style={S.onboardingQuestionTitle}>
            Which of the following options best describes you?
          </h1>
        </div>

        <div className="lumora-onboarding-illustration" style={S.onboardingQuestionMascotWrap} aria-hidden="true">
          <ImageAsset src={ONBOARDING_EDUCATION_IMAGE} alt="" fetchPriority="high" style={S.onboardingQuestionMascot}/>
        </div>

        <div role="radiogroup" aria-label="Education stage" style={S.onboardingOptions}>
          {EDUCATION_OPTIONS.map(option=>{
            const selected=selection===option;
            return (
              <button key={option} type="button" role="radio" aria-checked={selected}
                style={{...S.onboardingOption,...(selected?S.onboardingOptionSelected:{})}}
                onClick={()=>{
                  setSelection(option);
                  if(option!=="Other")onNext(option);
                }}>
                <span>{option}</span>
                <span aria-hidden="true" style={{...S.onboardingRadio,...(selected?S.onboardingRadioSelected:{})}}>
                  {selected?"✓":""}
                </span>
              </button>
            );
          })}
        </div>

        {selection==="Other"&&(
          <input style={S.onboardingOtherInput} value={other} maxLength={80} autoFocus
            aria-label="Describe yourself (optional)" placeholder="Specify (optional)"
            onChange={event=>setOther(event.target.value)}
            onKeyDown={event=>event.key==="Enter"&&continueOnboarding()}/>
        )}

        <div style={S.onboardingActions}>
          <OnboardingBackButton onBack={onBack}/>
          <button type="button" disabled={!canContinue} onClick={continueOnboarding}
            style={{...S.onboardingNextButton,flex:1,...(!canContinue?S.onboardingNextButtonDisabled:{})}}>
            <span>Next</span>
            <span aria-hidden="true" className="lumora-onboarding-arrow" style={S.onboardingNextArrow}>→</span>
          </button>
        </div>
      </section>
    </main>
  );
}

function OnboardingReferral({ onNext, onBack, initialValue="" }) {
  const [selection,setSelection]=useState(initialValue);

  return (
    <main style={S.onboardingWelcome}>
      <section style={S.onboardingQuestionInner} aria-labelledby="onboarding-referral-title">
        <div style={S.onboardingQuestionCopy}>
          <span style={S.onboardingEyebrow}>HOW YOU FOUND US</span>
          <h1 id="onboarding-referral-title" style={S.onboardingQuestionTitle}>
            How did you hear about us?
          </h1>
        </div>

        <div className="lumora-onboarding-illustration" style={S.onboardingQuestionMascotWrap} aria-hidden="true">
          <ImageAsset src={ONBOARDING_REFERRAL_IMAGE} alt="" fetchPriority="high" style={S.onboardingQuestionMascot}/>
        </div>

        <div role="radiogroup" aria-label="How you heard about Lumora" style={S.onboardingOptions}>
          {REFERRAL_OPTIONS.map(option=>{
            const selected=selection===option;
            return (
              <button key={option} type="button" role="radio" aria-checked={selected}
                style={{...S.onboardingOption,...(selected?S.onboardingOptionSelected:{})}}
                onClick={()=>{setSelection(option);onNext(option);}}>
                <span>{option}</span>
                <span aria-hidden="true" style={{...S.onboardingRadio,...(selected?S.onboardingRadioSelected:{})}}>
                  {selected?"✓":""}
                </span>
              </button>
            );
          })}
        </div>

        <div style={S.onboardingActions}>
          <OnboardingBackButton onBack={onBack}/>
          <button type="button" disabled={!selection} onClick={()=>selection&&onNext(selection)}
            style={{...S.onboardingNextButton,flex:1,...(!selection?S.onboardingNextButtonDisabled:{})}}>
            <span>Next</span>
            <span aria-hidden="true" className="lumora-onboarding-arrow" style={S.onboardingNextArrow}>→</span>
          </button>
        </div>
      </section>
    </main>
  );
}

function OnboardingStudyHours({ onNext, onBack, initialValue="" }) {
  const [selection,setSelection]=useState(initialValue);

  return (
    <main style={S.onboardingWelcome}>
      <section style={S.onboardingQuestionInner} aria-labelledby="onboarding-hours-title">
        <div style={S.onboardingQuestionCopy}>
          <span style={S.onboardingEyebrow}>YOUR STUDY GOAL</span>
          <h1 id="onboarding-hours-title" style={S.onboardingQuestionTitle}>
            How many hours do you aim to study?
          </h1>
        </div>

        <div className="lumora-onboarding-illustration" style={S.onboardingQuestionMascotWrap} aria-hidden="true">
          <ImageAsset src={ONBOARDING_PROGRESS_IMAGE} alt="" fetchPriority="high" style={S.onboardingQuestionMascot}/>
        </div>

        <div role="radiogroup" aria-label="Study hours goal" style={S.onboardingOptions}>
          {STUDY_HOUR_OPTIONS.map(option=>{
            const selected=selection===option;
            return (
              <button key={option} type="button" role="radio" aria-checked={selected}
                style={{...S.onboardingOption,...(selected?S.onboardingOptionSelected:{})}}
                onClick={()=>{setSelection(option);onNext(option);}}>
                <span>{option}</span>
                <span aria-hidden="true" style={{...S.onboardingRadio,...(selected?S.onboardingRadioSelected:{})}}>
                  {selected?"✓":""}
                </span>
              </button>
            );
          })}
        </div>

        <div style={S.onboardingActions}>
          <OnboardingBackButton onBack={onBack}/>
          <button type="button" disabled={!selection} onClick={()=>selection&&onNext(selection)}
            style={{...S.onboardingNextButton,flex:1,...(!selection?S.onboardingNextButtonDisabled:{})}}>
            <span>Next</span>
            <span aria-hidden="true" className="lumora-onboarding-arrow" style={S.onboardingNextArrow}>→</span>
          </button>
        </div>
      </section>
    </main>
  );
}

function OnboardingStudyGoals({ onNext, onBack, initialValue=[] }) {
  const [selection,setSelection]=useState(Array.isArray(initialValue)?initialValue:[]);

  const toggleGoal=goal=>setSelection(current=>
    current.includes(goal)?current.filter(item=>item!==goal):[...current,goal]
  );

  return (
    <main style={S.onboardingWelcome}>
      <section style={{...S.onboardingQuestionInner,paddingTop:"max(clamp(24px,4dvh,38px),calc(env(safe-area-inset-top) + 14px))"}} aria-labelledby="onboarding-goals-title">
        <div style={S.onboardingQuestionCopy}>
          <span style={S.onboardingEyebrow}>YOUR GOALS</span>
          <h1 id="onboarding-goals-title" style={S.onboardingQuestionTitle}>What are your study goals?</h1>
          <p style={{...S.onboardingBody,marginTop:8}}>Select all that apply.</p>
        </div>

        <div className="lumora-onboarding-illustration" style={{...S.onboardingQuestionMascotWrap,height:170,margin:"8px 0 10px"}} aria-hidden="true">
          <ImageAsset src={ONBOARDING_GOALS_IMAGE} alt="" fetchPriority="high" style={{...S.onboardingQuestionMascot,width:"min(100%,220px)"}}/>
        </div>

        <div role="group" aria-label="Study goals" style={{...S.onboardingOptions,gap:7}}>
          {STUDY_GOAL_OPTIONS.map(goal=>{
            const selected=selection.includes(goal);
            return (
              <button key={goal} type="button" role="checkbox" aria-checked={selected}
                style={{...S.onboardingOption,minHeight:44,padding:"8px 12px 8px 14px",fontSize:14,...(selected?S.onboardingOptionSelected:{})}}
                onClick={()=>toggleGoal(goal)}>
                <span>{goal}</span>
                <span aria-hidden="true" style={{...S.onboardingRadio,borderRadius:7,...(selected?S.onboardingRadioSelected:{})}}>
                  {selected?"✓":""}
                </span>
              </button>
            );
          })}
        </div>

        <div style={S.onboardingActions}>
          <OnboardingBackButton onBack={onBack}/>
          <button type="button" disabled={!selection.length} onClick={()=>selection.length&&onNext(selection)}
            style={{...S.onboardingNextButton,flex:1,...(!selection.length?S.onboardingNextButtonDisabled:{})}}>
            <span>Next</span>
            <span aria-hidden="true" className="lumora-onboarding-arrow" style={S.onboardingNextArrow}>→</span>
          </button>
        </div>
      </section>
    </main>
  );
}

function OnboardingFinish({ answers, character, onEdit, onNext, onBack, isReplay=false }) {
  return (
    <main className="setup-finish" style={S.onboardingWelcome}>
      <section className="setup-finish-content" aria-labelledby="onboarding-finish-title">
        <div style={S.onboardingWelcomeCopy}>
          <h1 id="onboarding-finish-title" style={S.onboardingQuestionTitle}>Your study setup</h1>
          <p style={{...S.onboardingBody,marginTop:6}}>{isReplay
            ? "Review your setup before continuing."
            : "Create an account to save your progress."}</p>
        </div>

        <div className="setup-character">
          <CharacterFullBody value={character} style={{height:"100%",width:"100%"}}/>
        </div>
        <button className="setup-edit-character" type="button" onClick={()=>onEdit(6)}>Edit character</button>

        <section className="setup-review setup-preferences" aria-label="Selected options">
          <details><summary>Study preferences</summary>
            {[[2,"Education",answers.educationStage],[3,"How you found Lumora",answers.referralSource],
              [4,"Study hours",answers.studyHours],[5,"Goals",answers.studyGoals.join(", ")]].map(([step,label,value])=>
                <div className="setup-answer" key={step}><div><strong>{label}</strong><br/>{value||"Skipped"}</div>
                  <button type="button" aria-label={`Edit ${label}`} onClick={()=>onEdit(step)}>Edit</button></div>)}
          </details>
        </section>

        <div className="setup-finish-actions">
          <OnboardingBackButton onBack={onBack}/>
          <button type="button" className="setup-continue" onClick={onNext}>
            <span>{isReplay?"Review sign-in":"Continue to sign up"}</span>
            <span aria-hidden="true" className="lumora-onboarding-arrow" style={S.onboardingNextArrow}>→</span>
          </button>
        </div>
      </section>
    </main>
  );
}

function LoadingBrand({message}) {
  return <div className="lumora-loading-screen" role="status" aria-label={message}>
    <div className="lumora-loading-brand">
      <img src="/apple-touch-icon.png" alt="" width="32" height="32" fetchPriority="high"/>
      <strong>Lumora</strong>
    </div>
  </div>;
}

function LoginScreen({ onLogin, initialSocialUser=null, initialError="", flow="create", initialSignup=true, onBack, onDone, onSwitchAccount }) {
  const isLinkFlow=flow==="link";
  const [name,setName]=useState(()=>isLinkFlow?auth.currentUser?.email||"":"");
  const [pass,setPass]=useState("");
  const [err,setErr]=useState(initialError);
  const [loading,setLoading]=useState(false);
  const [busyProvider,setBusyProvider]=useState("");
  const [linkMessage,setLinkMessage]=useState("");
  const [linkedProviders,setLinkedProviders]=useState(()=>auth.currentUser?.providerData?.map(provider=>provider.providerId)||[]);
  // Optional recovery setup (used only when creating a new account)
  const [showRecovery,setShowRecovery]=useState(false);
  const [recQ,setRecQ]=useState(RECOVERY_QUESTIONS[0]);
  const [recA,setRecA]=useState("");
  // Forgot-password flow
  const [mode,setMode]=useState("login");
  const appleEntry=useRef(null);
  const appleHeading=useRef(null);
  useEffect(()=>{
    if(mode==="apple")appleHeading.current?.focus({preventScroll:true});
  },[mode]);
  const [fpStep,setFpStep]=useState(1);   // 1=enter username, 2=answer+newpass
  const [fpQuestion,setFpQuestion]=useState("");
  const [fpAnswer,setFpAnswer]=useState("");
  const [fpNewPass,setFpNewPass]=useState("");
  const [socialUser,setSocialUser]=useState(initialSocialUser);
  const [socialUsername,setSocialUsername]=useState("");
  const [emailSignup,setEmailSignup]=useState(initialSignup);
  const providerLinked=providerId=>isLinkFlow&&isAuthProviderLinked(linkedProviders.map(id=>({providerId:id})),providerId);

  // Firebase's redirect result and its auth-state notification can resolve in
  // either order. If the notification finishes second, this screen is already
  // mounted with no initial social user. Sync the late result so a successful
  // Google sign-in always reaches username completion instead of looking like
  // it returned to the login screen.
  useEffect(()=>{
    if(!initialSocialUser)return;
    setSocialUser(initialSocialUser);
    setSocialUsername("");
  },[initialSocialUser]);

  useEffect(()=>{
    if(initialError)setErr(initialError);
  },[initialError]);

  const go=async()=>{
    if(isLinkFlow){
      if(providerLinked("password"))return;
      setLoading(true);setErr("");setLinkMessage("");
      const result=await fbLinkEmailProvider(name,pass);
      setLoading(false);
      if(!result.ok){setErr(result.error);return;}
      setLinkedProviders(current=>[...new Set([...current,...(auth.currentUser?.providerData?.map(provider=>provider.providerId)||[]),"password"])]);
      setPass("");
      setLinkMessage(result.alreadyLinked?"Email sign-in is already linked.":result.mappingWarning
        ? "Email sign-in linked, but the account lookup could not be refreshed. Try again after reconnecting."
        : "Email sign-in linked. You can now use it to sign in.");
      return;
    }
    const t=name.trim();
    const emailLogin=isEmailLogin(t);
    if(!t){setErr(emailSignup?"Enter an email address":"Enter a username or email");return;}
    if(!emailLogin&&t.length>20){setErr("Username can be at most 20 characters");return;}
    if(emailLogin&&t.length>254){setErr("Email address is too long");return;}
    if(!pass){setErr("Enter a password");return;}
    if(pass.length<6){setErr("Password must be at least 6 characters");return;}
    if(showRecovery && recA.trim() && recA.trim().length<2){setErr("Recovery answer is too short");return;}
    setLoading(true); setErr("");
    const recovery = (showRecovery && recA.trim()) ? { question:recQ, answer:recA } : null;
    if(emailSignup&&!emailLogin){setLoading(false);setErr("Enter an email address to create an email account.");return;}
    const result = emailSignup
      ? await fbCreateEmailAccount(t,pass)
      : await fbSavePassword(t, pass);
    setLoading(false);
    if(!result.ok){setErr(result.error);return;}

  };

  // Step 1 of forgot: look up the user's recovery question
  const fpLookup=async()=>{
    if(isLinkFlow)return;
    const t=name.trim();
    if(!t){setErr("Enter your username or email address");return;}
    setLoading(true); setErr("");
    if(isEmailLogin(t)){
      const result=await fbSendEmailPasswordReset(t);
      setLoading(false);
      if(!result.ok){setErr(result.error);return;}
      setFpStep(3);return;
    }
    const res=await fbGetRecoveryQuestion(t);
    setLoading(false);
    if(!res.ok){setErr(res.error);return;}
    setFpQuestion(res.question); setFpStep(2);
  };

  // Step 2 of forgot: verify answer + set new password
  const fpReset=async()=>{
    if(isLinkFlow)return;
    if(!fpAnswer.trim()){setErr("Enter your answer");return;}
    if(!fpNewPass||fpNewPass.length<6){setErr("New password must be at least 6 characters");return;}
    setLoading(true); setErr("");
    const res=await fbResetPassword(name.trim(), fpAnswer, fpNewPass);
    setLoading(false);
    if(!res.ok){setErr(res.error);return;}
    // Success — log straight in with the new password
    onLogin(name.trim(), fpNewPass);
  };

  const backToLogin=()=>{ setMode("login");setFpStep(1);setErr("");setFpAnswer("");setFpNewPass("");setFpQuestion(""); };

  const socialSignIn=async kind=>{
    if(isLinkFlow){
      const providerId=kind==="google"?"google.com":"apple.com";
      if(providerLinked(providerId))return;
      setLoading(true);setBusyProvider(kind);setErr("");setLinkMessage("");
      const result=await fbLinkSocialProvider(kind);
      setLoading(false);setBusyProvider("");
      if(!result.ok){setErr(result.error);return;}
      setLinkedProviders(current=>[...new Set([...current,...(auth.currentUser?.providerData?.map(provider=>provider.providerId)||[]),providerId])]);
      const providerName=kind==="google"?"Google":"Apple";
      setLinkMessage(result.alreadyLinked?`${providerName} sign-in is already linked.`:`${providerName} sign-in linked. You can now use it to sign in.`);
      return;
    }
    setLoading(true);setBusyProvider(kind);setErr("");
    const result=await fbSignInWithSocialProvider(kind);
    setLoading(false);setBusyProvider("");
    if(!result.ok){setErr(result.error);return;}
    if(result.redirecting)return;
  };

  const finishSocialSignIn=async()=>{
    if(isLinkFlow)return;
    if(!socialUser)return;
    setLoading(true);setErr("");
    const result=await fbClaimSocialUsername(socialUser,socialUsername);
    setLoading(false);
    if(!result.ok){setErr(result.error);return;}
    onLogin(result.username,"");
  };

  const cancelSocialSignIn=async()=>{
    await firebaseSignOut(auth).catch(()=>{});
    setSocialUser(null);setSocialUsername("");setErr("");
  };

  if(socialUser){
    return (
      <div style={S.loginWrap}>
        <div style={S.loginCard}>
          <div style={{fontSize:48,marginBottom:6}}>✨</div>
          <h1 style={S.loginTitle}>Choose your username</h1>
          <p style={S.loginSub}>Use a nickname that does not reveal your real name, school, or contact details.</p>
          <input style={{...S.input,...(err?S.inputErr:{})}} placeholder="Username" autoCapitalize="none"
            value={socialUsername} onChange={e=>{setSocialUsername(e.target.value);setErr("");}}
            onKeyDown={e=>e.key==="Enter"&&finishSocialSignIn()} maxLength={20} autoFocus/>
          {err&&<p style={S.errText}>{err}</p>}
          <button style={{...S.primaryBtn,opacity:loading?0.6:1}} onClick={finishSocialSignIn} disabled={loading}>
            {loading?"Saving...":"Continue to Lumora"}
          </button>
          <button style={S.linkBtn} onClick={cancelSocialSignIn} disabled={loading}>← Use a different sign-in method</button>
          <DeleteAccountLink style={{...S.linkBtn,display:"block",textAlign:"center"}}/>
        </div>
      </div>
    );
  }

  if(mode==="forgot"){
    return (
      <div style={S.loginWrap}>
        <div style={S.loginCard}>
          <div style={{fontSize:48,marginBottom:6}}>🔑</div>
          <h1 style={S.loginTitle}>Reset password</h1>
          {fpStep===1 ? (
            <>
              <p style={S.loginSub}>Enter your account email to receive a reset link. Username-only accounts need their recovery question.</p>
              <input style={{...S.input,...(err?S.inputErr:{})}} placeholder="Email address or username"
                value={name} onChange={e=>{setName(e.target.value);setErr("");}}
                onKeyDown={e=>e.key==="Enter"&&fpLookup()} maxLength={254} autoCapitalize="none" autoFocus/>
              {err&&<p style={S.errText}>{err}</p>}
              <button style={{...S.primaryBtn,opacity:loading?0.6:1}} onClick={fpLookup} disabled={loading}>
                {loading?"Sending...":isEmailLogin(name.trim())?"Send reset email":"Continue"}
              </button>
            </>
          ) : fpStep===3 ? (
            <p role="status" style={S.loginSub}>If an account uses that email, Firebase has sent a password-reset link. Check your inbox and spam folder.</p>
          ) : (
            <>
              <p style={S.loginSub}>{fpQuestion}</p>
              <input style={{...S.input,...(err&&!fpAnswer?S.inputErr:{})}} placeholder="Your answer"
                value={fpAnswer} onChange={e=>{setFpAnswer(e.target.value);setErr("");}} maxLength={60} autoFocus/>
              <input style={{...S.input,...(err&&fpAnswer?S.inputErr:{})}} placeholder="New password" type="password"
                value={fpNewPass} onChange={e=>{setFpNewPass(e.target.value);setErr("");}}
                onKeyDown={e=>e.key==="Enter"&&fpReset()} maxLength={50}/>
              {err&&<p style={S.errText}>{err}</p>}
              <button style={{...S.primaryBtn,opacity:loading?0.6:1}} onClick={fpReset} disabled={loading}>
                {loading?"Resetting...":"Reset & log in"}
              </button>
            </>
          )}
          <button style={S.linkBtn} onClick={backToLogin}>← Back to login</button>
        </div>
      </div>
    );
  }

  if(mode==="apple"){
    const goBack=()=>{
      setMode("login");setErr("");
      requestAnimationFrame(()=>appleEntry.current?.focus({preventScroll:true}));
    };
    return <main className="lumora-auth-stage lumora-apple-stage">
      <section className="lumora-auth-panel lumora-apple-panel" aria-labelledby="lumora-apple-title">
        <div className="lumora-auth-brand"><ImageAsset src={LUMORA_LOGO_IMAGE} alt="" fetchPriority="high"/><span>Lumora</span></div>
        <h1 id="lumora-apple-title" className="lumora-auth-title" ref={appleHeading} tabIndex={-1}>Continue with Apple</h1>
        <p className="lumora-apple-copy">Use your Apple Account to sign in. Apple may offer to share your email or keep it private with Hide My Email.</p>
        <p className="lumora-apple-copy"><strong>Already have a Lumora account?</strong> Use your usual sign-in method first, then link Apple in Account settings to keep your progress together.</p>
        {err&&<p className="lumora-auth-message is-error" role="alert">{err}</p>}
        {APPLE_SIGN_IN_ENABLED
          ? <button type="button" className="lumora-apple-button" onClick={()=>socialSignIn("apple")} disabled={loading}
              aria-label={loading?"Connecting to Apple":"Continue with Apple"} aria-busy={loading}>
              <img src="/auth/continue-with-apple.png" width="240" height="44" alt=""/>
            </button>
          : <p className="lumora-apple-status" role="status">Apple sign-in is unavailable in this build. You can continue with email or Google.</p>}
        <button type="button" className="lumora-auth-footer-link lumora-apple-back" disabled={loading} onClick={goBack}>Back to sign-in</button>
        <nav className="launch-legal" aria-label="Account information">
          <a href={privacyPath()}>Privacy policy</a><span aria-hidden="true">·</span><DeleteAccountLink/>
        </nav>
      </section>
    </main>;
  }

  return (
    <main className="lumora-auth-stage">
      <ImageAsset className="lumora-auth-art" src={ONBOARDING_ACCOUNT_IMAGE} alt="" fetchPriority="high" aria-hidden="true"/>
      <section className="lumora-auth-panel" aria-labelledby="lumora-auth-title">
        {onBack&&<button type="button" className="lumora-auth-back" onClick={onBack} aria-label="Back to the previous onboarding slide">←</button>}
        <div className="lumora-auth-brand"><ImageAsset src={LUMORA_LOGO_IMAGE} alt="" fetchPriority="high"/><span>Lumora</span></div>
        <p className="lumora-auth-eyebrow">{isLinkFlow?"MORE WAYS TO SIGN IN":emailSignup?"ONE LAST STEP":"WELCOME BACK"}</p>
        <h1 id="lumora-auth-title" className="lumora-auth-title">{isLinkFlow?"Link your account":emailSignup?"Create your account":"Sign in to Lumora"}</h1>
        {isLinkFlow
          ? <p className="lumora-auth-link-notice">You’re signed in. Methods marked as linked are ready; choose an unlinked method below.</p>
          : <p className="lumora-auth-subtitle">{emailSignup?"Save your progress and start learning.":"Continue your focus journey."}</p>}

        <div className="lumora-auth-fields">
          <input className="lumora-auth-input" type={isLinkFlow||emailSignup?"email":"text"}
            placeholder={isLinkFlow||emailSignup?"Email address":"Username or email"}
            aria-label={isLinkFlow||emailSignup?"Email address":"Username or email"}
            autoCapitalize="none" autoComplete={isLinkFlow||emailSignup?"email":"username"}
            disabled={providerLinked("password")}
            value={name} onChange={e=>{setName(e.target.value);setErr("");setLinkMessage("");}}
            onKeyDown={e=>e.key==="Enter"&&go()} maxLength={254}/>
          {(!isLinkFlow||!providerLinked("password"))&&<input className="lumora-auth-input" placeholder={isLinkFlow?"Create a password":"Password"}
            aria-label="Password" type="password" autoComplete={isLinkFlow||emailSignup?"new-password":"current-password"}
            disabled={providerLinked("password")}
            value={pass} onChange={e=>{setPass(e.target.value);setErr("");setLinkMessage("");}}
            onKeyDown={e=>e.key==="Enter"&&go()} maxLength={50}/>}
        </div>

        {/* Recovery questions require the optional callable-functions backend. */}
        {AUTH_FUNCTIONS_ENABLED&&!isLinkFlow&&emailSignup&&(showRecovery ? (
          <div style={S.recBox}>
            <p style={S.recHint}>Set a recovery question so you can reset your password later:</p>
            <select style={S.recSelect} value={recQ} onChange={e=>setRecQ(e.target.value)}>
              {RECOVERY_QUESTIONS.map(q=><option key={q} value={q}>{q}</option>)}
            </select>
            <input style={S.input} placeholder="Your answer" value={recA}
              onChange={e=>{setRecA(e.target.value);setErr("");}} maxLength={60}/>
          </div>
        ) : (
          <button type="button" className="lumora-auth-footer-link" onClick={()=>setShowRecovery(true)}>＋ Set a recovery question</button>
        ))}

        {err&&<p className="lumora-auth-message is-error" role="alert">{err}</p>}
        {linkMessage&&<p className="lumora-auth-message" role="status">{linkMessage}</p>}
        <button type="button" className="lumora-auth-action" onClick={go} disabled={loading||providerLinked("password")}>
          {isLinkFlow
            ? providerLinked("password")?"Email sign-in linked":loading?"Linking email…":"Link email account"
            : loading?emailSignup?"Creating…":"Checking…":emailSignup?"Create email account":"Continue with email"}
        </button>
        {!isLinkFlow&&<button type="button" className="lumora-auth-footer-link"
          onClick={()=>{setEmailSignup(current=>!current);setErr("");setShowRecovery(false);}} disabled={loading}>
          {emailSignup?"← I already have an account":"New with email? Create an account"}
        </button>}
        {!isLinkFlow&&!emailSignup&&<button type="button" className="lumora-auth-footer-link"
          onClick={()=>{setMode("forgot");setErr("");}}>Reset password</button>}
        <div className="lumora-auth-divider">{isLinkFlow?"or link with":"or continue with"}</div>
        <button type="button" className="lumora-auth-provider" onClick={()=>socialSignIn("google")}
          disabled={loading||providerLinked("google.com")}>
          <span className="lumora-provider-icon" aria-hidden="true">G</span><span>{isLinkFlow
            ? providerLinked("google.com")?"Google linked":busyProvider==="google"?"Linking Google…":"Link Google account"
            : "Continue with Google"}</span>
        </button>
        {!isLinkFlow&&<button type="button" className="lumora-auth-provider" ref={appleEntry}
          onClick={()=>{setMode("apple");setErr("");}} disabled={loading}><span className="lumora-provider-icon lumora-provider-apple" aria-hidden="true"/><span>Continue with Apple</span></button>}
        {isLinkFlow&&APPLE_SIGN_IN_ENABLED&&<button type="button" className="lumora-auth-provider is-apple"
          onClick={()=>socialSignIn("apple")} disabled={loading||providerLinked("apple.com")}>
          <span className="lumora-provider-icon lumora-provider-apple" aria-hidden="true"/><span>{providerLinked("apple.com")?"Apple linked":busyProvider==="apple"?"Linking Apple…":"Link Apple account"}</span>
        </button>}
        {isLinkFlow&&onDone&&<button type="button" className="lumora-auth-footer-link is-auth-primary-link"
          onClick={onDone} disabled={loading}>Done — continue to Lumora</button>}
        {isLinkFlow&&onSwitchAccount&&<button type="button" className="lumora-auth-footer-link"
          onClick={onSwitchAccount} disabled={loading}>Sign out to create a separate account</button>}
        <nav className="launch-legal" aria-label="Account information">
          <a href={privacyPath()}>Privacy policy</a><span aria-hidden="true">·</span><DeleteAccountLink/>
        </nav>
      </section>
    </main>
  );
}

// ── Bar Chart — stacked by subject, with tooltip breakdown ────────────────────
function BarChart({ bars, maxVal, color }) {
  const max = Math.max(maxVal, 1);
  const [tooltip, setTooltip] = useState(null); // {index, x, y}
  const tipBar = tooltip !== null ? bars[tooltip.index] : null;

  return (
    <div style={bc.wrap} data-barchart="1">
      {tipBar && tipBar.value > 0 && (
        <div style={{
          ...bc.tooltip,
          left: Math.min(Math.max(tooltip.x - 42, 4), "calc(100% - 96px)"),
          top: Math.max(tooltip.y - 48 - (tipBar.segments?.length || 0) * 15, 4),
        }}>
          <span style={bc.tooltipLabel}>{tipBar.tip || tipBar.label}</span>
          <span style={bc.tooltipVal}>{fmtMins(tipBar.value)}</span>
          {tipBar.segments?.map(seg=>(
            <span key={seg.id} style={bc.tooltipSeg}>
              <span style={{...bc.segDot,background:seg.color}}/>
              {seg.emoji} {seg.label} · {fmtMins(seg.value)}
            </span>
          ))}
        </div>
      )}
      <div style={{...bc.bars, gap: bars.length > 15 ? 2 : 4}}>
        {bars.map((b,i)=>(
          <div key={i} style={bc.barCol}
            onMouseEnter={e=>{ const r=e.currentTarget.getBoundingClientRect(); const wr=e.currentTarget.closest("[data-barchart]").getBoundingClientRect(); setTooltip({index:i,x:r.left-wr.left+r.width/2,y:r.top-wr.top}); }}
            onMouseLeave={()=>setTooltip(null)}
            onTouchStart={e=>{ e.preventDefault(); const r=e.currentTarget.getBoundingClientRect(); const wr=e.currentTarget.closest("[data-barchart]").getBoundingClientRect(); setTooltip({index:i,x:r.left-wr.left+r.width/2,y:r.top-wr.top}); }}
            onTouchEnd={()=>setTimeout(()=>setTooltip(null),1500)}>
            <div style={bc.barTrack}>
              <div style={{
                ...bc.barStack,
                height:`${(b.value/max)*100}%`,
                minHeight:b.value>0?3:0,
                transform: tooltip?.index===i ? "scaleX(1.15)" : "scaleX(1)",
                opacity: tooltip!==null && tooltip.index!==i ? 0.5 : 1,
              }}>
                {(b.segments?.length ? b.segments : [{id:"_",color,value:b.value}]).map(seg=>(
                  <div key={seg.id} style={{flexGrow:seg.value,flexBasis:0,background:seg.color,minHeight:b.value>0?2:0}}/>
                ))}
              </div>
            </div>
            <span style={{...bc.barLabel, fontWeight: tooltip?.index===i ? 700 : 400, color: tooltip?.index===i ? "#555" : "#999"}}>{b.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const bc = {
  wrap:{background:"var(--sg-theme-neutral,#fff)",borderRadius:14,padding:"16px 12px 10px",boxShadow:"0 1px 3px rgba(0,0,0,0.05)",marginBottom:14,position:"relative"},
  bars:{display:"flex",alignItems:"flex-end",gap:4,height:120},
  barCol:{flex:1,display:"flex",flexDirection:"column",alignItems:"center",height:"100%",cursor:"pointer",userSelect:"none"},
  barTrack:{flex:1,width:"100%",maxWidth:26,display:"flex",alignItems:"flex-end",justifyContent:"center"},
  barStack:{width:"100%",borderRadius:"4px 4px 0 0",overflow:"hidden",display:"flex",flexDirection:"column-reverse",transition:"height 0.4s ease, transform 0.15s ease, opacity 0.15s ease"},
  barLabel:{fontSize:9,color:"#999",marginTop:5,whiteSpace:"nowrap",transition:"color 0.15s"},
  tooltip:{position:"absolute",background:"#1a1a2e",color:"#fff",borderRadius:8,padding:"6px 10px",fontSize:12,pointerEvents:"none",zIndex:10,display:"flex",flexDirection:"column",alignItems:"flex-start",gap:2,whiteSpace:"nowrap",boxShadow:"0 2px 8px rgba(0,0,0,0.2)"},
  tooltipLabel:{fontSize:10,opacity:0.75},
  tooltipVal:{fontWeight:700,fontSize:13},
  tooltipSeg:{fontSize:10,opacity:0.9,display:"flex",alignItems:"center",gap:4},
  segDot:{display:"inline-block",width:7,height:7,borderRadius:"50%",flexShrink:0},
};

// ── Leaderboard ───────────────────────────────────────────────────────────────
// Build the {year-Wnn} key + a friendly label for a week N weeks ago
function weekKeyForOffset(offset, now=new Date()){
  const week = shiftStudyWeek(now,-offset);
  const ws = week.start;
  const we = new Date(week.endExclusive.getTime()-1);
  const fmt = x => formatStudyDate(x,{day:"numeric",month:"short"});
  return {
    key:week.key,
    label:offset===0?"This week":offset===1?"Last week":`${offset} weeks ago`,
    rangeLabel:`${fmt(ws)} – ${fmt(we)}`,
    weekStart:ws,
  };
}

function LeaderboardRows({entries,currentUser,subjects,onOpenProfile,periodLabel,loading=false,emptyTitle="No study time yet",emptyBody="Complete a session to appear here."}){
  const podiumStyles=[gl.rankGold,gl.rankSilver,gl.rankBronze];
  if(loading&&!entries.length)return <div style={gl.loadingRows}>{[0,1,2,3].map(i=><div key={i} style={gl.loadingRow}>
    <div className="sg-skeleton" style={{width:30,height:30,borderRadius:10}}/>
    <div className="sg-skeleton" style={{width:34,height:34,borderRadius:"50%"}}/>
    <div className="sg-skeleton" style={{height:11,flex:1}}/>
    <div className="sg-skeleton" style={{width:46,height:12}}/>
  </div>)}</div>;
  if(!entries.length)return <div style={gl.boardEmpty}><div style={{fontSize:28}}>📚</div><strong>{emptyTitle}</strong><span>{emptyBody}</span></div>;
  return entries.map((entry,i)=>{
    const isMe=canonUsername(entry.username)===canonUsername(currentUser);
    const topId=Object.entries(entry.subjects||{}).sort((a,b)=>b[1]-a[1])[0]?.[0];
    const topSubj=subjects.find(subject=>subject.id===topId);
    return <button key={entry.username} type="button"
      style={{...gl.boardRow,...(i<3?podiumStyles[i]:{}),...(isMe?gl.boardRowMe:{})}}
      className="sg-tap-card sg-board-profile-button"
      onClick={()=>onOpenProfile(entry.username,{totalSecs:entry.totalSecs,sessions:entry.sessions,periodLabel})}
      aria-label={"View "+entry.username+"'s study profile"}>
      <span style={{...gl.rankBadge,...(i<3?gl.rankBadgePodium:{})}}>{i<3?["🥇","🥈","🥉"][i]:i+1}</span>
      <span aria-hidden="true">🌱</span>
      <span style={gl.boardIdentity}>
        <span style={{...gl.boardUsername,color:isMe?"var(--sg-theme-accent-strong,#2D6A4F)":"#1A2E22"}}>{entry.username}{isMe&&<span style={gl.youTag}>you</span>}</span>
        <span style={{...gl.boardMeta,display:"block"}}>{entry.sessions} session{entry.sessions!==1?"s":""}{topSubj&&<span> · {topSubj.emoji} {topSubj.label}</span>}</span>
      </span>
      <span style={gl.focusTime}><strong style={{fontSize:13,color:"#23372A"}}>{fmtMins(entry.totalSecs)}</strong><span style={{fontSize:8.5,color:"#9AA39C"}}>focused</span></span>
    </button>;
  });
}

function LeaderboardWeekNavigator({weekOffset,onChange}){
  const week=weekKeyForOffset(weekOffset);
  return <div style={S.weekNav} aria-label="Leaderboard week">
    <button style={S.weekNavBtn} onClick={()=>onChange(weekOffset+1)} aria-label="Show an older week" title="Older week">
      <span style={S.weekNavArrow} aria-hidden="true">‹</span><span>Older</span>
    </button>
    <div style={S.weekNavCenter}>
      <span style={S.weekNavLabel}>{week.label}</span>
      <span style={S.weekNavRange}>{week.rangeLabel}</span>
    </div>
    <button style={{...S.weekNavBtn,...(weekOffset<=1?S.weekNavBtnDisabled:{})}} disabled={weekOffset<=1}
      onClick={()=>onChange(Math.max(1,weekOffset-1))} aria-label="Show a newer week" title="Newer week">
      <span>Newer</span><span style={S.weekNavArrow} aria-hidden="true">›</span>
    </button>
  </div>;
}

function WeeklyGroupRewardCard({group,weeklyEntries,rewardDate=new Date(),historical=false}){
  if(!groupCanReachRewards(group))return null;
  const eligibility=groupRewardEligibility(group,weeklyEntries);
  const rewardMode=getWeeklyRewardMode(rewardDate);
  const rewardPlan=getWeeklyRewardPlan(rewardDate);
  const title=rewardMode==="skin"?"Mystery character week":rewardMode==="classroom"?"Collection reward week":"Coin reward week";
  return <div style={{...S.rewardCard,marginBottom:10}}>
    <div style={S.rewardCardTop}><div style={S.rewardCardTitle}>{title}</div><div style={S.rewardCycleBadge}>3-week rotation</div></div>
    <div style={S.rewardPrizeRow}>{rewardPlan.map(prize=><div key={prize.place} style={{...S.rewardPrize,...(prize.type!=="coins"?S.rewardPrizeSkin:{})}}>
      <span style={S.rewardMedal}>{prize.medal}</span><span style={S.rewardPlace}>{prize.place}</span>
      <span style={prize.type!=="coins"?S.rewardSkin:S.rewardCoins}>{prize.type==="skin"?"🎁 Random style":prize.type==="background"?"🌙 Background":prize.type==="decoration"?"🎁 Collection item":`+${prize.coins} 🪙`}</span>
    </div>)}</div>
    {rewardMode==="skin"&&<p>First place earns an unowned character. A complete collection earns 300 coins.</p>}
    <div style={{...gl.rewardEligibility,...(eligibility.eligible?gl.rewardEligible:{})}}>
      {eligibility.eligible?(historical?"✓ Eligibility reached":"✓ Reward eligible"):`${eligibility.participantCount}/${eligibility.minimum} participating members`}
      <span>{eligibility.eligible
        ? historical?" This group's podium qualified for that week's prizes.":" Prizes settle Monday at 4:00 am."
        : historical?" This group did not reach the three-participant minimum.":" Three members must study this week to unlock prizes."}</span>
    </div>
  </div>;
}

function FriendsPanel({ currentUser, network, onRetryNetwork, friendCode, onOpenProfile }) {
  const [code,setCode]=useState("");
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  async function run(action, success=""){
    setBusy(true);setStatus("");
    const result=await action();
    setBusy(false);setStatus(result.ok?success:result.error);
    return result.ok;
  }
  async function addFriend(event){
    event.preventDefault();
    if(await run(()=>fbSendFriendRequest(code),"Friend request sent."))setCode("");
  }
  return <section className="launch-controls" aria-labelledby="launch-friends">
    <h2 id="launch-friends">Friends</h2>
    <p>Share your code with someone you know.</p>
    <div className="launch-user-safety"><code>{friendCode}</code>
      <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(friendCode);setStatus("Friend code copied.");}catch{setStatus("Select and copy your friend code above.");}}}>Copy code</button></div>
    <form className="launch-user-safety" onSubmit={addFriend}>
      <input style={gl.input} value={code} maxLength={20} autoComplete="off" autoCapitalize="characters"
        onChange={event=>setCode(event.target.value)} aria-label="Friend code" placeholder="20-character friend code"/>
      <button type="submit" disabled={busy||code.trim().length!==20}>Send request</button>
    </form>
    {status&&<p role="status">{status}</p>}
    {network.error&&<p role="alert">Your friends could not be loaded. <button type="button" onClick={onRetryNetwork}>Retry</button></p>}
    {network.incoming.map(request=><div key={request.id} style={fr.requestRow}>
      <strong>{request.username}</strong>
      <button type="button" disabled={busy} onClick={()=>run(()=>fbRespondFriendRequest(currentUser,request.id,true))}>Accept</button>
      <button type="button" disabled={busy} onClick={()=>run(()=>fbRespondFriendRequest(currentUser,request.id,false))}>Decline</button>
      <UserSafety username={request.username}/>
    </div>)}
    {network.outgoing.map(request=><div key={request.id} style={fr.outgoingRow}>
      <span>Request sent to {request.username}</span>
      <button type="button" disabled={busy} onClick={()=>run(()=>fbCancelFriendRequest(request.id))}>Cancel</button>
    </div>)}
    {network.friends.map(friend=><div key={friend.id} className="sg-friend-profile-row" style={gl.memberRow}>
      <button type="button" className="sg-friend-profile-button" onClick={()=>onOpenProfile(friend.username)}
        aria-label={"View "+friend.username+"'s study profile"}><span aria-hidden="true">🌱 </span>{friend.username}</button>
      <UserSafety username={friend.username}/>
      <button type="button" disabled={busy} onClick={()=>run(()=>fbRemoveFriend(currentUser,friend))}>Remove friend</button>
    </div>)}
  </section>;
}

const fr={
  sentNotice:{padding:"12px 14px",marginBottom:10,borderRadius:12,background:"#EBF5EE",color:"#285D3D",fontSize:12,lineHeight:1.5},
  peopleNav:{display:"flex",gap:6,padding:4,marginBottom:12,borderRadius:12,background:"var(--sg-theme-control-track,#EEE6F2)"},
  peopleTab:{flex:1,minHeight:38,border:0,borderRadius:9,background:"transparent",color:"var(--sg-theme-muted,#817287)",fontSize:12,fontWeight:650,cursor:"pointer"},
  peopleTabActive:{background:"var(--sg-theme-neutral,#fff)",color:"var(--sg-theme-accent-strong,#63317D)",boxShadow:"0 1px 4px #30223710"},
  friendTabLabel:{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:6},
  suggestions:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid var(--sg-theme-border,#E4EAE1)",borderRadius:12,overflow:"hidden",margin:"-3px 0 9px"},
  suggestionRow:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,minHeight:38,padding:"4px 7px 4px 11px",borderBottom:"1px solid var(--sg-theme-border,#EDF1EB)"},
  suggestionName:{minWidth:0,overflow:"hidden",textOverflow:"ellipsis",fontSize:12,fontWeight:700,color:"var(--sg-theme-text,#405348)"},
  suggestionAdd:{display:"grid",placeItems:"center",flex:"0 0 auto",width:27,height:27,border:0,borderRadius:"50%",background:"var(--sg-theme-accent-wash,#EAF4EC)",color:"var(--sg-theme-accent-strong,#2D6A4F)",fontSize:19,fontWeight:800,lineHeight:1,cursor:"pointer"},
  suggestionStatus:{fontSize:10,color:"var(--sg-theme-muted,#718078)",padding:"2px 3px 8px"},
  reviewCard:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid var(--sg-theme-border,#E0E8DE)",borderRadius:14,padding:"10px 11px",margin:"0 0 10px"},
  reviewHeader:{display:"flex",alignItems:"center",gap:8,minHeight:25,marginBottom:7},
  reviewTitle:{fontSize:13,fontWeight:800,color:"var(--sg-theme-text,#2B3D31)"},
  reviewGroup:{paddingTop:7,borderTop:"1px solid var(--sg-theme-border,#EDF1EB)"},
  reviewLabel:{fontSize:9,fontWeight:800,letterSpacing:.8,textTransform:"uppercase",color:"var(--sg-theme-muted,#829087)",marginBottom:4},
  reviewEmpty:{fontSize:10.5,color:"var(--sg-theme-muted,#89938C)",padding:"5px 1px 7px"},
  outgoingRow:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,fontSize:10.5,color:"var(--sg-theme-text,#56645B)",padding:"5px 1px 7px"},
  cancelRequest:{border:"1px solid var(--sg-theme-border,#E3D7DD)",borderRadius:9,background:"var(--sg-theme-panel-soft,#F8F1F4)",color:"#97556F",padding:"5px 9px",fontSize:10,fontWeight:750,cursor:"pointer"},
  networkError:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,fontSize:10.5,color:"#875148",background:"#FFF7F5",border:"1px solid #F0D8D2",borderRadius:11,padding:"8px 10px",margin:"0 0 10px",lineHeight:1.4},
  retryNetwork:{border:0,borderRadius:9,background:"#F3E4E0",color:"#8F5047",padding:"6px 9px",fontSize:10,fontWeight:750,flex:"0 0 auto",cursor:"pointer"},
  hero:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,background:"var(--sg-theme-soft-gradient,linear-gradient(135deg,#EAF6EE,#F7F4FD))",border:"1px solid var(--sg-theme-border,#D9E8DD)",borderRadius:17,padding:"13px 14px",marginBottom:9},kicker:{fontSize:8.5,fontWeight:850,letterSpacing:1.1,color:"var(--sg-theme-accent-strong,#6E9D7E)"},title:{fontSize:18,fontWeight:850,color:"var(--sg-theme-text,#20372A)",marginTop:1},subtitle:{fontSize:10.5,color:"var(--sg-theme-muted,#7C8A81)",lineHeight:1.4,marginTop:2},count:{width:48,height:48,borderRadius:15,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",background:"var(--sg-theme-neutral,rgba(255,255,255,.82))",color:"var(--sg-theme-accent-strong,#2D6A4F)",fontSize:17,fontWeight:850,boxShadow:"0 4px 12px var(--sg-theme-shadow,rgba(45,106,79,.08))"},
  addRow:{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:7,marginBottom:9},addBtn:{border:0,borderRadius:11,background:"var(--sg-theme-accent,#2D6A4F)",color:"#fff",padding:"0 15px",fontSize:11.5,fontWeight:750,cursor:"pointer"},requestCard:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E0E8DE",borderRadius:13,padding:10,marginBottom:9},requestRow:{display:"grid",gridTemplateColumns:"32px minmax(0,1fr) auto auto",gap:7,alignItems:"center",padding:"4px 0"},rejectRequest:{border:"1px solid #F0DAD8",borderRadius:10,background:"#FFF7F5",color:"#9A5A51",padding:"7px 9px",fontSize:10.5,fontWeight:750,cursor:"pointer"},avatar:{width:32,height:32,borderRadius:10,display:"grid",placeItems:"center",background:"var(--sg-theme-accent-wash,#EAF4EC)",color:"var(--sg-theme-accent-strong,#2D6A4F)",fontWeight:800},requestName:{fontSize:12,color:"#2B3D31",overflow:"hidden",textOverflow:"ellipsis"},
  outgoing:{display:"flex",alignItems:"center",gap:5,overflowX:"auto",fontSize:9.5,color:"#8B958D",padding:"0 1px 9px"},pendingChip:{display:"inline-flex",alignItems:"center",gap:4,background:"#F1F4F0",borderRadius:12,padding:"4px 5px 4px 8px",fontWeight:700,color:"#647067",whiteSpace:"nowrap"},friendList:{display:"grid",gap:8,padding:"0 0 14px"},friendChip:{display:"flex",alignItems:"center",justifyContent:"space-between",background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E0E8DE",borderRadius:15,overflow:"hidden"},friendVisit:{display:"flex",flex:1,textAlign:"left",alignItems:"center",gap:10,border:0,background:"transparent",padding:"12px",fontSize:13,fontWeight:700,color:"var(--sg-theme-accent-strong,#4E6255)",cursor:"pointer"},friendDot:{width:7,height:7,borderRadius:"50%",background:"#34C759"},removeFriend:{border:0,background:"transparent",color:"#A0A8A2",fontSize:15,padding:"5px 8px 6px 4px",cursor:"pointer"},periodNote:{fontSize:9.5,color:"#89938C",padding:"1px 2px 7px",textAlign:"center"},empty:{display:"flex",flexDirection:"column",alignItems:"center",gap:4,textAlign:"center",background:"var(--sg-theme-neutral,#fff)",border:"1px dashed #CAD8C6",borderRadius:14,padding:"24px 16px",color:"#536158"},
  notice:{fontSize:10.5,color:"#718078",background:"#F2F5F1",border:"1px solid #E1E7DF",borderRadius:11,padding:"8px 10px",marginBottom:9,lineHeight:1.4},
};

function GroupLeaderboardPanel({ currentUser, subjects, currentWeekKey, onOpenProfile, premiumActive, premiumKnown, onPremium }) {
  const initialCode=()=>new URLSearchParams(location.search).get("groupInvite")||new URLSearchParams(location.search).get("group")||"";
  const [groups,setGroups]=useState([]);
  const [activeId,setActiveId]=useState("");
  const [rows,setRows]=useState([]);
  const [view,setView]=useState("weekly");
  const [weekOffset,setWeekOffset]=useState(0);
  const [label,setLabel]=useState(GROUP_LABELS[0]);
  const [code,setCode]=useState(initialCode);
  const [error,setError]=useState("");
  const [limitReached,setLimitReached]=useState(false);
  const [boardError,setBoardError]=useState("");
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [boardLoading,setBoardLoading]=useState(false);
  const [status,setStatus]=useState("");
  const active=groups.find(group=>group.id===activeId);
  const week=weekKeyForOffset(view==="past"?weekOffset:0);
  const refresh=useCallback(async preferred=>{
    const result=await fbLoadGroups();
    setLoading(false);
    if(!result.ok){setError(result.error);return;}
    setGroups(result.groups);
    setActiveId(current=>result.groups.some(group=>group.id===(preferred||current))?(preferred||current):result.groups[0]?.id||"");
  },[]);
  useEffect(()=>{void refresh();},[refresh]);
  useEffect(()=>{
    let live=true;
    setRows([]);setBoardError("");
    if(!active?.id){setBoardLoading(false);return;}
    setBoardLoading(true);
    fbLoadGroupBoard(active,view,week.key).then(result=>{
      if(!live)return;
      setBoardLoading(false);
      if(result.ok)setRows(result.rows);else setBoardError(result.error);
    });
    return()=>{live=false;};
  },[active,view,week.key,currentWeekKey]);

  async function change(action,data={}){
    setBusy(true);setError("");setStatus("");setLimitReached(false);
    const result=await launchCall("updateLaunchGroup",{action,groupId:activeId,...data});
    if(result.ok){if(action==="join")setCode("");await refresh(result.group?.id);}
    else {setError(result.error);setLimitReached(result.reason==="group-limit");}
    setBusy(false);
  }
  return <section className="launch-controls" aria-labelledby="launch-groups">
    <h2 id="launch-groups">Private study groups</h2>
    {error&&<p role="alert">{error}</p>}
    {status&&<p role="status">{status}</p>}
    {loading&&<p role="status">Loading groups…</p>}
    {!loading&&<p>{premiumActive ? `${groups.length} groups · Premium` : premiumKnown
      ? `${groups.length} of ${GROUP_MAX_PER_USER} groups used on Free` : `${groups.length} groups`}</p>}
    {!loading&&(limitReached||(!premiumActive&&premiumKnown&&groups.length>=GROUP_MAX_PER_USER))&&
      <div className="launch-user-safety"><button type="button" onClick={onPremium}>See Premium group benefits</button></div>}
    {groups.length>0&&<div className="launch-user-safety" aria-label="Your groups">
      {groups.map(group=><button type="button" aria-pressed={group.id===activeId} key={group.id}
        onClick={()=>setActiveId(group.id)}>{group.name}</button>)}
    </div>}
    {active&&<>
      <h3>{active.name}</h3>
      {active.inviteCode&&<div className="launch-user-safety"><span>Invite code</span> <code>{active.inviteCode}</code>
        <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(active.inviteCode);setStatus("Group code copied.");}catch{setStatus("Select and copy the group code above.");}}}>Copy code</button></div>}
      <details>
        <summary>Members and group settings</summary>
        {active.members.map(member=><div style={gl.memberRow} key={member}>
          <span>🌱 {member}{member===active.owner?" · Owner":""}</span>
          {member!==currentUser&&<UserSafety username={member} groupId={active.id} onBlock={()=>refresh(active.id)}/>}
          {active.owner===currentUser&&member!==currentUser&&<div className="launch-user-safety">
            <button type="button" disabled={busy} onClick={()=>window.confirm(`Remove ${member} from this group?`)&&change("remove",{username:member})}>Remove</button>
            <button type="button" disabled={busy} onClick={()=>window.confirm(`Make ${member} the group owner?`)&&change("transfer",{username:member})}>Make owner</button>
          </div>}
        </div>)}
        <div className="launch-user-safety">
          {active.owner===currentUser?<><button type="button" disabled={busy} onClick={()=>change("refresh")}>Replace invite</button>
            <button type="button" disabled={busy} onClick={()=>window.confirm("Delete this group for all members?")&&change("delete")}>Delete group</button></>
            : <button type="button" disabled={busy} onClick={()=>change("leave")}>Leave group</button>}
        </div>
      </details>
      <div style={S.toggleRow}>
        {[["weekly","This week"],["allTime","All time"],["past","Past weeks"]].map(([id,title])=>
          <button type="button" key={id} style={{...S.toggleBtn,...(view===id?S.toggleBtnActive:{})}} aria-pressed={view===id}
            onClick={()=>{setView(id);if(id==="past")setWeekOffset(1);}}>{title}</button>)}
      </div>
      {view==="past"&&<LeaderboardWeekNavigator weekOffset={weekOffset} onChange={setWeekOffset}/>}
      {boardError&&<p role="alert">{boardError}</p>}
      {!boardError&&!boardLoading&&view!=="allTime"&&<WeeklyGroupRewardCard group={active} weeklyEntries={rows} rewardDate={week.weekStart} historical={view==="past"}/>}
      {!boardError&&<LeaderboardRows entries={rows} currentUser={currentUser} subjects={subjects} loading={boardLoading}
        periodLabel={view==="allTime"?"All time":view==="past"?week.rangeLabel:"This week"} onOpenProfile={onOpenProfile}/>}
    </>}
    {!loading&&<>
      <form className="launch-user-safety" onSubmit={event=>{event.preventDefault();void change("create",{label});}}>
        <label>Group label <select value={label} onChange={event=>setLabel(event.target.value)}>
          {GROUP_LABELS.map(name=><option key={name}>{name}</option>)}
        </select></label>
        <button type="submit" disabled={busy}>Create group</button>
      </form>
      <form className="launch-user-safety" onSubmit={event=>{event.preventDefault();void change("join",{code});}}>
        <input style={gl.input} aria-label="Private group invite code" placeholder="8-character group code"
          value={code} maxLength={8} onChange={event=>setCode(event.target.value.toUpperCase())}/>
        <button type="submit" disabled={busy||code.trim().length!==8}>Join group</button>
      </form>
    </>}
  </section>;
}

function LeaderboardHub({currentUser,subjects,currentWeekKey,network,onRetryNetwork,onOpenProfile,premiumActive,premiumKnown,onPremium}){
  const [section,setSection]=useState("groups");
  return <><CommunityAccess>{account=><>
    <div style={S.toggleRow}>
      <button type="button" style={{...S.toggleBtn,...(section==="groups"?S.toggleBtnActive:{})}}
        aria-pressed={section==="groups"} onClick={()=>setSection("groups")}>Groups</button>
      <button type="button" style={{...S.toggleBtn,...(section==="friends"?S.toggleBtnActive:{})}}
        aria-pressed={section==="friends"} onClick={()=>setSection("friends")}>Friends{network.incoming.length>0?` (${network.incoming.length})`:""}</button>
    </div>
    {section==="groups"?<GroupLeaderboardPanel currentUser={currentUser} subjects={subjects} currentWeekKey={currentWeekKey} onOpenProfile={onOpenProfile}
      premiumActive={premiumActive} premiumKnown={premiumKnown} onPremium={onPremium}/>
      :<FriendsPanel currentUser={currentUser} network={network} onRetryNetwork={onRetryNetwork} friendCode={account.friendCode} onOpenProfile={onOpenProfile}/>}
  </>}</CommunityAccess><ModerationQueue/></>;
}

const MemoLeaderboardHub=memo(LeaderboardHub);

const gl={
  sectionLabel:{fontSize:9,fontWeight:800,letterSpacing:1,color:"#849188",marginBottom:6},
  inviteInbox:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E1E9DE",borderRadius:13,padding:"10px",marginBottom:10},
  incomingRow:{display:"grid",gridTemplateColumns:"32px minmax(0,1fr) auto 28px",alignItems:"center",gap:8,padding:"5px 2px"},incomingIcon:{width:32,height:32,borderRadius:10,display:"grid",placeItems:"center",background:"var(--sg-theme-accent-wash,#EAF4EC)",fontSize:15},incomingText:{minWidth:0},incomingName:{fontSize:12.5,fontWeight:750,color:"#263D2D",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},incomingMeta:{fontSize:9.5,color:"#8A958D",marginTop:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},acceptBtn:{border:"none",background:"var(--sg-theme-accent,#2D6A4F)",color:"#fff",borderRadius:10,padding:"7px 9px",fontSize:10.5,fontWeight:750,cursor:"pointer"},declineBtn:{width:28,height:28,border:"none",background:"#F2F4F1",color:"#849087",borderRadius:9,fontSize:17,cursor:"pointer",lineHeight:1},
  groupTabs:{display:"flex",gap:6,overflowX:"auto",maxWidth:"100%",padding:"0 1px 7px"},groupTab:{maxWidth:180,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",flexShrink:0,border:"1px solid var(--sg-theme-border,#DDE7D9)",background:"var(--sg-theme-neutral,#fff)",borderRadius:18,padding:"7px 12px",fontSize:11.5,fontWeight:650,color:"var(--sg-theme-muted,#708076)",cursor:"pointer"},groupTabOn:{background:"var(--sg-theme-accent-wash,#E8F5EE)",borderColor:"var(--sg-theme-border,#BFE3CE)",color:"var(--sg-theme-accent-strong,#2D6A4F)"},
  headCard:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E7ECE4",borderRadius:14,padding:"13px",marginBottom:8},kicker:{fontSize:8.5,fontWeight:800,letterSpacing:1.1,color:"#7AA58B"},name:{minWidth:0,fontSize:18,fontWeight:800,color:"#1A2E22",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},memberCount:{fontSize:10,color:"#98A29A",marginTop:2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},manageBtn:{border:"none",background:"#EEF4EC",borderRadius:15,padding:"7px 11px",fontSize:11,fontWeight:700,color:"var(--sg-theme-accent-strong,#486351)",cursor:"pointer",flexShrink:0},detailsBtn:{display:"inline-flex",alignItems:"center",gap:6,border:"1px solid #DDE7D9",background:"var(--sg-theme-neutral,#fff)",borderRadius:14,padding:"6px 9px",fontSize:10.5,fontWeight:750,color:"var(--sg-theme-accent-strong,#486351)",cursor:"pointer",flexShrink:0},detailsIcon:{display:"inline-grid",placeItems:"center",width:14,height:14,borderRadius:"50%",background:"var(--sg-theme-accent-wash,#E8F5EE)",color:"var(--sg-theme-accent-strong,#486351)",fontSize:9,fontWeight:900,fontFamily:"Georgia,serif",fontStyle:"italic"},
  inviteCard:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,background:"#FFF9E9",border:"1px solid #F0E1B8",borderRadius:14,padding:"10px 12px",marginBottom:8,minWidth:0},inviteLabel:{fontSize:8.5,fontWeight:800,letterSpacing:.9,color:"#987E39"},inviteCode:{fontSize:17,fontWeight:900,letterSpacing:2.2,color:"#5C4A20",marginTop:1},inviteHint:{fontSize:9,color:"#A2946F",marginTop:2,lineHeight:1.3},copyBtn:{border:"none",background:"var(--sg-theme-neutral,#fff)",borderRadius:13,padding:"8px 10px",fontSize:10.25,fontWeight:750,color:"#796329",cursor:"pointer",boxShadow:"0 1px 3px rgba(90,70,20,.1)",flexShrink:0},
  rewardEligibility:{display:"flex",alignItems:"center",gap:5,flexWrap:"wrap",fontSize:9.5,fontWeight:750,color:"#8B6D29",background:"#FFF8E6",border:"1px solid #F0DFAD",borderRadius:10,padding:"7px 9px",marginTop:8},rewardEligible:{color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#EAF6EE)",borderColor:"#BFE2CC"},
  badgeNote:{fontSize:9.75,color:"#6E7D72",background:"#F4F8F2",borderRadius:10,padding:"8px 10px",lineHeight:1.4,marginTop:8},rewardEligibleNote:{color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#EAF6EE)",border:"1px solid #CDE7D5"},manageCard:{background:"var(--sg-theme-neutral,#F9FBF8)",border:"1px solid #E7ECE4",borderRadius:13,padding:"11px",marginBottom:9},groupSummary:{background:"#F4F8F2",border:"1px solid #E1E9DE",borderRadius:11,padding:"9px 10px",marginBottom:8},summaryLabel:{fontSize:8.5,fontWeight:800,letterSpacing:.9,color:"#7B8A7F",marginBottom:5},summaryStats:{display:"grid",gridTemplateColumns:"minmax(0,.8fr) minmax(0,1.6fr)",fontSize:10.5,color:"#65746A"},summaryStat:{display:"flex",alignItems:"baseline",gap:4,whiteSpace:"nowrap"},summaryStatSeparated:{borderLeft:"1px solid #DDE7D9",paddingLeft:12},manageTitle:{fontSize:12.5,fontWeight:800,color:"#263D2D",marginBottom:7},inviteUserRow:{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:7,marginBottom:10},pendingList:{borderTop:"1px solid #E7ECE4",borderBottom:"1px solid #E7ECE4",padding:"9px 0 5px",marginBottom:10},pendingRow:{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto auto",alignItems:"center",gap:7,padding:"5px 1px",fontSize:11},pendingName:{fontWeight:700,color:"#405348",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},pendingSender:{color:"#9AA39C",fontSize:9.5},cancelInviteBtn:{border:"none",background:"#F5ECE9",color:"#9B5B51",borderRadius:9,padding:"4px 7px",fontSize:9.5,fontWeight:700,cursor:"pointer"},memberList:{borderTop:"1px solid #EDF1EA"},memberRow:{display:"flex",alignItems:"center",justifyContent:"space-between",fontSize:12,color:"#536158",padding:"7px 2px",borderBottom:"1px solid #EDF1EA"},ownerTag:{fontSize:8.5,fontWeight:750,color:"#7A658F",background:"#F1EAF7",borderRadius:9,padding:"2px 6px",marginLeft:6},editGroupBtn:{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",marginTop:9,border:"1px solid #DDE7D9",background:"var(--sg-theme-neutral,#fff)",color:"#5F6F64",borderRadius:10,padding:"8px 10px",fontSize:10.5,fontWeight:750,cursor:"pointer"},ownerEditArea:{background:"#FAFCF9",border:"1px solid #E4EBE1",borderRadius:11,padding:"9px",marginTop:7},removeBtn:{border:"none",background:"#F8ECE9",color:"#A35B50",borderRadius:11,padding:"5px 8px",fontSize:9.5,cursor:"pointer"},transferSection:{marginBottom:10},transferPicker:{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",border:"1px solid #DDE7D9",background:"var(--sg-theme-neutral,#fff)",color:"#5F6F64",borderRadius:10,padding:"8px 10px",fontSize:10.5,fontWeight:750,cursor:"pointer"},transferChoices:{marginTop:6,border:"1px solid #E2EAE0",borderRadius:10,overflow:"hidden",background:"var(--sg-theme-neutral,#fff)"},transferHint:{padding:"7px 9px",fontSize:9.5,color:"#829087",background:"#F5F8F4",borderBottom:"1px solid #E6ECE4"},transferChoice:{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",border:0,borderBottom:"1px solid #EDF1EA",background:"transparent",color:"#526358",padding:"8px 9px",fontSize:10.5,fontWeight:700,cursor:"pointer",textAlign:"left"},smallBtn:{border:"none",background:"var(--sg-theme-accent-wash,#E8F5EE)",color:"var(--sg-theme-accent-strong,#2D6A4F)",borderRadius:10,padding:"7px 10px",fontSize:10.5,fontWeight:700,cursor:"pointer"},dangerRow:{display:"flex",gap:7,justifyContent:"flex-end",marginTop:10},dangerBtn:{border:"none",background:"#F8EAE7",color:"#A14F46",borderRadius:11,padding:"7px 10px",fontSize:10,fontWeight:700,cursor:"pointer"},leaveBtn:{border:"none",background:"transparent",color:"#8E776F",padding:"5px 2px",fontSize:10,fontWeight:700,cursor:"pointer"},mutedBtn:{border:"none",background:"#EEF1EC",color:"#647066",borderRadius:11,padding:"8px 11px",fontSize:10.5,fontWeight:700,cursor:"pointer"},
  boardBar:{display:"flex",alignItems:"center",justifyContent:"space-between",fontSize:10,color:"#859087",fontWeight:700,padding:"3px 3px 7px"},
  boardRow:{display:"grid",gridTemplateColumns:"30px 34px minmax(0,1fr) auto",alignItems:"center",gap:9,background:"var(--sg-theme-neutral,#fff)",border:"1px solid var(--sg-theme-border,#E8EDE6)",borderRadius:12,padding:"9px 10px",marginBottom:6,boxShadow:"0 1px 2px var(--sg-theme-shadow,rgba(27,48,34,.035))",minWidth:0},boardRowMe:{background:"var(--sg-theme-accent-wash,#F0F8F3)",borderColor:"var(--sg-theme-border,#B9DCC8)",boxShadow:"inset 3px 0 0 var(--sg-theme-accent,#56A77A)"},rankGold:{background:"#FFFCF2",borderColor:"#EAD8A1"},rankSilver:{background:"#FAFBFB",borderColor:"#D9DEDF"},rankBronze:{background:"#FFF9F5",borderColor:"#E4C7B2"},rankBadge:{width:28,height:28,display:"grid",placeItems:"center",borderRadius:9,background:"#F1F4F0",color:"#7D887F",fontSize:11,fontWeight:800},rankBadgePodium:{color:"#6C5C37",background:"rgba(255,255,255,.72)"},avatar:{width:34,height:34,borderRadius:"50%",display:"grid",placeItems:"center",fontSize:13,fontWeight:800},boardIdentity:{minWidth:0},boardUsername:{display:"flex",alignItems:"center",gap:5,minWidth:0,fontSize:12.5,fontWeight:750,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},youTag:{fontSize:8.5,fontWeight:800,color:"var(--sg-theme-accent-strong,#2D6A4F)",background:"var(--sg-theme-accent-wash,#DCEFE3)",borderRadius:8,padding:"2px 5px",flexShrink:0},boardMeta:{fontSize:9.5,color:"#98A19A",marginTop:2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},focusTime:{display:"flex",flexDirection:"column",alignItems:"flex-end",minWidth:48},
  loadingRows:{paddingTop:2},loadingRow:{display:"grid",gridTemplateColumns:"30px 34px minmax(0,1fr) 46px",alignItems:"center",gap:9,padding:"10px",marginBottom:6},boardEmpty:{display:"flex",flexDirection:"column",alignItems:"center",gap:4,textAlign:"center",background:"var(--sg-theme-neutral,#fff)",border:"1px dashed #CAD8C6",borderRadius:14,padding:"24px 16px",color:"#536158"},errorState:{display:"flex",flexDirection:"column",alignItems:"center",gap:5,textAlign:"center",background:"#FFF7F5",border:"1px solid #F0D8D2",borderRadius:14,padding:"19px 15px",fontSize:11,color:"#8A5B53"},retryBtn:{border:"none",background:"#F3E4E0",color:"#8F5047",borderRadius:10,padding:"6px 10px",fontSize:10,fontWeight:700,cursor:"pointer"},
  emptyCard:{textAlign:"center",background:"var(--sg-theme-neutral,#fff)",border:"1px dashed #CAD8C6",borderRadius:15,padding:"24px 18px"},emptyTitle:{fontSize:15,fontWeight:800,color:"#263D2D",marginTop:6},emptyBody:{fontSize:11.5,color:"#8C978E",lineHeight:1.5,marginTop:4},error:{fontSize:11.5,color:"#A14F46",background:"#FBEDEA",borderRadius:11,padding:"9px 11px",marginTop:10},formCard:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E4EAE1",borderRadius:14,padding:13,marginTop:10},formHint:{fontSize:10.5,color:"#849087",lineHeight:1.45,margin:"-2px 0 9px"},input:{display:"block",width:"100%",minWidth:0,padding:"9px 10px",border:"1.5px solid #DDE5DA",borderRadius:10,fontSize:12.5,outline:"none",background:"var(--sg-theme-neutral,#fff)"},formActions:{display:"flex",justifyContent:"flex-end",gap:7,marginTop:9},primaryBtn:{border:"none",background:"var(--sg-theme-accent,#2D6A4F)",color:"#fff",borderRadius:11,padding:"8px 14px",fontSize:11.5,fontWeight:750,cursor:"pointer"},actionRow:{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,marginTop:10},secondaryBtn:{minWidth:0,border:"1px solid #DCE6D9",background:"var(--sg-theme-neutral,#fff)",color:"var(--sg-theme-accent-strong,#4F6757)",borderRadius:12,padding:"10px 7px",fontSize:11,fontWeight:700,cursor:"pointer"},
};

// ── Progress level (lifetime-hours stages) ────────────────────────────────────
// Ten stages, each tied to a TOTAL lifetime study-hour threshold. A dot turns a
// light, gently glowing green once the user's lifetime hours pass that stage's
// upper bound — and every stage before it lights up with it. Connecting segments
// are green only when both neighbouring dots are green. Hovering a dot shows a
// small tab with the stage name and the hour range that unlocks it.
const MILESTONE_STAGES = [
  { name:"Infant",              min:0,    max:5, image:"/Images/Infant - No Backgorund.png", displayScale:1.62 },
  { name:"Independent Learner", min:5, max:15, image:ONBOARDING_PROGRESS_IMAGE, displayScale:1.74, displayOffsetX:4 },
  { name:"Focused Learner", min:15,   max:40, image:ONBOARDING_EDUCATION_IMAGE, displayScale:2, displayOffsetY:-18 },
  { name:"University Student",  min:40,   max:100, image:"/Images/University student - No background.png", displayScale:2, displayOffsetY:-18 },
  { name:"School Teacher",      min:100,  max:200, image:"/Images/School Teacher - No background.png", displayScale:2, displayOffsetY:-18 },
  { name:"Researcher",          min:200,  max:500, image:"/Images/Researcher - No Background.png", displayScale:2, displayOffsetY:-18 },
  { name:"Professor",           min:500,  max:1000, image:"/Images/Professor - No Background.png", displayScale:2, displayOffsetY:-18 },
  { name:"Scholar",             min:1000, max:2500, image:"/Images/Scholar - No Background.png", displayScale:2, displayOffsetY:-18 },
  { name:"Philosopher",         min:2500, max:5000, image:"/Images/Philosopher - no background.png", displayScale:2, displayOffsetY:-18 },
  { name:"Sage",                min:5000, max:10000, image:"/Images/Sage - No Background.png", displayScale:2, displayOffsetY:-18 },
];
const getMilestoneReward = stage => Math.max(5,Math.round(stage.max));
const MILESTONE_GREEN = "#1FA34D"; // vivid saturated green
const MILESTONE_GREY  = "#C6CEC7"; // fully greyed-out locked stage
const MILESTONE_TIP_W = 40; // speech-bubble width as a percentage of the track
const mp = {
  claimNotice:{position:"absolute",inset:"auto 10px 10px",zIndex:5,boxSizing:"border-box",padding:"9px 12px",borderRadius:12,background:"var(--sg-theme-panel-solid,var(--sg-theme-neutral,#fff))",color:"var(--sg-theme-accent-strong,#2D6A4F)",border:"1px solid var(--sg-theme-border,#D9E8DD)",boxShadow:"0 4px 16px rgba(0,0,0,.14)",fontSize:12,fontWeight:750,lineHeight:1.4,textAlign:"center",overflowWrap:"anywhere",pointerEvents:"none"},
  cardOpen:{ position:"relative", background:"linear-gradient(155deg,#FFFFFF 0%,#FBFDFB 62%,#F5FAF6 100%)", border:"1px solid #DDE8DE", borderRadius:20, padding:"10px 12px", marginTop:7, marginBottom:9, boxShadow:"0 8px 24px rgba(36,75,48,.075), inset 0 1px 0 rgba(255,255,255,.9)", overflow:"hidden" },
  cardClosed:{ position:"relative", background:"transparent", border:"none", borderRadius:15, padding:"0 2px 0", marginBottom:0 },
  header:{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, marginBottom:6 },
  title:{ fontSize:11, fontWeight:850, color:"#5B6B60", textTransform:"uppercase", letterSpacing:".7px" },
  hours:{ fontSize:11, fontWeight:850, color:"#245C43", background:"linear-gradient(135deg,#E4F4E9,#F4FAF5)", border:"1px solid #CFE7D6", borderRadius:12, padding:"6px 10px", marginTop:-3, marginRight:-4, whiteSpace:"nowrap", boxShadow:"0 2px 7px rgba(45,106,79,.09)" },
  track:{ position:"relative", display:"flex", alignItems:"center", padding:"12px 4px 13px" },
  dividerOpen:{ height:0, margin:0 },
  dividerClosed:{ height:0, margin:"5px 0 0" },
  seg:{ flex:"1 1 auto", minWidth:7, height:3, margin:"0 -8.5px", transition:"background .25s ease, box-shadow .25s ease" },
  dot:{ position:"relative", flex:"0 0 auto", width:17, height:17, borderRadius:"50%", cursor:"pointer", border:"none", padding:0, outline:"none", transition:"transform .15s ease, box-shadow .15s ease" },
  dotGreen:{ background:`radial-gradient(circle at 35% 30%, #63D68C, ${MILESTONE_GREEN} 62%)`, boxShadow:"0 0 8px rgba(55,165,91,.85), 0 0 16px rgba(55,165,91,.38)" },
  dotGrey:{ background:MILESTONE_GREY, opacity:.82 },
  dotSelected:{ boxShadow:"0 0 0 2px #fff, 0 0 0 4px rgba(45,106,79,.55)" },
  tipWrap:{ position:"absolute", top:"calc(100% + 9px)", width:`${MILESTONE_TIP_W}%`, zIndex:45, pointerEvents:"none" },
  tipBox:(unlocked)=>({ position:"relative", borderRadius:14, padding:"12px 14px", boxShadow:"0 10px 28px rgba(20,40,28,.18)", border:`1px solid ${unlocked?"#8AD0A0":"#BCC4BD"}`, background:unlocked?"#B4E7C4":"#DBE0DB", textAlign:"left" }),
  tipName:(unlocked)=>({ display:"block", fontSize:13, fontWeight:800, lineHeight:1.25, color:unlocked?"#163A25":"#39423B" }),
  tipRange:(unlocked)=>({ display:"block", fontSize:10.5, fontWeight:650, marginTop:3, color:unlocked?"#2E5A40":"#59625B" }),
  tipStatus:(unlocked)=>({ display:"block", fontSize:10.5, fontWeight:800, marginTop:4, color:unlocked?"#1F6B3A":"#A35D1F" }),
  tipArrow:(unlocked)=>({ position:"absolute", top:-9, width:0, height:0, borderLeft:"9px solid transparent", borderRight:"9px solid transparent", borderBottom:`9px solid ${unlocked?"#B4E7C4":"#DBE0DB"}` }),
  // Stages with artwork show it centred in the middle of the bubble:
  // title on top, hour range underneath, image in the middle, status below.
  tipBoxImage:(unlocked)=>({ ...mp.tipBox(unlocked), textAlign:"center" }),
    tipImageWrap:{ display:"block", width:"58%", maxWidth:132, margin:"10px auto 0" },
    tipImage:{ display:"block", width:"100%", height:"auto", borderRadius:12, boxShadow:"0 4px 10px rgba(20,40,28,.18)", border:"2px solid rgba(255,255,255,.75)" },
    carouselLayout:{ display:"grid", gridTemplateColumns:"repeat(3,minmax(0,1fr))", alignItems:"center", gap:10, padding:"2px 0 3px", minHeight:246, touchAction:"pan-y" },
    stageRail:{ display:"flex", flexDirection:"column", justifyContent:"center", width:"100%", minWidth:0, padding:"10px 4px", borderRadius:15, background:"rgba(239,247,241,.72)" },
    railStages:{ display:"flex", alignItems:"center", justifyContent:"center", gap:3, minWidth:0 },
    railStage:{ border:"none", background:"transparent", padding:3, cursor:"pointer", display:"grid", placeItems:"center", minWidth:0 },
    railCircle:{ width:20, height:20, borderRadius:"50%", border:"none", background:MILESTONE_GREY, opacity:.82, display:"grid", placeItems:"center", color:"#5D6860", fontSize:8.5, fontWeight:900, lineHeight:1, transition:"all .2s ease" },
    railCircleComplete:{ background:`radial-gradient(circle at 35% 30%, #63D68C, ${MILESTONE_GREEN} 62%)`, color:"#fff", opacity:1, textShadow:"0 1px 2px rgba(13,83,37,.42)", boxShadow:"0 0 7px rgba(55,165,91,.72), 0 0 13px rgba(55,165,91,.28)" },
    railCircleSelected:{ transform:"scale(1.18)", boxShadow:"0 0 0 2px #fff, 0 0 0 4px rgba(45,106,79,.42), 0 4px 10px rgba(45,106,79,.2)" },
    railCircleLocked:{ background:MILESTONE_GREY, opacity:.72 },
    railConnector:{ height:3, flex:"1 1 12px", minWidth:7, maxWidth:22, borderRadius:2, background:"#D5DDD4", transition:"background .2s ease, box-shadow .2s ease" },
    railConnectorComplete:{ background:MILESTONE_GREEN, boxShadow:"0 0 6px rgba(55,165,91,.35)" },
    railArrows:{ display:"flex", justifyContent:"center", gap:7, marginTop:13 },
    navBtn:{ border:"1px solid #D4E7D9", background:"var(--sg-theme-neutral,#fff)", color:"var(--sg-theme-accent-strong,#2D6A4F)", width:29, height:29, borderRadius:"50%", fontSize:16, fontWeight:800, cursor:"pointer", display:"grid", placeItems:"center", transition:"all .2s ease", boxShadow:"0 3px 8px rgba(45,106,79,.1)" },
    artColumn:{ display:"grid", gridTemplateRows:"198px auto", gap:8, width:"100%", minWidth:0, alignSelf:"center" },
    artPanel:{ position:"relative", display:"grid", justifyItems:"center", alignItems:"start", minWidth:0, borderRadius:18, background:"var(--sg-theme-neutral,#fff)", border:"1px solid #DDE7DE", overflow:"hidden", padding:"7px 5px 0", boxShadow:"0 8px 20px rgba(38,72,48,.09)" },
    // Preserve the entire source image. Anchoring the square artwork at the top
    // gives every stage identical 7px headroom without cropping any character.
    stageImage:{ display:"block", width:"100%", height:"auto", maxHeight:184, objectFit:"contain", objectPosition:"center top", transformOrigin:"center top", borderRadius:14, transition:"filter .25s ease, opacity .25s ease, transform .3s cubic-bezier(.22,1,.36,1)" },
    stageImageLocked:{ opacity:.68 },
    currentBadge:{ position:"absolute", left:9, top:9, background:"var(--sg-theme-accent,#2D6A4F)", color:"#fff", fontSize:8, fontWeight:850, letterSpacing:".45px", textTransform:"uppercase", borderRadius:8, padding:"4px 7px" },
    detailPanel:{ display:"flex", flexDirection:"column", alignSelf:"center", width:"100%", minWidth:0, minHeight:170, borderRadius:16, background:"var(--sg-theme-neutral,rgba(255,255,255,.86))", border:"1px solid #DEE8DF", padding:"14px 12px", boxShadow:"0 5px 14px rgba(38,72,48,.055)" },
    detailName:{ fontSize:16, fontWeight:850, lineHeight:1.16, color:"#213A29", marginTop:0 },
    detailRange:{ fontSize:10.5, fontWeight:650, color:"#7B887F", lineHeight:1.35, marginTop:5 },
    detailStatus:{ marginTop:"auto", fontSize:10.5, fontWeight:800, lineHeight:1.4, color:"var(--sg-theme-accent-strong,#2D6A4F)", background:"var(--sg-theme-soft-gradient,linear-gradient(135deg,#EAF6ED,#F4FAF5))", border:"1px solid var(--sg-theme-border,#D9EBDE)", borderRadius:11, padding:"8px 9px" },
    detailStatusLocked:{ color:"#895F35", background:"#F8F1E8" },
    rewardPanel:{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:7, minWidth:0, border:"1px solid #E9DDAE", background:"linear-gradient(135deg,#FFFDF5,#FFF8DF)", borderRadius:12, padding:"7px 8px", color:"#6F5D25", boxShadow:"0 3px 9px rgba(145,105,15,.07)" },
    rewardCopy:{ minWidth:0, fontSize:9, fontWeight:800, lineHeight:1.25 },
    rewardAmount:{ display:"block", color:"#A67812", fontSize:10.5, whiteSpace:"nowrap" },
    rewardBtn:{ border:"none", borderRadius:9, background:"#DFAE37", color:"#fff", padding:"6px 8px", fontSize:9, fontWeight:850, cursor:"pointer", whiteSpace:"nowrap", boxShadow:"0 2px 5px rgba(145,105,15,.18)" },
    rewardBtnDisabled:{ background:"#E4E1D7", color:"#98958B", boxShadow:"none", cursor:"default" },
    rewardLockedLabel:{ width:8, height:8, borderRadius:"50%", background:"#A9ADA8", display:"block" },
    allStageDots:{ display:"flex", gap:6, justifyContent:"center", alignItems:"center", marginTop:9, padding:"2px 4px" },
    allStageDot:{ width:7, height:7, borderRadius:"50%", border:"none", background:"#D0D8D1", cursor:"pointer", padding:0, transition:"all .2s ease" },
    allStageDotActive:{ width:20, borderRadius:4, background:"var(--sg-theme-accent,#2D6A4F)" },
    allStageDotLocked:{ filter:"grayscale(1)", opacity:.5 },
  };

function MilestonePath({ history, claimedRewards=[], onClaimReward }) {
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [transitionDirection,setTransitionDirection] = useState("next");
  const [touchStart, setTouchStart] = useState(null);
  const [touchEnd, setTouchEnd] = useState(null);
  const [claiming,setClaiming] = useState(false);
  const [claimNotice,setClaimNotice] = useState(null);
  useEffect(()=>{
    if(!claimNotice)return;
    const timer=setTimeout(()=>setClaimNotice(null),3500);
    return()=>clearTimeout(timer);
  },[claimNotice]);
  const totalHours = Array.isArray(history)
    ? history.reduce((a,s)=>a+(Number(s.secs)||0),0)/3600
    : 0;
  const stageCount = MILESTONE_STAGES.length;
  const currentStageIndex = MILESTONE_STAGES.findIndex(stage => totalHours >= stage.min && totalHours < stage.max);
  const userCurrentStage = currentStageIndex === -1 ? stageCount - 1 : currentStageIndex;
  // Claimable rewards take priority whenever the panel opens. This makes it
  // impossible to overlook an earlier earned reward while progressing onward.
  const firstUnclaimedCompletedStage = MILESTONE_STAGES.findIndex((stage,index) =>
    totalHours >= stage.max && !claimedRewards.includes(index)
  );
  const initialStageIndex = firstUnclaimedCompletedStage === -1
    ? userCurrentStage
    : firstUnclaimedCompletedStage;

  useEffect(() => {
    setCarouselIndex(initialStageIndex);
  }, [initialStageIndex]);

  // Always show three markers: selected in the middle where possible, and the
  // first/last three stages at the ends of the path.
  const railStart = Math.max(0, Math.min(carouselIndex - 1, stageCount - 3));
  const visibleStages = MILESTONE_STAGES.slice(railStart, railStart + 3)
    .map((stage, offset) => ({...stage, index:railStart + offset}));
  const selectedStage = MILESTONE_STAGES[carouselIndex];
  const selectedCompleted = totalHours >= selectedStage.max;
  const selectedLocked = totalHours < selectedStage.min;
  const rewardClaimed = claimedRewards.includes(carouselIndex);
  const rewardLocked = !selectedCompleted;
  const rewardAmount = getMilestoneReward(selectedStage);
  const stageSpan=Math.max(.001,selectedStage.max-selectedStage.min);
  const rawStageProgress=Math.max(0,Math.min(1,(totalHours-selectedStage.min)/stageSpan));
  // Colour arrives in deliberate 10% milestones; completed stages are fully vivid.
  const stageSaturation=selectedCompleted?1:Math.floor(rawStageProgress*10)/10;
  const stageColourFilter=`saturate(${stageSaturation})`;
  const selectStage=index=>{
    const nextIndex=Math.max(0,Math.min(stageCount-1,index));
    if(nextIndex===carouselIndex)return;
    setTransitionDirection(nextIndex>carouselIndex?"next":"prev");
    setCarouselIndex(nextIndex);
  };
  const goToPrev = () => selectStage(carouselIndex - 1);
  const goToNext = () => selectStage(carouselIndex + 1);
  const minSwipeDistance = 50;
  const onTouchStart = e => { setTouchEnd(null); setTouchStart(e.targetTouches[0].clientX); };
  const onTouchMove = e => setTouchEnd(e.targetTouches[0].clientX);
  const onTouchEnd = () => {
    if (touchStart === null || touchEnd === null) return;
    const distance = touchStart - touchEnd;
    if (distance > minSwipeDistance) goToNext();
    else if (distance < -minSwipeDistance) goToPrev();
  };

  const statusText = selectedCompleted
    ? "✓ Completed"
    : `${fmtRemaining(selectedStage.max - totalHours)} needed to complete`;
  const claimReward=async()=>{
    if(rewardLocked||rewardClaimed||claiming||!onClaimReward)return;
    setClaiming(true);
    try{
      const result=await onClaimReward(carouselIndex);
      setClaimNotice({message:result?.message||(result===false?"Couldn’t claim that reward yet":`🪙 +${rewardAmount.toLocaleString()} coins claimed`)});
    }catch{setClaimNotice({message:"Couldn’t claim that reward yet. Please retry."});}
    finally{setClaiming(false);}
  };

  return (
    <section className="sg-milestone-card" style={mp.cardOpen} aria-label="Progress level carousel">
      {claimNotice&&<div role="status" style={mp.claimNotice}>{claimNotice.message}</div>}
      <div style={mp.header}>
        <span style={mp.title}>Progress level</span>
        <span style={mp.hours}>⏳ {fmtHrs(totalHours*3600)} lifetime</span>
      </div>
      <div className="sg-milestone-layout" style={mp.carouselLayout}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        <div className="sg-milestone-rail" style={mp.stageRail}>
          <div style={mp.railStages}>
            {visibleStages.map((stage, index) => {
              const completed = totalHours >= stage.max;
              const locked = totalHours < stage.min;
              const selected = stage.index === carouselIndex;
              return <Fragment key={stage.index}>
                {index > 0 && <span style={{...mp.railConnector, ...(totalHours >= stage.min ? mp.railConnectorComplete : {})}} aria-hidden="true"/>}
                <button type="button" style={mp.railStage} onClick={() => selectStage(stage.index)}
                  aria-label={`View ${stage.name}`} aria-pressed={selected}>
                  <span style={{...mp.railCircle, ...(completed ? mp.railCircleComplete : {}), ...(locked ? mp.railCircleLocked : {}), ...(selected ? mp.railCircleSelected : {})}}>{stage.index+1}</span>
                </button>
              </Fragment>;
            })}
          </div>
          <div style={mp.railArrows}>
            <button type="button" style={{...mp.navBtn, opacity:carouselIndex===0?.3:1}} onClick={goToPrev}
              disabled={carouselIndex===0} aria-label="Previous stage">←</button>
            <button type="button" style={{...mp.navBtn, opacity:carouselIndex===stageCount-1?.3:1}} onClick={goToNext}
              disabled={carouselIndex===stageCount-1} aria-label="Next stage">→</button>
          </div>
        </div>

        <div key={`art-${carouselIndex}`} className={`sg-milestone-art ${transitionDirection==="next"?"sg-milestone-art-next":"sg-milestone-art-prev"}`} style={mp.artColumn}>
          <div style={mp.artPanel}>
            <ImageAsset className="sg-keepcolor" src={selectedStage.image} alt={selectedStage.name} fetchPriority="high"
              style={{...mp.stageImage, transform:`translate(${selectedStage.displayOffsetX||0}px, ${selectedStage.displayOffsetY||0}px) scale(${selectedStage.displayScale||1})`, filter:`var(--sg-counter-filter) ${stageColourFilter}`, ...(!selectedCompleted ? mp.stageImageLocked : {})}} />
          </div>
          <div style={{...mp.rewardPanel, filter:stageColourFilter}}>
            <span style={mp.rewardCopy}>Stage reward <b style={mp.rewardAmount}>🪙 {rewardAmount.toLocaleString()}</b></span>
            <button type="button" onClick={claimReward} disabled={rewardLocked||rewardClaimed||claiming}
              style={{...mp.rewardBtn, ...((rewardLocked||rewardClaimed||claiming) ? mp.rewardBtnDisabled : {})}}>
              {rewardClaimed ? "Claimed" : rewardLocked ? <span style={mp.rewardLockedLabel} aria-label="Reward locked"/> : claiming ? "Claiming…" : "Claim"}
            </button>
          </div>
        </div>

        <div key={`details-${carouselIndex}`} className="sg-milestone-details" style={mp.detailPanel}>
          <strong style={mp.detailName}>{selectedStage.name}</strong>
          <span style={mp.detailRange}>({selectedStage.min}–{selectedStage.max} lifetime hours required)</span>
          <span style={{...mp.detailStatus, ...(selectedLocked ? mp.detailStatusLocked : {})}}>{statusText}</span>
        </div>
      </div>

      <div style={mp.allStageDots} aria-label="All milestone stages">
        {MILESTONE_STAGES.map((stage, index) => {
          const locked = totalHours < stage.min;
          return <button key={stage.name} type="button" onClick={() => selectStage(index)}
            aria-label={`View ${stage.name}`} aria-current={index===carouselIndex ? "step" : undefined}
            style={{...mp.allStageDot, ...(index===carouselIndex ? mp.allStageDotActive : {}), ...(locked ? mp.allStageDotLocked : {})}}/>;
        })}
      </div>
      <div aria-hidden="true" style={mp.dividerOpen}/>
    </section>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App({ weekRolloverToken = getStudyWeekKey() }) {
  const [user,setUser]=useState(null);
  const [offlineStudy,setOfflineStudy]=useState(false);
  const [signOutRequest,setSignOutRequest]=useState(null);
  const [queueRows,setQueueRows]=useState([]);
  const verifiedStudy=useRef(null);
  const [authReady,setAuthReady]=useState(false);
  const [redirectSocialUser,setRedirectSocialUser]=useState(null);
  const [redirectAuthError,setRedirectAuthError]=useState("");
  const [accountHydrationError,setAccountHydrationError]=useState("");
  const [authHydrationAttempt,setAuthHydrationAttempt]=useState(0);
  const onboardingReplayRef=useRef(false);
  const onboardingAnswersPendingRef=useRef(false);
  const [onboardingStep,setOnboardingStep]=useState(()=>
    !lsRaw(LS_USER,lsRaw("ascendu_username",""))&&lsRaw(LS_ONBOARDING_COMPLETE,"")!=="1"?1:0
  );
  const onboardingStepRef=useRef(onboardingStep);
  onboardingStepRef.current=onboardingStep;
  const [onboardingAnswers,setOnboardingAnswers]=useState(()=>{
    const saved=lsGet(LS_ONBOARDING_ANSWERS,{});
    return {
      educationStage:typeof saved?.educationStage==="string"?saved.educationStage:"",
      referralSource:typeof saved?.referralSource==="string"?saved.referralSource:"",
      studyHours:typeof saved?.studyHours==="string"?saved.studyHours:"",
      studyGoals:Array.isArray(saved?.studyGoals)?saved.studyGoals:[],
    };
  });
  useEffect(()=>{lsSet(LS_ONBOARDING_ANSWERS,onboardingAnswers);},[onboardingAnswers]);
  const [subjects,setSubjects]=useState(()=>lsGet(LS_SUBJECTS,DEFAULT_SUBJECTS).map(item=>({...item,label:capitalizeSubjectLabel(item.label)})));
  const [subject,setSubject]=useState(()=>lsRaw(LS_SUBJECT,"math"));
  const [mode,setMode]=useState(()=>lsRaw(LS_MODE,"stopwatch"));
  const [duration,setDuration]=useState(25*60);
  const [timerStyle,setTimerStyle]=useState(()=>lsRaw(LS_TIMER_STYLE,"standard")==="pomodoro"?"pomodoro":"standard");
  const [pomodoro,setPomodoro]=useState(()=>createPomodoroState(lsGet(LS_POMODORO,{})));
  const [running,setRunning]=useState(false);
  const [paused,setPaused]=useState(false);
  const [elapsed,setElapsed]=useState(0);
  const [tab,setTab]=useState("timer");
  const [boardOpenedUser,setBoardOpenedUser]=useState(null);
  useEffect(()=>{if(tab==="leaderboard")setBoardOpenedUser(user);},[tab,user]);
  const studyWeekKey=weekRolloverToken;
  const [loading,setLoading]=useState(false);
  const [toast,setToast]=useState(null);
  const showToastRef=useRef(null);
  const [showComplete,setShowComplete]=useState(null);
  const [shortEndRequested,setShortEndRequested]=useState(false);
  const [subjectDialog,setSubjectDialog]=useState(null);
  const closeSubjectDialog=()=>setSubjectDialog(null);
  const [modePickerOpen,setModePickerOpen]=useState(false); // timer/stopwatch chooser popover
  const [subjScrollRef,subjectScrollEdge] = useHScroll(subjects.map(s=>`${s.id}:${s.label}`).join("|"));
  const [coins,setCoins]=useState(()=>lsGet(LS_COINS,0));
  const walletCoins=coins;
  const [showPremium,setShowPremium]=useState(false);
  const [showCoinRewards,setShowCoinRewards]=useState(false);
  const coinOrigin=useRef(null);
  const premiumOrigin=useRef(null);
  const studyBusyRef=useRef(false);
  studyBusyRef.current=running||paused||loading;
  const verifiedMonetizationIdentity=()=>authReady&&user&&verifiedStudy.current?.uid===auth.currentUser?.uid&&verifiedStudy.current?.username===user?auth.currentUser:null;
  const monetization=useMonetization({identity:verifiedMonetizationIdentity(),getIdentity:verifiedMonetizationIdentity,
    canPresent:()=>!studyBusyRef.current&&!finishingSessionRef.current,
    canPresentInterstitial:()=>!showPremium&&!showCoinRewards,
    onRewardBalance:(balance,uid)=>{if(verifiedMonetizationIdentity()?.uid===uid){setCoins(balance);lsSet(LS_COINS,balance);}}});
  useEffect(()=>{premiumOrigin.current=null;coinOrigin.current=null;setShowPremium(false);setShowCoinRewards(false);},[user]);
  const [claimedMilestoneRewards,setClaimedMilestoneRewards]=useState([]);
  const [showShop,setShowShop]=useState(false);
  const [showExamModal,setShowExamModal]=useState(false);
  const [editingAssessmentIndex,setEditingAssessmentIndex]=useState(null);
  const [assessmentError,setAssessmentError]=useState("");
  const [exams,setExams]=useState(()=>lsGet(LS_EXAMS,[]));
  const [studioData,setStudioData]=useState(null);
  const [wardrobe,setWardrobe]=useState([]);
  const sessionLook=useRef({});
  const [activeSkin,setActiveSkin]=useState(()=>{
    const savedSkin=lsRaw(LS_SKIN,"default");
    return savedSkin!=="default"&&TREE_SKINS.some(skin=>skin.id===savedSkin)?savedSkin:DEFAULT_STARTER_SKIN;
  });
  const [ownedSkins,setOwnedSkins]=useState(()=>{
    const savedSkins=lsGet("studygrove_owned_skins",["default",...STARTER_SKIN_IDS]);
    const available=savedSkins.filter(id=>TREE_SKINS.some(skin=>skin.id===id));
    return [...new Set(["default",...STARTER_SKIN_IDS,...available])];
  });
  const [enhancements,setEnhancements]=useState(()=>lsGet("studygrove_enhancements",{})); // { skinId: tier 1-3 }
  const theme="light";
  const [animationMode,setAnimationMode]=useState(()=>normalizeAnimationMode(lsRaw(LS_ANIMATION_MODE,"device")));
  const [prefersReducedMotion,setPrefersReducedMotion]=useState(()=>window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??false);
  const [adminRoleVerified,setAdminRoleVerified]=useState(false);
  const [activeBackground,setActiveBackground]=useState(()=>{
    const cachedUser=lsRaw(LS_USER,"");
    return normalizeBackgroundId(lsRaw(backgroundCacheKey(cachedUser),DEFAULT_BACKGROUND_ID));
  });
  const [ownedBackgrounds,setOwnedBackgrounds]=useState(()=>{
    const cachedUser=lsRaw(LS_USER,"");
    return normalizeOwnedBackgrounds(lsGet(ownedBackgroundsCacheKey(cachedUser),[DEFAULT_BACKGROUND_ID]));
  });
  const [previewBackgroundId,setPreviewBackgroundId]=useState(null);
  const [targets,setTargets]=useState(()=>lsGet(LS_TARGETS,{}));   // { subjId: hoursPerWeek }
  const [presence,setPresence]=useState([]);                        // accepted friends online now
  const [friendNetwork,setFriendNetwork]=useState({friends:[],incoming:[],outgoing:[],loading:true,error:""});
  const [friendNetworkAttempt,setFriendNetworkAttempt]=useState(0);
  const [decorations,setDecorations]=useState(()=>lsGet(LS_DECOR,[]));   // owned decoration ids
  const [tasks,setTasks]=useState([]);
  const [tasksLoading,setTasksLoading]=useState(false);
  const [tasksError,setTasksError]=useState("");
  const [selectedTaskId,setSelectedTaskId]=useState(()=>lsRaw(LS_SELECTED_TASK,""));
  const plannerUrgency=useMemo(()=>{
    const today=assessmentDayNumber(assessmentDateKey(new Date()));
    const upcomingAssessments=exams
      .map(exam=>({...exam,days:assessmentDayNumber(exam.date)-today}))
      .filter(exam=>!exam.completed&&Number.isFinite(exam.days)&&exam.days>=0&&exam.days<=7)
      .sort((a,b)=>a.days-b.days);
    const dueTasks=tasks
      .filter(task=>!task.completed&&task.dueDate)
      .map(task=>({...task,days:assessmentDayNumber(task.dueDate)-today}))
      .filter(task=>Number.isFinite(task.days)&&task.days<=7)
      .sort((a,b)=>a.days-b.days);
    if(!upcomingAssessments.length&&!dueTasks.length)return null;
    const overdueCount=dueTasks.filter(task=>task.days<0).length;
    const parts=[];
    if(upcomingAssessments.length)parts.push(`${upcomingAssessments.length} assessment${upcomingAssessments.length===1?"":"s"}`);
    if(dueTasks.length)parts.push(`${dueTasks.length} task${dueTasks.length===1?"":"s"} due`);
    const nearestAssessment=upcomingAssessments[0];
    const nearestTask=dueTasks[0];
    const taskLeads=nearestTask&&(!nearestAssessment||nearestTask.days<nearestAssessment.days);
    const detail=overdueCount
      ? `${overdueCount} overdue`
      : taskLeads
        ? `${nearestTask.title} · ${nearestTask.days===0?"Today":assessmentDaysLabel(nearestTask.days)}`
        : nearestAssessment
        ? `${nearestAssessment.name} · ${assessmentDaysLabel(nearestAssessment.days)}`
        : "Due soon";
    return {summary:parts.join(" · "),detail,urgent:overdueCount>0||upcomingAssessments.some(exam=>exam.days<=3)||dueTasks.some(task=>task.days<=1)};
  },[exams,tasks]);
  const [badges,setBadges]=useState(()=>lsGet(LS_BADGES,[]));            // unlocked badge ids
  const [showBackgroundShop,setShowBackgroundShop]=useState(false);
  const [showBadges,setShowBadges]=useState(false);
  const [showMenu,setShowMenu]=useState(false);       // header overflow menu
  const [showSessions,setShowSessions]=useState(false); // my-sessions self-edit panel
  const [showAccount,setShowAccount]=useState(false); // account panel
  const [showSoundSettings,setShowSoundSettings]=useState(false);
  const [showNotificationSettings,setShowNotificationSettings]=useState(false);
  const [showCharacterEditor,setShowCharacterEditor]=useState(false);
  const [characterAvatar,setCharacterAvatar]=useState(()=>normalizeCharacter(lsGet("lumora_character_avatar_draft",DEFAULT_CHARACTER)));
  const [soundPreferences,setSoundPreferences]=useState(()=>normalizeSoundPreferences());
  useEffect(()=>{
    const next=normalizeSoundPreferences(user?lsGet(`lumora_sounds_${user}`,{}):{enabled:false});
    setSoundPreferences(next);soundEffects.configure(next);
    return()=>soundEffects.stop();
  },[user]);
  useEffect(()=>{
    const unlock=()=>soundEffects.unlock();
    window.addEventListener('pointerdown',unlock);window.addEventListener('keydown',unlock);
    return()=>{window.removeEventListener('pointerdown',unlock);window.removeEventListener('keydown',unlock);};
  },[]);
  const saveSoundPreferences=async value=>{
    const next=normalizeSoundPreferences(value);
    setSoundPreferences(next);soundEffects.configure(next);lsSet(`lumora_sounds_${user}`,next);
    return await withTimeout(fbSavePrefs(user,{soundEffects:next}),10000,'Sound settings sync timed out.');
  };
  const saveCharacterAvatar=async (value,selectedSkinId)=>{
    const next=normalizeCharacter(value);
    const skinId=ownedSkins.includes(selectedSkinId)&&TREE_SKINS.some(skin=>skin.id===selectedSkinId&&skin.characterImage)?selectedSkinId:'lumora-scholar-'+next.model;
    const saved=await withTimeout(fbSavePrefs(user,{characterAvatar:next,activeSkin:skinId}),10000,'Saving your character is taking too long. Please try again.');
    if(!saved)throw new Error('Could not save your character. Please check your connection and try again.');
    setCharacterAvatar(next);setActiveSkin(skinId);lsSetR(LS_SKIN,skinId);lsSet('lumora_character_avatar_'+user,next);lsRemove('lumora_character_avatar_draft');setShowCharacterEditor(false);
  };
  const [profileSelection,setProfileSelection]=useState(null);
  const openStudyProfile=useCallback((username,sharedStats=null)=>{
    setProfileSelection({username,sharedStats});
  },[]);
  const [showPrivacyData,setShowPrivacyData]=useState(false);
  const [showFeedback,setShowFeedback]=useState(false);
  useEffect(()=>setShowFeedback(false),[user]);
  const [privacyFromMenu,setPrivacyFromMenu]=useState(false);
  const [needsOnboardingAge,setNeedsOnboardingAge]=useState(false);
  const [privacyPrefs,setPrivacyPrefs]=useState({sharePresence:false});
  const [accountFromMenu,setAccountFromMenu]=useState(false);
  const [menuAccountExpanded,setMenuAccountExpanded]=useState(false);
  const [sessionsFromMenu,setSessionsFromMenu]=useState(false);
  const [showAdmin,setShowAdmin]=useState(false);     // admin console
  const [adminFromMenu,setAdminFromMenu]=useState(false);
  const [cameFromMenu,setCameFromMenu]=useState(false); // did tree shop open via menu?
  const prefsLoadedRef = useRef(false);
  const [prefsReady,setPrefsReady]=useState(false);
  const rewardCheckedWeekRef = useRef("");
  const rewardClaimBusyRef = useRef(false);
  const recoveredRef = useRef(false);
  const pomodoroRef=useRef(pomodoro);
  const pomodoroTransitionRef=useRef(false);
  const pomodoroBoundaryRef=useRef(()=>{});
  const activeTaskRef=useRef(null);
  const subjectSegmentMarkersRef=useRef([]);
  const queuedToastRef=useRef("");
  const finishingSessionRef=useRef(false);

  useEffect(()=>{pomodoroRef.current=pomodoro;},[pomodoro]);
  useEffect(()=>{
    // Let the new Melbourne week independently run its recap and podium-claim
    // checks even when this tab stayed open across Monday's 04:00 reset.

    rewardCheckedWeekRef.current="";
  },[studyWeekKey]);
  const renderedBackgroundId=normalizeBackgroundId(previewBackgroundId||activeBackground);
  const renderedBackgroundAppearance=useMemo(
    ()=>getBackgroundAppearance(renderedBackgroundId,theme),
    [renderedBackgroundId,theme],
  );
  const appBackgroundStyle={
    ...S.app,
    "--sg-shell-surface":renderedBackgroundAppearance.shellSurface,
    "--sg-focus-surface":renderedBackgroundAppearance.focusSurface,
    "--sg-theme-accent":renderedBackgroundAppearance.uiAccent,
    "--sg-theme-accent-soft":renderedBackgroundAppearance.uiAccentSoft,
    "--sg-shell-border":renderedBackgroundAppearance.uiAccentSoft,
    background:"var(--sg-shell-surface)",
  };

  // Firebase Auth is the identity source of truth. The cached username is only
  // a fast hint, and is accepted after its username document matches the uid.
  useEffect(()=>{
    let active=true;
    let authRevision=0;
    const unsubscribe=onAuthStateChanged(auth,async firebaseUser=>{
      const revision=++authRevision;
      if(!active)return;
      setSignOutRequest(request=>request?.uid===firebaseUser?.uid?request:null);
      notifications.clearForAccount(firebaseUser?.uid, !firebaseUser);
      scopeStudyTimer(firebaseUser?.uid || "");
      if(sessionOwnerRef.current&&sessionOwnerRef.current!==firebaseUser?.uid)parkActiveSession();
      verifiedStudy.current=null;setOfflineStudy(false);setQueueRows([]);
      if(!firebaseUser){
        // During a redirect Firebase briefly reports no current user before
        // getRedirectResult restores it. Keep the loading gate closed so the
        // login/onboarding screens cannot flash or win that race.
        if(!isIOSWebView&&localStorage.getItem("lumora_social_redirect_pending"))return;
        setUser(null);setRedirectSocialUser(null);setNeedsOnboardingAge(false);setAccountHydrationError("");setAuthReady(true);return;
      }
      setAuthReady(false);
      setNeedsOnboardingAge(false);
      setRedirectSocialUser(null);
      try{
        const account=await accountRequest(firebaseUser,"status");
        if(!active||revision!==authRevision||auth.currentUser?.uid!==firebaseUser.uid)return;
        if(isIOSWebView&&(!account.eligible||!account.username))lsRemove(studyProfileKey(firebaseUser.uid));
        if(!account.eligible){
          notifications.clearForAccount(null, true);
          scopeStudyTimer("");
          setUser(null);setNeedsOnboardingAge(true);setAccountHydrationError("");return;
        }
        if(account.username){
          const canonical=canonUsername(account.username);
          verifiedStudy.current={uid:firebaseUser.uid,username:canonical};
          lsSetR(LS_USER,canonical);setUser(canonical);
          setAccountHydrationError("");
          // A previously authenticated account has already passed first-run
          // onboarding, even when this browser has no local completion flag.
          lsSetR(LS_ONBOARDING_COMPLETE,"1");
          if(!onboardingReplayRef.current)setOnboardingStep(0);
        }else{
          notifications.clearForAccount(null, true);
          scopeStudyTimer("");
          setUser(null);
          setAccountHydrationError("");
          setRedirectSocialUser(firebaseUser);
          if(!onboardingStepRef.current)setOnboardingStep(0);
        }
      }catch(error){
        console.error("Lumora account hydration error:",error);
        if(active&&revision===authRevision&&auth.currentUser?.uid===firebaseUser.uid){
          setUser(null);
          setRedirectSocialUser(null);
          setRedirectAuthError("");
          if([401,403,404].includes(error.status)){
            if(isIOSWebView)lsRemove(studyProfileKey(firebaseUser.uid));
            notifications.clearForAccount(null, true);
            scopeStudyTimer("");
          }
          const cached=isIOSWebView&&!error.accountResponse&&(!navigator.onLine||error.transportFailure||error.code==="auth/network-request-failed")&&lsGet(studyProfileKey(firebaseUser.uid),null);
          if(verifiedProfile(cached,firebaseUser.uid)){
            setOfflineStudy(true);setUser(cached.username);setSubjects(cached.subjects);setSubject(cached.subject);
            setDuration(cached.duration);setMode(cached.mode);setTimerStyle(cached.timerStyle);
            setPomodoro(createPomodoroState(cached.pomodoro));setPrefsReady(true);setOnboardingStep(0);return;
          }
          setAccountHydrationError(error.message || "Lumora could not check your account. Please retry.");
          setOnboardingStep(0);
        }
      }finally{
        if(active&&revision===authRevision)setAuthReady(true);
      }
    });
    return ()=>{active=false;unsubscribe();};
  },[authHydrationAttempt]);

  // Match the document and status bar to the surface currently in view.
  useLayoutEffect(()=>{
    const accountSurface=!authReady||needsOnboardingAge||onboardingStep>=8||(!user&&!onboardingStep)||(!prefsReady&&!onboardingStep);
    const pageBackground=accountSurface?"#faf7fc":onboardingStep?"#fff":shade(renderedBackgroundAppearance.baseColor,.68);
    document.documentElement.setAttribute("data-theme", "light");
    document.documentElement.style.backgroundColor=pageBackground;
    document.body.style.backgroundColor=pageBackground;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",pageBackground);
  },[authReady,needsOnboardingAge,prefsReady,renderedBackgroundAppearance,user,onboardingStep]);

  useEffect(()=>{
    const media=window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if(!media)return;
    const sync=()=>setPrefersReducedMotion(media.matches);
    sync();
    media.addEventListener?.("change",sync);
    return()=>media.removeEventListener?.("change",sync);
  },[]);
  const animationsDisabled=shouldDisableAnimations(animationMode,prefersReducedMotion);
  const onboardingMotionDisabled=animationsDisabled||prefersReducedMotion;
  const onboardingMotion=useOnboardingMotion({step:onboardingStep,setStep:setOnboardingStep,disabled:onboardingMotionDisabled,identity:user,ready:authReady});
  useEffect(()=>{
    const root=document.documentElement;
    root.setAttribute("data-animation-mode",animationMode);
    root.setAttribute("data-animation-disabled",animationsDisabled?"true":"false");
    const syncSvg=scope=>{
      const svgs=[];
      if(scope?.matches?.(".sg-shell svg"))svgs.push(scope);
      scope?.querySelectorAll?.(".sg-shell svg").forEach(svg=>svgs.push(svg));
      svgs.forEach(svg=>{
        try{
          if(animationsDisabled)svg.pauseAnimations?.();
          else svg.unpauseAnimations?.();
        }catch{/* Older SVG implementations do not expose SMIL controls. */}
      });
    };
    syncSvg(document);
    const observer=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(syncSvg)));
    observer.observe(document.body,{childList:true,subtree:true});
    return()=>observer.disconnect();
  },[animationMode,animationsDisabled]);
  const changeAnimationMode=nextRaw=>{
    const next=normalizeAnimationMode(nextRaw);
    setAnimationMode(next);lsSetR(LS_ANIMATION_MODE,next);
    if(user)fbSavePrefs(user,{animationMode:next});
  };

  useEffect(()=>{
    let active=true;
    setAdminRoleVerified(false);
    if(!user||!isAdminConsoleUsername(user,ADMIN_USERS))return()=>{active=false;};
    const firebaseUser=auth.currentUser;
    if(!firebaseUser)return()=>{active=false;};
    getDoc(doc(db,"roles",firebaseUser.uid)).then(snapshot=>{
      if(active)setAdminRoleVerified(snapshot.exists()&&snapshot.data()?.admin===true);
    }).catch(error=>{
      console.warn("Lumora admin role check failed:",error?.code||error?.message||error);
      if(active)setAdminRoleVerified(false);
    });
    return()=>{active=false;};
  },[user]);

  // Equipping in another tab updates this tab immediately. Firestore remains
  // authoritative on login/reload; localStorage is only the fast same-device
  // cache and account-scoped keys prevent one account leaking into another.
  useEffect(()=>{
    if(!user)return;
    const activeKey=backgroundCacheKey(user);
    const ownedKey=ownedBackgroundsCacheKey(user);
    const sync=event=>{
      if(event.key===ownedKey){
        const nextOwned=normalizeOwnedBackgrounds(lsGet(ownedKey,[DEFAULT_BACKGROUND_ID]));
        setOwnedBackgrounds(nextOwned);
        setActiveBackground(current=>canEquipBackground(current,nextOwned)?current:DEFAULT_BACKGROUND_ID);
      }
      if(event.key===activeKey){
        const next=normalizeBackgroundId(event.newValue||DEFAULT_BACKGROUND_ID);
        const latestOwned=normalizeOwnedBackgrounds(lsGet(ownedKey,ownedBackgrounds));
        setActiveBackground(canEquipBackground(next,latestOwned)?next:DEFAULT_BACKGROUND_ID);
      }
    };
    window.addEventListener("storage",sync);
    return()=>window.removeEventListener("storage",sync);
  },[user,ownedBackgrounds]);

  // One filtered listener keeps accepted friends and requests current without
  // polling the entire user base. Firestore evaluates every returned document
  // against the signed-in Firebase UID.
  useEffect(()=>{
    const currentUid=auth.currentUser?.uid;
    if(!user||!prefsReady||!currentUid){setFriendNetwork({friends:[],incoming:[],outgoing:[],loading:!!user,error:""});return;}
    const connections=query(collection(db,"friend_connections"),
      or(where("requesterUid","==",currentUid),where("recipientUid","==",currentUid)));
    return onSnapshot(connections,snapshot=>{
      const next=friendNetworkFromConnections(snapshot.docs.map(item=>({id:item.id,...item.data()})),currentUid);
      setFriendNetwork({...next,loading:false,error:""});
    },error=>{
      console.error("Friend network load error:",error);
      setFriendNetwork(current=>({...current,loading:false,error:{code:error?.code||"",message:error?.message||""}}));
    });
  },[user,prefsReady,friendNetworkAttempt]);

  // Clear only presence this tab published. The opt-in rule controls visibility.
  const publishedPresence=useRef(null);
  const clearPublishedPresence=useCallback(username=>{
    if(publishedPresence.current!==username)return;
    publishedPresence.current=null;
    void fbClearPresence(username);
  },[]);

  // Publish online, studying or paused while the signed-in tab is open.
  useEffect(()=>{
    // Wait for the account's cloud preferences before publishing a subject.
    // Otherwise a fast login switch can briefly advertise the previous
    // account's cached subject under the newly logged-in username.
    if(!user || !prefsReady) return;
    if(privacyPrefs.sharePresence!==true){clearPublishedPresence(user);return;}
    const earningFocus=timerStyle!=="pomodoro"||pomodoroRef.current.phase==="focus";
    const publish=()=>{
      const status=running&&paused?"paused":running&&!paused&&earningFocus?"studying":"online";
      publishedPresence.current=user;
      void fbHeartbeat(user,status);
    };
    publish();
    const hb=setInterval(publish,60*1000);
    return()=>clearInterval(hb);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[running,paused,user,prefsReady,timerStyle,pomodoro.phase,privacyPrefs.sharePresence,clearPublishedPresence]);

  // Clear presence if the tab/window closes mid-session
  useEffect(()=>{
    if(!user) return;
    const onUnload = ()=>clearPublishedPresence(user);
    window.addEventListener("pagehide", onUnload);
    return ()=>window.removeEventListener("pagehide", onUnload);
  },[user,clearPublishedPresence]);

  const presenceSubscriptions=useRef(null);
  useEffect(()=>{
    if(!user||!prefsReady){setPresence([]);return;}
    const manager=createPresenceSubscriptions({
      subscribe:(username,onRecord,onError)=>onSnapshot(doc(db,"presence",username),
        snap=>onRecord(snap.exists()?normalizePresenceRecord(snap.data()):null),onError),
      onValue:setPresence,ttl:PRESENCE_TTL,
    });
    presenceSubscriptions.current=manager;
    return()=>{manager.dispose();presenceSubscriptions.current=null;};
  },[user,prefsReady]);
  useEffect(()=>{
    presenceSubscriptions.current?.setContacts(friendNetwork.friends
      .map(contact=>normalizeFriendUsername(contact?.username||contact)).filter(Boolean));
  },[user,prefsReady,friendNetwork.friends]);
  const intervalRef  = useRef(null);
  const nativeSequenceRef = useRef(0);
  const nativeRecoveryPending = useRef(false);
  const nativeClockBusy = useRef(false);
  const nativeEndPending = useRef(false);
  const [nativeClockRevision,setNativeClockRevision]=useState(0);
  const startTimeRef = useRef(null);
  const baseElapsed  = useRef(0);
  const goalChimedRef = useRef(false);  // has the timer-goal chime fired this session?
  const sessionStartRef = useRef(null); // wall-clock start of the current session (for analytics)
  const sessionIdRef = useRef(null);    // stable id makes completion/recovery retries exactly-once
  const sessionOwnerRef = useRef(null);
  const startingSessionRef = useRef(false);
  const pauseCountRef   = useRef(0);    // how many times paused this session (focus signal)
  const tabIdRef = useRef(genTabId());  // this browser tab's own identity — stable for the tab's lifetime
  const [otherTabActive, setOtherTabActive] = useState(false); // is a session genuinely running in ANOTHER tab right now?
  const verifyStudyAccount=async(uid,username)=>{
    if(!uid||auth.currentUser?.uid!==uid)return false;
    if(verifiedStudy.current?.uid===uid&&verifiedStudy.current?.username===username)return true;
    const saved=isIOSWebView?lsGet(studyProfileKey(uid),null):null;
    if(offlineStudy&&verifiedProfile(saved,uid)&&saved.username===username)return true;
    const identity=auth.currentUser;
    try{
      const account=await accountRequest(identity,"status");
      if(auth.currentUser?.uid!==uid||!account.eligible||canonUsername(account.username)!==username)return false;
      verifiedStudy.current={uid,username};
      return true;
    }catch{return false;}
  };
  const parkActiveSession=()=>{
    const owner=sessionOwnerRef.current,id=sessionIdRef.current;
    if(!owner||!id)return Promise.resolve();
    const saved=activeStudyStorage.read(owner,verifiedStudy.current?.username);
    const now=Date.now();
    let pending=Promise.resolve();
    if(saved?.sessionId===id&&saved.tabId===tabIdRef.current&&!saved.finalizing){
      const base=baseElapsed.current+(startTimeRef.current?Math.max(0,Math.floor((now-startTimeRef.current)/1000)):0);
      pending=activeStudyStorage.persist({...saved,startTs:null,base,paused:true,hb:now-TAB_STALE_MS}).catch(error=>console.error("Could not pause the previous active session",error));
    }
    clearInterval(intervalRef.current);startTimeRef.current=null;sessionStartRef.current=null;sessionIdRef.current=null;sessionOwnerRef.current=null;activeTaskRef.current=null;
    baseElapsed.current=0;setRunning(false);setPaused(false);setElapsed(0);recoveredRef.current=false;
    return pending;
  };

  // Play a gentle chime + (if allowed) a system notification when the timer
  // hits its goal — then the session keeps counting into overtime.
  const notifyGoalReached = useCallback(() => {
    soundEffects.play('studyCompleted');
    try {
      if(!nativeNotificationsAvailable&&"Notification" in window && Notification.permission === "granted"){
        new Notification("Goal reached!", { icon: emojiAssetUrl("🌱"), body: "Your timer's done — still counting your overtime. End the session whenever you're ready." });
      }
    } catch(e) {}
    showToast("🌟 Goal reached — now in overtime, keep going!");
  }, []);

  const subjectObj=subjects.find(s=>s.id===subject)||subjects[0];
  const loginSkin=TREE_SKINS.find(entry=>entry.id===activeSkin)||TREE_SKINS[0];
  const durationStageIndex=getCharacterStageIndexForSeconds(duration);
  const loginStageImage=getCharacterProgressionImage(loginSkin,durationStageIndex);
  const selectedTask=tasks.find(task=>task.id===selectedTaskId&&!task.completed)||null;

  const cacheTasks=useCallback((next,userKey=user)=>{
    setTasks(previous=>{
      const resolved=typeof next==="function"?next(previous):next;
      if(userKey&&resolved!==previous)lsSet(taskCacheKey(userKey),resolved);
      return resolved;
    });
  },[user]);

  useEffect(()=>{
    if(!user||!prefsReady)return;
    let midnightTimer;
    const rollover=()=>{
      cacheTasks(previous=>{
        const next=previous.map(task=>{
          const resolved=resolveTaskOccurrence(task);
          return resolved.occurrenceDate===task.occurrenceDate&&resolved.completed===task.completed?task:resolved;
        });
        return next.some((task,index)=>task!==previous[index])?next:previous;
      });
      clearTimeout(midnightTimer);
      const now=new Date();
      const tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
      midnightTimer=setTimeout(rollover,Math.max(1,tomorrow-now));
    };
    rollover();
    const timer=setInterval(rollover,30000);
    document.addEventListener("visibilitychange",rollover);
    window.addEventListener("focus",rollover);
    return()=>{clearInterval(timer);clearTimeout(midnightTimer);document.removeEventListener("visibilitychange",rollover);window.removeEventListener("focus",rollover);};
  },[user,prefsReady,cacheTasks]);

  useEffect(()=>{
    if(!user||!prefsReady)return;
    let cancelled=false;
    const cached=lsGet(taskCacheKey(user),[]);
    if(Array.isArray(cached))setTasks(cached.map(item=>normalizeTask(item.id,item)).filter(item=>item.title));
    setTasksLoading(true);setTasksError("");
    fbLoadTasks(user,"").then(result=>{
      if(cancelled)return;
      if(result.ok)cacheTasks(result.tasks,user);
      else setTasksError("Tasks are available from this device, but cloud sync could not connect.");
      setTasksLoading(false);
    });
    return()=>{cancelled=true;};
  },[user,prefsReady,cacheTasks]);

  useEffect(()=>{
    if(selectedTaskId&&!tasksLoading&&!tasks.some(task=>task.id===selectedTaskId&&!task.completed)){
      setSelectedTaskId("");lsSetR(LS_SELECTED_TASK,"");
    }
  },[tasks,tasksLoading,selectedTaskId]);

  const chooseTask=id=>{
    const next=String(id||"");
    setSelectedTaskId(next);lsSetR(LS_SELECTED_TASK,next);
    if(user)fbSavePrefs(user,{selectedTaskId:next});
  };
  const createTask=async input=>{
    const id=newTaskId(),now=Date.now(),owner=auth.currentUser?.uid;
    const optimistic=normalizeTask(id,{...input,completed:false,createdAtMs:now,updatedAtMs:now,order:now});
    if(!optimistic.title)return {ok:false,error:"Add a task title first."};
    cacheTasks(previous=>[...previous,optimistic]);
    const rollback=()=>cacheTasks(previous=>previous.filter(task=>task.id!==id));
    try{
      const result=await fbCreateTask(user,"",id,input);
      if(auth.currentUser?.uid===owner){
        if(result.ok&&result.task)cacheTasks(previous=>previous.map(task=>task.id===id?result.task:task));
        else rollback();
      }
      return result;
    }catch(e){if(auth.currentUser?.uid===owner)rollback();return {ok:false,error:e.message};}
  };
  const updateTask=async(id,patch)=>{
    const current=tasks.find(task=>task.id===id);
    if(!current)return {ok:false,error:"That task no longer exists."};
    const owner=auth.currentUser?.uid;
    const mutation={...patch,expectedOccurrence:patch.expectedOccurrence??current.occurrenceDate};
    let optimistic;
    try{optimistic=applyTaskOccurrencePatch(current,mutation);}
    catch(e){return {ok:false,error:e.message};}
    cacheTasks(previous=>previous.map(task=>task.id===id?optimistic:task));
    if(optimistic.completed&&selectedTaskId===id)chooseTask("");
    const rollback=()=>cacheTasks(previous=>previous.map(task=>task.id===id&&task===optimistic?current:task));
    try{
      const result=await fbUpdateTask(user,"",id,mutation);
      if(auth.currentUser?.uid!==owner)return result;
      if(result.ok&&result.task)cacheTasks(previous=>previous.map(task=>task.id===id&&task===optimistic?result.task:task));
      if(result.ok&&optimistic.completed&&!current.completed)soundEffects.play('taskCompleted');
      if(!result.ok)rollback();
      return result;
    }catch(e){if(auth.currentUser?.uid===owner)rollback();return {ok:false,error:e.message};}
  };
  const deleteTask=async id=>{
    const owner=auth.currentUser?.uid;
    const current=tasks.find(task=>task.id===id);
    cacheTasks(previous=>previous.filter(task=>task.id!==id));
    if(selectedTaskId===id)chooseTask("");
    const rollback=()=>cacheTasks(previous=>current&&!previous.some(task=>task.id===id)?[...previous,current].sort((a,b)=>a.order-b.order):previous);
    try{
      const result=await fbDeleteTask(user,"",id);
      if(!result.ok&&auth.currentUser?.uid===owner)rollback();
      return result;
    }catch(e){if(auth.currentUser?.uid===owner)rollback();return {ok:false,error:e.message};}
  };

  const setPomodoroConfig=patch=>{
    const next=sanitizePomodoroState({...pomodoroRef.current,...patch,phase:"focus",round:1,completedRounds:0,completedFocusSeconds:0,awaitingNext:false});
    setPomodoro(next);pomodoroRef.current=next;lsSet(LS_POMODORO,sanitizePomodoroConfig(next));
    if(user)fbSavePrefs(user,{pomodoroSettings:sanitizePomodoroConfig(next)});
    setElapsed(0);baseElapsed.current=0;
  };
  const chooseTimerStyle=style=>{
    if(running||paused)return;
    const next=style==="pomodoro"?"pomodoro":"standard";
    setTimerStyle(next);lsSetR(LS_TIMER_STYLE,next);
    if(user)fbSavePrefs(user,{timerStyle:next});
    setElapsed(0);baseElapsed.current=0;
  };

  // Wall-clock elapsed — immune to browser tab throttling
  const getTrueElapsed = useCallback(() => {
    if (!startTimeRef.current) return baseElapsed.current;
    const seconds=baseElapsed.current + Math.floor((Date.now() - startTimeRef.current) / 1000);
    return timerStyle==="pomodoro"?seconds:Math.min(STANDARD_MAX_SESSION_SECONDS,seconds);
  }, [timerStyle]);

  const activeSnapshot=useCallback((patch={})=>{
    const task=activeTaskRef.current;
    return {
      subject,mode,duration,startTs:startTimeRef.current,sessionStartTs:sessionStartRef.current,
      base:baseElapsed.current,paused:!!paused,pauseCount:pauseCountRef.current,nativeSequence:nativeSequenceRef.current,...sessionLook.current,
      subjectSegmentMarkers:subjectSegmentMarkersRef.current,
      sessionId:sessionIdRef.current,username:canonUsername(user),ownerUid:sessionOwnerRef.current,tabId:tabIdRef.current,hb:Date.now(),
      timerMode:timerStyle,
      ...(timerStyle==="pomodoro"?{pomodoro:sanitizePomodoroState(pomodoroRef.current)}:{}),
      ...(task?{taskId:task.id,taskTitle:task.title,taskOccurrenceDate:task.occurrenceDate||""}:{}),
      ...patch,
    };
  },[subject,mode,duration,paused,activeSkin,user,timerStyle]);

  const persistActiveSnapshot=useCallback(async snapshot=>{
    if(!snapshot.ownerUid||auth.currentUser?.uid!==snapshot.ownerUid)return false;
    try{
      const saved=await activeStudyStorage.persist(snapshot);
      if(!saved&&auth.currentUser?.uid===snapshot.ownerUid&&sessionIdRef.current===snapshot.sessionId&&!finishingSessionRef.current){
        clearInterval(intervalRef.current);startTimeRef.current=null;sessionStartRef.current=null;sessionIdRef.current=null;sessionOwnerRef.current=null;
        setRunning(false);setPaused(false);setElapsed(0);
        showToastRef.current?.("This session is now being recovered in another tab.",true);
      }
      return saved;
    }catch(error){
      console.error("Could not update the local timer",error);
      return false;
    }
  },[]);

  const applyCurrentTimerCommands=useCallback(async commands=>{
    if(!commands.length||!sessionIdRef.current||finishingSessionRef.current)return;
    const before=activeSnapshot({paused:!startTimeRef.current});
    const next=applyStudyTimerCommands(before,commands);
    if(next===before)return;
    // Persist first so relaunching during acknowledgement cannot replay a pause twice.
    if(!await persistActiveSnapshot(next)||auth.currentUser?.uid!==next.ownerUid||sessionIdRef.current!==next.sessionId)return;
    nativeSequenceRef.current=next.nativeSequence;
    pauseCountRef.current=next.pauseCount;
    baseElapsed.current=next.base;
    startTimeRef.current=next.startTs;
    if(next.pomodoro){pomodoroRef.current=next.pomodoro;setPomodoro(next.pomodoro);}
    setPaused(next.paused);
    setElapsed(getTrueElapsed());
    setNativeClockRevision(revision=>revision+1);
  },[activeSnapshot,getTrueElapsed,persistActiveSnapshot]);

  const pullNativeClock=useCallback(async (hide=false)=>{
    const owner=auth.currentUser?.uid;
    const sessionId=sessionIdRef.current;
    if(!nativeNotificationsAvailable||!owner||!sessionId)return;
    const commands=await readStudyTimerCommands(owner,sessionId,{hide});
    if(auth.currentUser?.uid===owner&&sessionIdRef.current===sessionId)await applyCurrentTimerCommands(commands);
  },[applyCurrentTimerCommands]);

  const reconcileClockBoundary=useCallback(async ()=>{
    if(nativeClockBusy.current||pomodoroTransitionRef.current||nativeEndPending.current)return;
    nativeClockBusy.current=true;
    const sessionId=sessionIdRef.current;
    try{
      if(nativeNotificationsAvailable)await pullNativeClock();
      if(!sessionId||sessionIdRef.current!==sessionId||!startTimeRef.current||nativeEndPending.current||
        finishingSessionRef.current||pomodoroTransitionRef.current)return;
      const elapsed=getTrueElapsed();
      if(elapsed<pomodoroPhaseSeconds(pomodoroRef.current))return;
      pomodoroTransitionRef.current=true;
      try{await pomodoroBoundaryRef.current(elapsed);}
      finally{pomodoroTransitionRef.current=false;}
    }finally{nativeClockBusy.current=false;}
  },[getTrueElapsed,pullNativeClock]);

  useEffect(()=>{
    if(running && !paused){
      startTimeRef.current ||= Date.now();
      // Persist so a closed tab doesn't lose the session — tagged with this
      // tab's id + a heartbeat so other tabs can tell it's genuinely live.
      void persistActiveSnapshot(activeSnapshot({startTs:startTimeRef.current,paused:false}));
      let tickCount = 0;
      intervalRef.current = setInterval(()=>{
        if(!startTimeRef.current||nativeEndPending.current)return;
        const e = getTrueElapsed();
        if(timerStyle!=="pomodoro"&&e>=STANDARD_MAX_SESSION_SECONDS){endSession(false);return;}
        if(timerStyle==="pomodoro"&&e>=pomodoroPhaseSeconds(pomodoroRef.current)){
          void reconcileClockBoundary();
        // Standard timer reached its goal: chime ONCE, then keeps overtime.
        }else if(timerStyle!=="pomodoro"&&mode==="timer" && e >= duration && !goalChimedRef.current){
          goalChimedRef.current = true;
          notifyGoalReached();
          setElapsed(e);
        }else{
          setElapsed(e);
        }
        // Refresh the heartbeat every ~4s (not every clock tick — cheap enough
        // that another tab's "is this still running?" check never goes stale
        // by more than TAB_STALE_MS, without hammering localStorage).
        tickCount++;
        if(tickCount % Math.max(1,Math.round(TAB_HEARTBEAT_MS/1000)) === 0){
          void persistActiveSnapshot(activeSnapshot({startTs:startTimeRef.current,paused:false}));
        }
      // The UI only displays whole seconds. A 1s tick halves top-level React
      // work without changing timing accuracy because elapsed is wall-clock
      // based and is recomputed exactly when pausing or ending.
      }, 1000);
    } else {
      clearInterval(intervalRef.current);
      if(paused && startTimeRef.current){
        // freeze base at current true elapsed when pausing
        baseElapsed.current = getTrueElapsed();
        startTimeRef.current = null;
        pauseCountRef.current += 1;   // track pause frequency (a focus signal)
        void persistActiveSnapshot(activeSnapshot({startTs:null,base:baseElapsed.current,paused:true}));
      }
    }
    return () => clearInterval(intervalRef.current);
  },[running,paused,duration,mode,subject,activeSkin,user,timerStyle,pomodoro.phase,pomodoro.round,
    getTrueElapsed,notifyGoalReached,activeSnapshot,reconcileClockBoundary,persistActiveSnapshot]);

  // A paused timer or completed break still owns the cross-tab lock. Keep its
  // heartbeat fresh without updating elapsed time, so another tab cannot start
  // a second session merely because the first session is waiting or paused.
  useEffect(()=>{
    if(!running||!paused)return;
    const heartbeat=()=>void persistActiveSnapshot(activeSnapshot({
      startTs:null,base:baseElapsed.current,paused:true,
    }));
    heartbeat();
    const id=setInterval(heartbeat,TAB_HEARTBEAT_MS);
    return()=>clearInterval(id);
  },[running,paused,activeSnapshot,pomodoro.phase,pomodoro.round,persistActiveSnapshot]);

  // Cross-tab awareness: listen for other tabs changing this account’s snapshot, and
  // also poll for staleness (in case another tab crashed without cleaning up —
  // no 'storage' event fires for that, so we can't rely on events alone).
  useEffect(()=>{
    const check = () => {
      const active = activeStudyStorage.read(auth.currentUser?.uid,user);
      setOtherTabActive(isLiveElsewhere(active, tabIdRef.current));
    };
    check();
    const onStorage = (e) => { if(e.key===activeStudyKey(auth.currentUser?.uid) || e.key===LEGACY_ACTIVE_STUDY_KEY || e.key===null) check(); };
    window.addEventListener("storage", onStorage);
    const poll = setInterval(check, 3000);
    return () => { window.removeEventListener("storage", onStorage); clearInterval(poll); };
  },[user]);

  // Read durable native actions before processing elapsed phases after unlock.
  useEffect(()=>{
    let active=true;
    const catchUp=async nativeActive=>{
      if(!nativeActive&&document.hidden)return;
      if(nativeNotificationsAvailable)await pullNativeClock();
      if(!active||!running||!startTimeRef.current||nativeEndPending.current)return;
      const elapsed=getTrueElapsed();
      if(timerStyle!=="pomodoro"&&elapsed>=STANDARD_MAX_SESSION_SECONDS){endSession(false);return;}
      if(timerStyle==="pomodoro"&&elapsed>=pomodoroPhaseSeconds(pomodoroRef.current)){
        void reconcileClockBoundary();
      }else{
        if(timerStyle!=="pomodoro"&&mode==="timer"&&elapsed>=duration&&!goalChimedRef.current){
          goalChimedRef.current=true;
          notifyGoalReached();
        }
        setElapsed(elapsed);
      }
    };
    const visible=()=>{void catchUp(false);};
    document.addEventListener("visibilitychange",visible);
    window.addEventListener("focus",visible);
    window.addEventListener("pageshow",visible);
    const handle=nativeNotificationsAvailable
      ? NativeApp.addListener("appStateChange",({isActive})=>{if(isActive)void catchUp(true);})
      : null;
    const actionHandle=onStudyTimerAction(visible);
    return ()=>{
      active=false;
      for(const listener of [handle,actionHandle])void listener?.then(value=>value.remove()).catch(()=>{});
      document.removeEventListener("visibilitychange",visible);
      window.removeEventListener("focus",visible);
      window.removeEventListener("pageshow",visible);
    };
  },[running,duration,mode,timerStyle,pullNativeClock,getTrueElapsed,notifyGoalReached,reconcileClockBoundary]);

  // Live countdown/stopwatch in the browser TAB TITLE — keeps ticking even
  // when you switch to another tab. Uses the wall clock + a self-correcting
  // timeout so it stays accurate despite background-tab throttling.
  useEffect(()=>{
    const BASE = "Lumora";
    if(!(running || paused)){ document.title = BASE; return; }
    let timeoutId;
    const tick = () => {
      const e = paused ? baseElapsed.current : getTrueElapsed();
      const pomo=timerStyle==="pomodoro";
      const phaseLimit=pomo?pomodoroPhaseSeconds(pomodoroRef.current):duration;
      const over = !pomo&&mode==="timer" && e > duration;
      const shown = pomo?Math.max(phaseLimit-e,0):(mode==="timer" ? (over ? e - duration : duration - e) : e);
      const icon = paused ? "⏸" : pomo?(pomodoroRef.current.phase==="break"?"☕":"🍅"):over ? "🌟" : (mode==="timer" ? "⏳" : "⏱");
      const sign = over ? "+" : "";
      const label=pomo&&pomodoroRef.current.phase==="break"?"Break":subjectObj?.label||"Focus";
      document.title = `${icon} ${sign}${fmt(shown)} · ${label}`;
      // align the next update to the next whole second to avoid drift
      const delay = paused ? 1000 : 1000 - ((Date.now() - (startTimeRef.current||Date.now())) % 1000);
      timeoutId = setTimeout(tick, delay);
    };
    tick();
    return () => { clearTimeout(timeoutId); document.title = BASE; };
  // subjectObj/elapsed intentionally excluded; tick reads fresh values via refs
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[running, paused, mode, duration, subject, timerStyle,pomodoro.phase,pomodoro.round]);

  const finishSession=async(secs,finishMeta={})=>{
    if(finishingSessionRef.current)return;
    finishingSessionRef.current=true;
    try{
    const completedPomo=sanitizePomodoroState(finishMeta.pomodoro||pomodoroRef.current);
    const completedTask=finishMeta.task||activeTaskRef.current;
    const completedTimerMode=finishMeta.timerMode||timerStyle;
    // Freeze the exact completed duration, but keep the snapshot until the
    // Firestore transaction succeeds. If the network drops, a reload can retry
    // the same session instead of silently losing it (or counting extra time).
    const endedAt=finishMeta.endTs||Date.now();
    const completedSessionId=sessionIdRef.current;
    const completedOwner=sessionOwnerRef.current;
    if(!completedOwner||auth.currentUser?.uid!==completedOwner)return;
    const frozen=activeSnapshot({
        startTs:null,base:completedTimerMode==="pomodoro"?0:secs,paused:true,
        timerMode:completedTimerMode,
        finalizing:true,endTs:endedAt,
        ...(completedTimerMode==="pomodoro"?{
          pomodoro:completedPomo,finalizing:true,finalFocusSeconds:secs,
        }:{}),
        hb:Date.now(),
      });
    if(!await persistActiveSnapshot(frozen)||auth.currentUser?.uid!==completedOwner||sessionIdRef.current!==completedSessionId)throw new Error("Unable to preserve this session");
    const coinsEarned=Math.floor(secs/60)*COINS_PER_MIN;

    const subj=subjects.find(s=>s.id===subject)||subjects[0];
    const completedStartTs=sessionStartRef.current||(endedAt-secs*1000);
    const firstToday=todaySecs===0&&summarize(cleanSessions([{ts:completedStartTs,endTs:endedAt,secs,subject}],endedAt),startOfStudyDay(endedAt),endedAt+1).secs>0;
    setLoading(true);
    const saveResult=await fbSaveSession(user,subject,secs,sessionLook.current.skin,{
      avatar:sessionLook.current.avatar,
      sessionId:sessionIdRef.current, ownerUid:completedOwner,
      startTs: completedStartTs,
      endTs: endedAt,
      pauses: pauseCountRef.current,
      goalSecs: completedTimerMode==="pomodoro" ? completedPomo.focusLengthMinutes*60 : mode==="timer" ? duration : 0,
      mode:completedTimerMode==="pomodoro"?"timer":mode,
      timerMode:completedTimerMode,
      ...getCompletedCharacterStageMeta(sessionLook.current.skin,secs),
      subjectSegments:completedSubjectSegments(secs),
      ...(completedTimerMode==="pomodoro"?{
        completedRounds:completedPomo.completedRounds,
        plannedRounds:completedPomo.plannedRounds,
        focusLengthMinutes:completedPomo.focusLengthMinutes,
        breakLengthMinutes:completedPomo.breakLengthMinutes,
      }:{}),
      ...(completedTask?{taskId:completedTask.id,taskTitle:completedTask.title}:{}),
    },coinsEarned);
    if(!saveResult?.ok)throw new Error("Unable to store study session");
    if(nativeNotificationsAvailable&&completedOwner&&auth.currentUser?.uid===completedOwner){
      const key=`lumora.notifications.studyDates:${completedOwner}`;
      const dates=lsGet(key,[]);
      const focusedDays=studyDayTotals([{ts:completedStartTs,endTs:endedAt,secs}]).keys();
      lsSet(key,[...new Set([...dates,...focusedDays])].sort().slice(-7));
      void notifications.refresh();
      if(finishMeta.manual&&!saveResult.alreadySaved){
        void notifications.notifyCompletion(completedOwner,completedSessionId);
      }
    }
    await activeStudyStorage.clear(completedOwner,user,completedSessionId,tabIdRef.current);
    if(sessionIdRef.current===completedSessionId&&sessionOwnerRef.current===completedOwner){
      sessionIdRef.current=null;sessionOwnerRef.current=null;sessionStartRef.current=null;activeTaskRef.current=null;
    }
    if(auth.currentUser?.uid===saveResult.uid){
      setShowComplete({secs,coinsEarned:0,pendingId:saveResult.id,adSessionId:null,subjectObj:subj,
        timerMode:completedTimerMode,pomodoro:completedTimerMode==="pomodoro"?completedPomo:null,task:completedTask,firstToday});
    }
    window.dispatchEvent(new Event("lumora-study-queued"));
    }catch(e){
      console.error("Session finalization failed:",e);
      showToast("Local save failed. Reopen Lumora to retry your preserved session.",true);
    }finally{
      finishingSessionRef.current=false;
      setLoading(false);
    }
  };

  const cuePomodoroBoundary=useCallback((message)=>{
    if(pomodoroRef.current.intervalCues){
      try{navigator.vibrate?.(70);}catch{}
    }
    try{
      if(!nativeNotificationsAvailable&&"Notification" in window&&Notification.permission==="granted"){
        new Notification("Lumora",{body:message});
      }
    }catch{}
    showToast(message,true);
  },[]);

  const handlePomodoroBoundary=useCallback(async phaseElapsed=>{
    const result=advancePomodoroClock(pomodoroRef.current,phaseElapsed);
    const previous=pomodoroRef.current;
    pomodoroRef.current=result.state;setPomodoro(result.state);
    if(result.finished){
      soundEffects.play('studyCompleted');goalChimedRef.current=true;
      cuePomodoroBoundary("All focus rounds complete.");
      clearInterval(intervalRef.current);
      startTimeRef.current=null;baseElapsed.current=0;setElapsed(0);setRunning(false);setPaused(false);
      setShortEndRequested(false);
      await finishSession(result.state.completedFocusSeconds,{timerMode:"pomodoro",pomodoro:result.state,endTs:Date.now()-(result.overshootSeconds||0)*1000});
      return;
    }
    const crossedFocus=previous.phase==="focus"||result.state.completedRounds>previous.completedRounds;
    if(result.state.awaitingNext){
      soundEffects.play('breakEnded');
      cuePomodoroBoundary("Break complete — start the next round when you’re ready.");
      startTimeRef.current=null;baseElapsed.current=result.elapsed;setElapsed(result.elapsed);setPaused(true);
      await persistActiveSnapshot(activeSnapshot({
        startTs:null,base:result.elapsed,paused:true,timerMode:"pomodoro",pomodoro:result.state,
      }));
    }else{
      soundEffects.play(crossedFocus?'breakStarted':'breakEnded');
      cuePomodoroBoundary(crossedFocus?"Focus complete — take a short break.":"Break complete — the next focus round has started.");
      baseElapsed.current=result.elapsed;
      startTimeRef.current=Date.now();
      setElapsed(result.elapsed);setPaused(false);setRunning(true);
      await persistActiveSnapshot(activeSnapshot({
        startTs:startTimeRef.current,base:result.elapsed,paused:false,timerMode:"pomodoro",pomodoro:result.state,
      }));
    }
  },[cuePomodoroBoundary,activeSnapshot,persistActiveSnapshot]);
  pomodoroBoundaryRef.current=handlePomodoroBoundary;

  // Recover a session that was lost when the tab was closed mid-focus.
  // Saves valid elapsed standard focus and restores an unfinished Pomodoro plan.
  useEffect(()=>{
    if(!user || !prefsReady || recoveredRef.current) return;
    let cancelled=false;
    (async()=>{
      const recoveryUid=auth.currentUser?.uid;
      if(!recoveryUid)return;
      nativeRecoveryPending.current=true;
      try{
        if(activeStudyStorage.read(recoveryUid,user)&&!await verifyStudyAccount(recoveryUid,user))return;
        if(cancelled||auth.currentUser?.uid!==recoveryUid)return;
        const claim=await activeStudyStorage.claimRecovery(recoveryUid,user,tabIdRef.current,`session_${genTabId()}`);
        if(cancelled||auth.currentUser?.uid!==recoveryUid)return;
        if(claim.status==="busy")return;
        recoveredRef.current=true;
        if(claim.status==="empty")return;
        let a=claim.active;
        nativeRecoveryPending.current=true;
        if(nativeNotificationsAvailable && a.sessionId){
          const owner=auth.currentUser?.uid;
          const commands=await readStudyTimerCommands(owner,a.sessionId);
          if(cancelled||owner!==auth.currentUser?.uid)return;
          a=applyStudyTimerCommands(a,commands);
          if(!await activeStudyStorage.persist(a))return;
        }
        nativeSequenceRef.current=a.nativeSequence||0;
        pauseCountRef.current=a.pauseCount||0;
        sessionLook.current={skin:a.skin,...(a.skin===STUDIO?{avatar:snapshotOf(a.avatar)}:{})};
        if(a.timerMode==="pomodoro"||a.pomodoro){
          const restored=sanitizePomodoroState(a.pomodoro||{});
          const fullPlanSeconds=(restored.focusLengthMinutes*restored.plannedRounds+
            restored.breakLengthMinutes*Math.max(0,restored.plannedRounds-1))*60;
          const phaseElapsed=a.finalizing?0:getRecoverableSeconds(a,Date.now(),Math.min(48*3600,fullPlanSeconds+3600));
          const advanced=a.finalizing
            ? {state:restored,elapsed:0,finished:true}
            : advancePomodoroClock(restored,phaseElapsed);
          const recoverySessionId=a.sessionId;
          const recoveryEndTs=a.endTs||Date.now()-(advanced.overshootSeconds||0)*1000;
          const recoveredTask=a.taskId?{id:String(a.taskId),title:cleanTaskTitle(a.taskTitle),occurrenceDate:a.taskOccurrenceDate||""}:null;
          if(a.finalizing||advanced.finished){
            const secs=Math.max(0,Math.trunc(Number(a.finalFocusSeconds)||advanced.state.completedFocusSeconds));
            if(!canSaveSession(secs)){await activeStudyStorage.clear(recoveryUid,user,a.sessionId,tabIdRef.current);return;}
            const coinsEarned=Math.floor(secs/60)*COINS_PER_MIN;
            if(!await activeStudyStorage.persist({...a,
              username:canonUsername(user),startTs:null,base:0,paused:true,
              timerMode:"pomodoro",pomodoro:advanced.state,finalizing:true,finalFocusSeconds:secs,ownerUid:recoveryUid,endTs:recoveryEndTs,sessionStartTs:a.sessionStartTs||recoveryEndTs-secs*1000,
              sessionId:recoverySessionId,tabId:tabIdRef.current,hb:Date.now(),
            }))return;
            const saveResult=await fbSaveSession(user,a.subject,secs,a.skin,{avatar:a.avatar,
              sessionId:recoverySessionId,ownerUid:recoveryUid,startTs:a.sessionStartTs||recoveryEndTs-secs*1000,endTs:recoveryEndTs,
              goalSecs:advanced.state.focusLengthMinutes*60,mode:"timer",timerMode:"pomodoro",pauses:a.pauseCount||0,
              ...getCompletedCharacterStageMeta(a.skin,secs),
              subjectSegments:subjectSegmentsFromMarkers(a.subjectSegmentMarkers,a.subject,secs),
              completedRounds:advanced.state.completedRounds,plannedRounds:advanced.state.plannedRounds,
              focusLengthMinutes:advanced.state.focusLengthMinutes,breakLengthMinutes:advanced.state.breakLengthMinutes,
              ...(recoveredTask?{taskId:recoveredTask.id,taskTitle:recoveredTask.title}:{}),
            },coinsEarned);
            if(!saveResult?.ok){
              const prefs=await fbLoadPrefs(user).catch(()=>null),restoredCoins=typeof prefs?.coins==="number"?prefs.coins:coins;
              if(!cancelled){setCoins(restoredCoins);lsSet(LS_COINS,restoredCoins);showToast("Pomodoro recovery is saved — we’ll retry next time");}
              return;
            }
            await activeStudyStorage.clear(recoveryUid,user,recoverySessionId,tabIdRef.current);
            window.dispatchEvent(new Event("lumora-study-queued"));
            if(!cancelled)showToast(`Recovered ${fmtMins(secs)} of Pomodoro focus · waiting to sync`,true);
            return;
          }
          const shouldPause=!!a.paused||advanced.state.awaitingNext;
          pomodoroRef.current=advanced.state;setPomodoro(advanced.state);
          setTimerStyle("pomodoro");lsSetR(LS_TIMER_STYLE,"pomodoro");
          if(subjects.some(item=>item.id===a.subject)){setSubject(a.subject);lsSetR(LS_SUBJECT,a.subject);}
          // Use the recovered session appearance independently of the equipped skin.
          sessionStartRef.current=a.sessionStartTs||Date.now();
          sessionIdRef.current=recoverySessionId;sessionOwnerRef.current=recoveryUid;
          activeTaskRef.current=recoveredTask;
          subjectSegmentMarkersRef.current=Array.isArray(a.subjectSegmentMarkers)&&a.subjectSegmentMarkers.length
            ? a.subjectSegmentMarkers : [{subject:a.subject,startElapsed:0}];
          baseElapsed.current=advanced.elapsed;startTimeRef.current=null;setElapsed(advanced.elapsed);
          if(!await activeStudyStorage.persist({...a,
            username:canonUsername(user),startTs:shouldPause?null:Date.now(),base:advanced.elapsed,paused:shouldPause,
            timerMode:"pomodoro",pomodoro:advanced.state,sessionId:recoverySessionId,ownerUid:recoveryUid,
            tabId:tabIdRef.current,hb:Date.now(),
          }))return;
          if(cancelled||auth.currentUser?.uid!==recoveryUid)return;
          setPaused(shouldPause);setRunning(true);
          showToast(`Pomodoro restored · ${advanced.state.phase==="break"?"break":`round ${advanced.state.round}`}`);
          return;
        }
        // Standard sessions allow overtime up to the same six-hour server limit.
        const secs=getRecoverableSeconds(a);
        if(canSaveSession(secs)){
          const coinsEarned = Math.floor(secs/60) * COINS_PER_MIN;

          const recoverySessionId=a.sessionId;
          const recoveryEndTs=a.endTs||(!a.paused&&secs===STANDARD_MAX_SESSION_SECONDS&&a.startTs
            ? Math.min(Date.now(),Number(a.startTs)+Math.max(0,STANDARD_MAX_SESSION_SECONDS-(Number(a.base)||0))*1000) : Date.now());
          if(!await activeStudyStorage.persist({...a,
            username:canonUsername(user),startTs:null,base:secs,paused:true,
            sessionStartTs:a.sessionStartTs||recoveryEndTs-secs*1000,ownerUid:recoveryUid,finalizing:true,endTs:recoveryEndTs,
            sessionId:recoverySessionId,tabId:tabIdRef.current,hb:Date.now(),
          }))return;
          const saveResult=await fbSaveSession(user,a.subject,secs,a.skin,{avatar:a.avatar,
            sessionId:recoverySessionId, ownerUid:recoveryUid,
            startTs:a.sessionStartTs||recoveryEndTs-secs*1000,
            endTs:recoveryEndTs,
            goalSecs:a.mode==="timer" ? a.duration||0 : 0,
            mode:a.mode||"timer",timerMode:a.timerMode||"standard",pauses:a.pauseCount||0,
            ...(a.taskId?{taskId:a.taskId,taskTitle:a.taskTitle}:{}),
            ...getCompletedCharacterStageMeta(a.skin,secs),
            subjectSegments:subjectSegmentsFromMarkers(a.subjectSegmentMarkers,a.subject,secs),
          },coinsEarned);
          if(!saveResult?.ok){
            const prefs=await fbLoadPrefs(user).catch(()=>null);
            const restoredCoins=typeof prefs?.coins==="number"?prefs.coins:coins;
            if(!cancelled){setCoins(restoredCoins);lsSet(LS_COINS,restoredCoins);showToast("Recovery is still saved — we'll retry next time");}
            return;
          }
          await activeStudyStorage.clear(recoveryUid,user,recoverySessionId,tabIdRef.current);
          window.dispatchEvent(new Event("lumora-study-queued"));
          if(!cancelled)showToast(`Recovered ${fmtMins(secs)} from your last session · waiting to sync`,true);
        } else await activeStudyStorage.clear(recoveryUid,user,a.sessionId,tabIdRef.current);
      }catch(e){ console.error("Session recovery failed:", e);if(!cancelled)showToast("Recovery could not be stored. Reopen Lumora to retry.",true); }
      finally{nativeRecoveryPending.current=false;setNativeClockRevision(revision=>revision+1);}
    })();
    return ()=>{cancelled=true;};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[user,prefsReady,otherTabActive]);

  const completedSubjectSegments=secs=>{
    return subjectSegmentsFromMarkers(subjectSegmentMarkersRef.current,subject,secs);
  };

  const changeFocusSubject=id=>{
    if(!subjects.some(item=>item.id===id)||id===subject)return;
    const atElapsed=Math.max(0,Math.round(baseElapsed.current));
    const markers=subjectSegmentMarkersRef.current.length
      ? subjectSegmentMarkersRef.current
      : [{subject,startElapsed:0}];
    subjectSegmentMarkersRef.current=[...markers,{subject:id,startElapsed:atElapsed}];
    setSubject(id);lsSetR(LS_SUBJECT,id);
    const active=activeStudyStorage.read(sessionOwnerRef.current,user);
    if(active&&active.tabId===tabIdRef.current&&active.sessionId===sessionIdRef.current){
      void persistActiveSnapshot({...active,subject:id,subjectSegmentMarkers:subjectSegmentMarkersRef.current,
        startTs:null,base:atElapsed,paused:true,hb:Date.now()});
    }
  };

  const startSession=async ()=>{
    if(running||paused||finishingSessionRef.current||startingSessionRef.current||nativeRecoveryPending.current)return;
    if(monetization.isBlocking()){showToast("Wait until the store or ad closes to start studying.");return;}
    const owner=auth.currentUser?.uid;
    if(!owner)return;
    startingSessionRef.current=true;
    const id=`session_${genTabId()}`;
    const look={skin:activeSkin,...(activeSkin===STUDIO?{avatar:snapshotOf(studioData?.look)}:{})};
    const task=selectedTask?{id:selectedTask.id,title:selectedTask.title,occurrenceDate:selectedTask.occurrenceDate}:null;
    const markers=[{subject,startElapsed:0}];
    const fresh=timerStyle==="pomodoro"?createPomodoroState(pomodoroRef.current):null;
    try{
      if(!await verifyStudyAccount(owner,user)){showToast("Could not verify your study account. Reconnect and retry.",true);return;}
      const startedAt=Date.now();
      // Reserve the account slot durably before changing timer state. Two
      // simultaneous Start taps cannot both claim the same study account.
      const reservation=await activeStudyStorage.claimNew(activeSnapshot({
        ...look,avatar:look.avatar,ownerUid:owner,sessionId:id,startTs:startedAt,sessionStartTs:startedAt,
        base:0,paused:false,pauseCount:0,nativeSequence:0,subjectSegmentMarkers:markers,
        ...(fresh?{pomodoro:fresh}:{}),
        taskId:task?.id,taskTitle:task?.title,taskOccurrenceDate:task?.occurrenceDate,
      }));
      if(!reservation.ok){
        if(isLiveElsewhere(reservation.active,tabIdRef.current)){
          setOtherTabActive(true);showToast("Already running in another tab — finish or close that one first.");
        }else showToast("A previous session still needs recovery. Refresh Lumora to retry.",true);
        return;
      }
      if(auth.currentUser?.uid!==owner){
        await activeStudyStorage.clear(owner,user,id,tabIdRef.current);
        return;
      }
      baseElapsed.current=0;startTimeRef.current=startedAt;goalChimedRef.current=false;
      sessionLook.current=look;sessionStartRef.current=startedAt;
      sessionIdRef.current=id;sessionOwnerRef.current=owner;nativeSequenceRef.current=0;pauseCountRef.current=0;
      subjectSegmentMarkersRef.current=markers;activeTaskRef.current=task;
      if(fresh){pomodoroRef.current=fresh;setPomodoro(fresh);}
      setPreviewBackgroundId(null);setShowShop(false);setShowBackgroundShop(false);
      setElapsed(0);setPaused(false);studyBusyRef.current=true;setRunning(true);
      soundEffects.play("studyStarted");
      try{
        if(!nativeNotificationsAvailable&&(mode==="timer"||timerStyle==="pomodoro")&&"Notification" in window&&Notification.permission==="default"){
          Notification.requestPermission();
        }
      }catch{}
    }catch(error){
      console.error("Session reservation failed:",error);
      showToast("Could not safely start a session. Check device storage and retry.",true);
    }finally{startingSessionRef.current=false;}
  };
  const pauseSession=async ()=>{
    const id=sessionIdRef.current;
    if(nativeNotificationsAvailable)await pullNativeClock();
    if(!id||sessionIdRef.current!==id||finishingSessionRef.current||nativeEndPending.current)return;
    const willPause=Boolean(startTimeRef.current);
    if(willPause)soundEffects.play("breakStarted");
    setPaused(willPause);
  };
  const startNextPomodoro=()=>{
    if(timerStyle!=="pomodoro")return;
    const endingBreak=pomodoroRef.current.phase==="break"&&!pomodoroRef.current.awaitingNext;
    const next=startNextPomodoroFocus(pomodoroRef.current);
    pomodoroRef.current=next;setPomodoro(next);
    baseElapsed.current=0;startTimeRef.current=null;setElapsed(0);setPaused(false);setRunning(true);
    soundEffects.play(endingBreak?'breakEnded':'studyStarted');
  };
  const skipPomodoroBreak=()=>{
    if(timerStyle!=="pomodoro"||pomodoroRef.current.phase!=="break")return;
    startNextPomodoro();
    showToast("Break skipped — next focus round started.",true);
  };
  const endSessionFromFocus=async ()=>{
    if(finishingSessionRef.current||nativeEndPending.current||!sessionIdRef.current)return;
    const endingId=sessionIdRef.current;
    if(nativeNotificationsAvailable){
      nativeEndPending.current=true;
      try{await pullNativeClock(true);}
      finally{nativeEndPending.current=false;}
      if(sessionIdRef.current!==endingId||finishingSessionRef.current)return;
    }
    endSession(!startTimeRef.current);
  };
  const endSession=(clockPaused=paused,discardShort=false)=>{
    // A double tap or an automatic Pomodoro completion may already be saving.
    if(finishingSessionRef.current||!sessionIdRef.current)return;
    // Never trust `elapsed` state here — it's only refreshed by the interval
    // tick or a wake-up event, both of which can lag behind a real screen
    // lock/unlock. Recompute from the wall clock at the exact moment the
    // session ends, so a phone that slept through most of the session still
    // gets credited for the time that actually passed.
    const trueElapsed = clockPaused ? baseElapsed.current : getTrueElapsed();
    const cappedEndTs=timerStyle!=="pomodoro"&&trueElapsed>=STANDARD_MAX_SESSION_SECONDS&&!clockPaused&&startTimeRef.current
      ? Math.min(Date.now(),startTimeRef.current+Math.max(0,STANDARD_MAX_SESSION_SECONDS-baseElapsed.current)*1000) : null;
    let creditedElapsed=Math.min(STANDARD_MAX_SESSION_SECONDS,trueElapsed),completedPomo=null;
    if(timerStyle==="pomodoro"){
      const advanced=advancePomodoroClock(pomodoroRef.current,trueElapsed);
      completedPomo=advanced.state;
      creditedElapsed=Math.min(MAX_SESSION_SECONDS,validPomodoroFocusSeconds(advanced.state,advanced.elapsed));
    }
    if(!canSaveSession(creditedElapsed)&&!discardShort){setShortEndRequested({resume:!clockPaused});setPaused(true);return;}
    setShortEndRequested(false);
    if(completedPomo){pomodoroRef.current=completedPomo;setPomodoro(completedPomo);}
    soundEffects.stop();soundEffects.play("studyCompleted");goalChimedRef.current=true;
    clearInterval(intervalRef.current);
    baseElapsed.current=trueElapsed;
    startTimeRef.current=null;
    setElapsed(trueElapsed);
    setRunning(false);setPaused(false);
    if(canSaveSession(creditedElapsed))finishSession(creditedElapsed,{timerMode:timerStyle,pomodoro:completedPomo||pomodoroRef.current,manual:true,endTs:cappedEndTs});
    else{void activeStudyStorage.clear(sessionOwnerRef.current,user,sessionIdRef.current,tabIdRef.current).catch(error=>console.error("Could not discard the local timer",error));sessionIdRef.current=null;sessionOwnerRef.current=null;sessionStartRef.current=null;activeTaskRef.current=null;setElapsed(0);showToast("Session not saved — at least 5 minutes of focus time is required");}
  };

  const showToast=(msg,allowDuringFocus=false)=>{
    if((running||paused)&&!allowDuringFocus){queuedToastRef.current=msg;return;}
    setToast(msg);setTimeout(()=>setToast(null),3000);
  };
  showToastRef.current=showToast;
  useEffect(()=>{
    const reportSaveFailure=()=>showToastRef.current?.("This change could not be saved to your account. Check your connection and try again.",true);
    window.addEventListener("lumora-cloud-save-failed",reportSaveFailure);
    return()=>window.removeEventListener("lumora-cloud-save-failed",reportSaveFailure);
  },[]);
  useEffect(()=>{
    if(!running&&!paused&&queuedToastRef.current){
      const next=queuedToastRef.current;queuedToastRef.current="";
      setToast(next);const id=setTimeout(()=>setToast(null),3000);return()=>clearTimeout(id);
    }
  },[running,paused]);
  // Identity is canonicalized to lowercase HERE — the one place a typed
  // username enters app state — so every downstream read/write (history,
  // prefs, leaderboards) keys off the same value regardless of how the
  // person capitalized it this particular time (autocapitalize on phone
  // keyboards is the classic trigger). Without this single choke point,
  // "Daisy" and "daisy" silently become two different people to Firestore.
  const handleLogin=(u,p)=>{
    const uname=canonUsername(u);
    if(isIOSWebView&&auth.currentUser)setAuthHydrationAttempt(attempt=>attempt+1);
    setAccountHydrationError("");setStudioData(null);setWardrobe([]);
    if(onboardingStep>0&&!onboardingReplayRef.current)onboardingAnswersPendingRef.current=true;
    prefsLoadedRef.current=false;
    recoveredRef.current=false;
    rewardCheckedWeekRef.current="";
    rewardClaimBusyRef.current=false;

    setPreviewBackgroundId(null);
    const cachedOwned=normalizeOwnedBackgrounds(lsGet(ownedBackgroundsCacheKey(uname),[DEFAULT_BACKGROUND_ID]));
    const cachedActive=normalizeBackgroundId(lsRaw(backgroundCacheKey(uname),DEFAULT_BACKGROUND_ID));
    setOwnedBackgrounds(cachedOwned);
    setActiveBackground(canEquipBackground(cachedActive,cachedOwned)?cachedActive:DEFAULT_BACKGROUND_ID);
    setPrefsReady(false);
    setRedirectSocialUser(null);setRedirectAuthError("");
    lsSetR(LS_ONBOARDING_COMPLETE,"1");
    onboardingReplayRef.current=false;
    setOnboardingStep(0);
    lsSetR(LS_USER,uname);setUser(uname);setAuthReady(true);
  };

  // Redirect sign-in must be consumed before the auth-ready gate below.
  // Processing it inside LoginScreen creates a deadlock because that screen is
  // not mounted until Firebase auth initialization has already completed.
  useEffect(()=>{
    if(isIOSWebView)return;
    let active=true;
    const redirectWasPending=Boolean(localStorage.getItem("lumora_social_redirect_pending"));
    fbGetSocialRedirectResult().then(result=>{
      if(!active)return;
      // On ordinary page loads, Firebase's auth observer is the reliable
      // signal that persisted sign-in restoration is complete. Resolving a
      // null redirect result can happen first and must not expose LoginScreen.
      // If a social redirect was pending but produced no result, unblock the
      // screen after that one exceptional path so it cannot remain on splash.
      if(result.noRedirect){if(redirectWasPending&&!auth.currentUser){setRedirectAuthError("Sign-in returned without a session. Please try signing in again and allow the sign-in window to open.");setOnboardingStep(0);setAuthReady(true);}return;}
      if(!result.ok){
        setRedirectAuthError(result.error);
        setOnboardingStep(0);
        setAuthReady(true);
        return;
      }
    });
    return()=>{active=false;};
  // The redirect is consumed once per full page load; caching in
  // fbGetSocialRedirectResult also protects this from React Strict Mode.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  const handleLogout=async()=>{
    const uid=auth.currentUser?.uid;
    await parkActiveSession();
    fbClearPresence(user);
    await firebaseSignOut(auth);
    notifications.clearForAccount(null, true);
    scopeStudyTimer("");
    setOfflineStudy(false);setQueueRows([]);
    if(isIOSWebView&&uid)lsRemove(studyProfileKey(uid));
    verifiedStudy.current=null;
    const backgroundKey=backgroundCacheKey(user);
    const ownedBackgroundKey=ownedBackgroundsCacheKey(user);
    [LS_USER,LS_PASSWORD,LS_SUBJECT,LS_SUBJECTS,LS_COINS,LS_EXAMS,LS_SKIN,
      LS_TARGETS,LS_DECOR,LS_BADGES,LS_GARDEN_LAYOUT,LS_RECAP,
      LS_TIMER_STYLE,LS_POMODORO,LS_SELECTED_TASK,LS_ANIMATION_MODE,
      "studygrove_owned_skins","studygrove_enhancements"].forEach(lsRemove);
    lsRemove(backgroundKey);lsRemove(ownedBackgroundKey);

    clearInterval(intervalRef.current);
    startTimeRef.current=null;baseElapsed.current=0;sessionStartRef.current=null;sessionIdRef.current=null;sessionOwnerRef.current=null;pauseCountRef.current=0;
    prefsLoadedRef.current=false;recoveredRef.current=false;
    rewardCheckedWeekRef.current="";rewardClaimBusyRef.current=false;
    setPrefsReady(false);setUser(null);setRunning(false);setPaused(false);setElapsed(0);setDuration(25*60);
    setTimerStyle("standard");const freshPomo=createPomodoroState({});setPomodoro(freshPomo);pomodoroRef.current=freshPomo;
    closeSubjectDialog();setSubjects(DEFAULT_SUBJECTS);setSubject("math");setCoins(0);setClaimedMilestoneRewards([]);setExams([]);setTargets({});
    setOwnedSkins(["default",...STARTER_SKIN_IDS]);setActiveSkin(DEFAULT_STARTER_SKIN);setStudioData(null);setWardrobe([]);setEnhancements({});
    setAnimationMode("device");setAdminRoleVerified(false);
    setPrivacyPrefs({sharePresence:false});
    setOwnedBackgrounds([DEFAULT_BACKGROUND_ID]);setActiveBackground(DEFAULT_BACKGROUND_ID);setPreviewBackgroundId(null);
    setDecorations([]);setTasks([]);setTasksError("");setTasksLoading(false);setSelectedTaskId("");
    setBadges([]);setHistory(null);setTodaySecs(0);setStreak(0);
    setPresence([]);setFriendNetwork({friends:[],incoming:[],outgoing:[],loading:false,error:""});setOtherTabActive(false);setLoading(false);setTab("timer");
    setShortEndRequested(false);setShowComplete(null);setShowShop(false);setShowBackgroundShop(false);setShowBadges(false);
    setShowSessions(false);setShowAccount(false);setShowPrivacyData(false);setPrivacyFromMenu(false);setShowAdmin(false);setProfileSelection(null);setShowMenu(false);
    setShowSoundSettings(false);setShowNotificationSettings(false);setShowFeedback(false);setShowCharacterEditor(false);setCharacterAvatar(DEFAULT_CHARACTER);soundEffects.stop();setBoardOpenedUser(null);
  };

  const editingSetupStep=useRef(null);
  const navigateOnboarding=nextStep=>{
    nextStep=reviewDestination(editingSetupStep.current,onboardingStep,nextStep);
    onboardingMotion.navigate(nextStep);
  };
  useEffect(()=>{if(!onboardingStep||onboardingStep===7)editingSetupStep.current=null;},[onboardingStep]);
  const handleReplayOnboarding=()=>{
    if(!user)return;
    setOnboardingAnswers({educationStage:"",referralSource:"",studyHours:"",studyGoals:[]});
    setShowMenu(false);
    onboardingReplayRef.current=true;
    navigateOnboarding(1);
  };
  const handleExitOnboarding=()=>{
    if(!user || !onboardingReplayRef.current)return;
    onboardingReplayRef.current=false;
    lsSetR(LS_ONBOARDING_COMPLETE,"1");
    navigateOnboarding(0);
  };
  const changeSubject=id=>{if(running)return;setSubject(id);lsSetR(LS_SUBJECT,id);};
  const saveSubjects=async next=>{
    if(!await fbSavePrefs(user,{subjects:next}))return false;
    setSubjects(next);lsSet(LS_SUBJECTS,next);
    return true;
  };
  const addSubject=async added=>{
    if(!await saveSubjects([...subjects,added]))return false;
    showToast(added.emoji+" "+added.label+" added");
    return true;
  };
  const updateSubject=async updated=>{
    if(!await saveSubjects(subjects.map(item=>item.id===updated.id?updated:item)))return false;
    showToast(updated.emoji+" "+updated.label+" updated");
    return true;
  };
  const removeSubject=async id=>{
    const next=subjects.filter(item=>item.id!==id);
    if(!next.length||!await saveSubjects(next))return false;
    if(subject===id){setSubject(next[0].id);lsSetR(LS_SUBJECT,next[0].id);}
    return true;
  };
  const switchMode=m=>{if(running)return;setMode(m);setElapsed(0);lsSetR(LS_MODE,m);};

  const handleBuySkin=async(id)=>{
    const result=await fbPurchaseSkin(user,id);
    if(typeof result.coinBalance==="number"){setCoins(result.coinBalance);lsSet(LS_COINS,result.coinBalance);}
    if(Array.isArray(result.ownedSkins)){setOwnedSkins(result.ownedSkins);lsSet("studygrove_owned_skins",result.ownedSkins);}
    if(!result.ok)return false;
    setActiveSkin(result.activeSkin);lsSetR(LS_SKIN,result.activeSkin);
    return true;
  };
  const handleEquipSkin=id=>{ if(!ownedSkins.includes(id))return; setActiveSkin(id); lsSetR(LS_SKIN,id); fbSavePrefs(user,{activeSkin:id}); };
  // Permanently upgrade a skin's enhancement tier. Tier lives per-skin on the
  // account, so every existing + future tree of that type renders upgraded.
  const handleEnhanceSkin=async(id)=>{
    const currentTier=enhancements[id]||0;
    const result=await fbUpgradeSkin(user,id,currentTier);
    if(typeof result.coinBalance==="number"){setCoins(result.coinBalance);lsSet(LS_COINS,result.coinBalance);}
    if(result.enhancements){setEnhancements(result.enhancements);lsSet("studygrove_enhancements",result.enhancements);}
    if(!result.ok)return false;
    showToast(`✦ ${result.skin?.name||"Tree"} → ${ENHANCE_TIERS[result.tier-1].name}`);
    return true;
  };
  // Refresh history/streak (and coins, since a self-edit can claw coins back)
  // right after a My Sessions edit, so the rest of the app never shows a
  // number that's out of sync with what was just corrected.
  const handleSessionEdited = (r) => {
    loadHistory();
    if(r && typeof r.newCoinBalance === "number"){ setCoins(r.newCoinBalance); lsSet(LS_COINS, r.newCoinBalance); }
  };
  // Console access needs both a named Lumora admin and roles/{uid}.admin=true.
  // The lightweight test grant is separate and can only update the two named
  // testing accounts' own authenticated preference document.
  const isAdmin = isAdminConsoleUsername(user,ADMIN_USERS)&&adminRoleVerified;
  const canAddTestCoins=adminRoleVerified&&TEST_COIN_USERS.includes(canonUsername(user));
  const addTestCoins=async()=>{
    const result=await fbGrantTestCoins(user,1000);
    if(!result.ok){showToast(result.reason==="forbidden"?"Test coins aren’t enabled for this account":"Couldn’t add test coins");return false;}
    setCoins(result.coinBalance);lsSet(LS_COINS,result.coinBalance);
    showToast(`🪙 +${result.added.toLocaleString()} test coins`);return true;
  };
  const adminSetCoins = async v => {
    const safe=Math.max(0,Math.min(99_999_999,Math.floor(Number(v)||0)));
    const ok=await fbSavePrefs(user,{coins:safe});
    if(!ok){showToast("Couldn’t sync admin coin change");return false;}
    setCoins(safe);lsSet(LS_COINS,safe);showToast(`🛠 Coins set to ${safe}`);return true;
  };
  const adminUnlockAll = async () => {
    const nextSkins=[...new Set([...ownedSkins,...TREE_SKINS.map(s=>s.id)])];
    const nextBackgrounds=normalizeOwnedBackgrounds([...ownedBackgrounds,...BACKGROUND_CATALOGUE.map(item=>item.id)]);
    const ok=await fbSavePrefs(user,{ownedSkins:nextSkins,ownedBackgrounds:nextBackgrounds});
    if(!ok){showToast("Couldn’t sync admin unlocks");return false;}
    setOwnedSkins(nextSkins);lsSet("studygrove_owned_skins",nextSkins);
    setOwnedBackgrounds(nextBackgrounds);lsSet(ownedBackgroundsCacheKey(user),nextBackgrounds);
    showToast("🛠 All test cosmetics unlocked");return true;
  };
  const handleBuyBackground=async id=>{
    const result=await fbPurchaseBackground(user,id);
    if(typeof result.coinBalance==="number"){
      setCoins(result.coinBalance);lsSet(LS_COINS,result.coinBalance);
    }
    if(Array.isArray(result.ownedBackgrounds)){
      const nextOwned=normalizeOwnedBackgrounds(result.ownedBackgrounds);
      setOwnedBackgrounds(nextOwned);
      lsSet(ownedBackgroundsCacheKey(user),nextOwned);
    }
    return result;
  };
  const handleEquipBackground=async id=>{
    const nextId=normalizeBackgroundId(id);
    const previous=activeBackground;
    if(!canEquipBackground(nextId,ownedBackgrounds))return {ok:false,reason:"locked"};
    const cacheKey=backgroundCacheKey(user);
    // Apply immediately, then roll back only if this exact optimistic value is
    // still current. That avoids overwriting a newer choice from another tab.
    setActiveBackground(nextId);lsSetR(cacheKey,nextId);
    const result=await fbEquipBackground(user,nextId);
    if(!result.ok){
      setActiveBackground(current=>current===nextId?previous:current);
      if(lsRaw(cacheKey,DEFAULT_BACKGROUND_ID)===nextId)lsSetR(cacheKey,previous);
      return result;
    }
    const nextOwned=normalizeOwnedBackgrounds(result.ownedBackgrounds);
    setOwnedBackgrounds(nextOwned);lsSet(ownedBackgroundsCacheKey(user),nextOwned);
    setActiveBackground(result.activeBackground);lsSetR(cacheKey,result.activeBackground);
    return result;
  };
  // Badge ownership + its coin reward settle in one transaction. This is safe
  // under React StrictMode and across tabs/devices: a repeated eligibility
  // check sees the stored badge and awards zero the second time.
  const awardBadges = useCallback(async(ctx) => {
    const eligible=BADGES.filter(b=>b.check(ctx)).map(b=>b.id);
    if(!eligible.length)return;
    const result=await fbAwardBadges(user,eligible);
    if(!result.ok)return;
    setBadges(result.badges);lsSet(LS_BADGES,result.badges);
    setCoins(result.coinBalance);lsSet(LS_COINS,result.coinBalance);
    if(!result.newlyEarned.length)return;
    soundEffects.play('milestone');
    const first=result.newlyEarned[0];
    showToast(result.newlyEarned.length===1
      ? `${first.emoji} Badge unlocked: ${first.name} (+${result.reward} 🪙)`
      : `🏅 ${result.newlyEarned.length} badges unlocked! (+${result.reward} 🪙)`);
  }, [user]);
  const handleSaveExams=async list=>{
    setExams(list);lsSet(LS_EXAMS,list);setAssessmentError("");
    if(nativeNotificationsAvailable&&notificationUid)lsSet(`lumora.notifications.exams:${notificationUid}`,notificationExamDates(list));
    const ok=await fbSavePrefs(user,{exams:list});
    if(!ok){
      setAssessmentError("Assessment changes are saved on this device but haven’t synced yet.");
      showToast("Couldn’t sync assessments — check your connection");
      return false;
    }
    return true;
  };
  const handleSaveTargets=obj=>{ setTargets(obj); lsSet(LS_TARGETS,obj); fbSavePrefs(user,{targets:obj}); };
  const handleClaimMilestoneReward=async stageIndex=>{
    const result=await fbClaimMilestoneReward(user,stageIndex);
    if(!result.ok)return {ok:false,message:result.reason==="locked"?"Reach this stage to unlock its reward":"Couldn’t claim that reward yet"};
    if(Array.isArray(result.claimed))setClaimedMilestoneRewards(result.claimed);
    if(typeof result.coinBalance==="number"){setCoins(result.coinBalance);lsSet(LS_COINS,result.coinBalance);}
    if(!result.alreadyClaimed)soundEffects.play('milestone');
    return {ok:true,message:result.alreadyClaimed?"This stage reward was already claimed":`🪙 +${result.reward.toLocaleString()} coins claimed`};
  };

  // Load subjects + exams from Firebase on login (cloud is source of truth).
  // Seeds the cloud from local data on first-ever login so nothing is lost.
  useEffect(()=>{
    if(!user || offlineStudy || prefsLoadedRef.current) return;
    prefsLoadedRef.current = true;
    const owner=auth.currentUser?.uid;
    setPrefsReady(false);
    (async()=>{
      try{
      const prefs=await withTimeout(fbLoadPrefs(user),8000,"Account preferences lookup timed out.");
      if(auth.currentUser?.uid!==owner)return;
      if(nativeNotificationsAvailable&&owner)lsSet(`lumora.notifications.exams:${owner}`,notificationExamDates(prefs?.exams));
      setStudioData(prefs?.avatarStudio||null);
      setWardrobe(Array.isArray(prefs?.wardrobe)?prefs.wardrobe:[]);
      if(prefs){
        if(prefs.activeSkin===STUDIO){setActiveSkin(DEFAULT_STARTER_SKIN);lsSetR(LS_SKIN,DEFAULT_STARTER_SKIN);}
        if(Array.isArray(prefs.subjects) && prefs.subjects.length){
          const normalizedSubjects=prefs.subjects.map(item=>({...item,label:capitalizeSubjectLabel(item.label)}));
          setSubjects(normalizedSubjects); lsSet(LS_SUBJECTS,normalizedSubjects);
          if(normalizedSubjects.some((item,index)=>item.label!==prefs.subjects[index]?.label))fbSavePrefs(user,{subjects:normalizedSubjects});
          if(!normalizedSubjects.find(s=>s.id===subject)){
            setSubject(normalizedSubjects[0].id); lsSetR(LS_SUBJECT,normalizedSubjects[0].id);
          }
        }
        if(Array.isArray(prefs.exams)){
          setExams(prefs.exams); lsSet(LS_EXAMS, prefs.exams);
        }
        if(prefs.targets && typeof prefs.targets==="object"){
          setTargets(prefs.targets); lsSet(LS_TARGETS, prefs.targets);
        }
        if(Array.isArray(prefs.decorations)){
          setDecorations(prefs.decorations); lsSet(LS_DECOR, prefs.decorations);
        }
        if(Array.isArray(prefs.badges)){
          setBadges(prefs.badges); lsSet(LS_BADGES, prefs.badges);
        }
        // Wallet + skins follow the account across devices
        if(typeof prefs.coins==="number"){
          setCoins(prefs.coins); lsSet(LS_COINS, prefs.coins);
        }
        if(Array.isArray(prefs.claimedMilestoneRewards)){
          setClaimedMilestoneRewards(prefs.claimedMilestoneRewards.filter(index=>Number.isInteger(index)&&index>=0&&index<MILESTONE_STAGES.length));
        }
        if(Array.isArray(prefs.ownedSkins) && prefs.ownedSkins.length){
          const availableSkins=[...new Set(["default",...STARTER_SKIN_IDS,...prefs.ownedSkins.filter(id=>TREE_SKINS.some(skin=>skin.id===id))])];
          setOwnedSkins(availableSkins); lsSet("studygrove_owned_skins", availableSkins);
        }
        if(typeof prefs.activeSkin==="string" && TREE_SKINS.find(s=>s.id===prefs.activeSkin)){
          const migratedSkin=prefs.activeSkin==="default"?DEFAULT_STARTER_SKIN:prefs.activeSkin;
          setActiveSkin(migratedSkin); lsSetR(LS_SKIN, migratedSkin);
          if(migratedSkin!==prefs.activeSkin) await fbSavePrefs(user,{activeSkin:migratedSkin});
        }
        if(prefs.enhancements && typeof prefs.enhancements==="object" && !Array.isArray(prefs.enhancements)){
          setEnhancements(prefs.enhancements); lsSet("studygrove_enhancements", prefs.enhancements);
        }
        const cloudOwnedBackgrounds=normalizeOwnedBackgrounds(prefs.ownedBackgrounds);
        const cloudActiveBackground=normalizeBackgroundId(prefs.activeBackground);
        const safeActiveBackground=canEquipBackground(cloudActiveBackground,cloudOwnedBackgrounds)
          ? cloudActiveBackground:DEFAULT_BACKGROUND_ID;
        setOwnedBackgrounds(cloudOwnedBackgrounds);
        setActiveBackground(safeActiveBackground);
        lsSet(ownedBackgroundsCacheKey(user),cloudOwnedBackgrounds);
        lsSetR(backgroundCacheKey(user),safeActiveBackground);
        if(prefs.timerStyle==="standard"||prefs.timerStyle==="pomodoro"){
          setTimerStyle(prefs.timerStyle);lsSetR(LS_TIMER_STYLE,prefs.timerStyle);
        }
        if(prefs.pomodoroSettings&&typeof prefs.pomodoroSettings==="object"){
          const next=createPomodoroState(prefs.pomodoroSettings);
          setPomodoro(next);pomodoroRef.current=next;lsSet(LS_POMODORO,sanitizePomodoroConfig(next));
        }
        if(typeof prefs.selectedTaskId==="string"){
          setSelectedTaskId(prefs.selectedTaskId);lsSetR(LS_SELECTED_TASK,prefs.selectedTaskId);
        }
        if(typeof prefs.animationMode==="string"){
          const nextMode=normalizeAnimationMode(prefs.animationMode);
          setAnimationMode(nextMode);lsSetR(LS_ANIMATION_MODE,nextMode);
        }
        if(prefs.privacy&&typeof prefs.privacy==="object"){
          setPrivacyPrefs({sharePresence:prefs.privacy.presenceOptIn===true});
        }
        if(prefs.soundEffects){const next=normalizeSoundPreferences(prefs.soundEffects);setSoundPreferences(next);soundEffects.configure(next);lsSet(`lumora_sounds_${user}`,next);}
        if(prefs.characterAvatar){const next=normalizeCharacter(prefs.characterAvatar);setCharacterAvatar(next);lsSet(`lumora_character_avatar_${user}`,next);}
        else {const draft=lsGet("lumora_character_avatar_draft",null);if(draft){const next=normalizeCharacter(draft);setCharacterAvatar(next);lsSet(`lumora_character_avatar_${user}`,next);await fbSavePrefs(user,{characterAvatar:next});lsRemove("lumora_character_avatar_draft");}}
      } else {
        setActiveSkin(DEFAULT_STARTER_SKIN);
        await withTimeout(fbSavePrefs(user, { subjects, exams, targets, activeSkin:DEFAULT_STARTER_SKIN,
          activeBackground:canEquipBackground(activeBackground,ownedBackgrounds)?activeBackground:DEFAULT_BACKGROUND_ID,
          timerStyle,pomodoroSettings:sanitizePomodoroConfig(pomodoroRef.current),selectedTaskId,animationMode,soundEffects:normalizeSoundPreferences(lsGet(`lumora_sounds_${user}`,{})),characterAvatar:normalizeCharacter(lsGet("lumora_character_avatar_draft",DEFAULT_CHARACTER)),
          privacy:{presenceOptIn:false} }),8000,"Initial account preferences sync timed out.");
      }
      }catch(error){
        // Cloud preferences improve cross-device continuity, but they must not
        // prevent an authenticated user from reaching the Focus page. Keep
        // the already-loaded local/default values and allow a later save or
        // reload to retry synchronization.
        console.error("Lumora preferences hydration error:",error);
      }finally{
        if(auth.currentUser?.uid===owner)setPrefsReady(true);
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[user,offlineStudy]);

  useEffect(()=>{
    if(!user||!prefsReady||!onboardingAnswersPendingRef.current)return;
    let current=true;
    fbSavePrefs(user,{onboardingAnswers}).then(saved=>{
      if(!saved||!current)return;
      onboardingAnswersPendingRef.current=false;
      try{localStorage.removeItem(LS_ONBOARDING_ANSWERS);}catch{}
    });
    return()=>{current=false;};
  },[user,prefsReady,onboardingAnswers]);

  useEffect(()=>{
    if(!user || !prefsReady) return;
    let disposed=false;
    const checkReward=async()=>{
      const checkTime=new Date();
      const previousWeekKey=getPreviousWeekKey(checkTime);
      if(rewardClaimBusyRef.current || rewardCheckedWeekRef.current===previousWeekKey) return;
      rewardClaimBusyRef.current=true;
      try{
        const r=await fbClaimPreviousWeekReward(user,checkTime);
        if(disposed || !r?.ok || r.pending) return;
        rewardCheckedWeekRef.current=previousWeekKey;

        // Always accept the transaction's account snapshot, even when another
        // device already claimed the reward. That closes the stale-wallet case
        // where Firestore was correct but this tab still displayed old coins.
        if(typeof r.coinBalance==="number"){
          setCoins(r.coinBalance);lsSet(LS_COINS,r.coinBalance);
        }
        if(Array.isArray(r.wardrobe))setWardrobe(r.wardrobe);
        if(r.wardrobeItem)showToast("Weekly wardrobe prize: "+r.wardrobeItem);
        if(Array.isArray(r.ownedSkins)){
          setOwnedSkins(r.ownedSkins);lsSet("studygrove_owned_skins",r.ownedSkins);
        }
        if(Array.isArray(r.ownedBackgrounds)){
          setOwnedBackgrounds(r.ownedBackgrounds);lsSet(ownedBackgroundsCacheKey(user),r.ownedBackgrounds);
        }
        if(Array.isArray(r.decorations)){
          setDecorations(r.decorations);lsSet(LS_DECOR,r.decorations);
        }
        if(!r.alreadyClaimed && (r.reward>0 || r.skinId || r.backgroundId || r.decorationId)){
          if(r.skinId){
            showToast(`🥇 Last week's #1 prize: ${r.skinName||"Mystery"} character style unlocked`);
          } else if(r.backgroundId){
            showToast(`🥇 Last week's #1 prize: ${r.backgroundName||"Mystery"} background unlocked`);
          } else if(r.decorationId){
            showToast(`🥈 Last week's #2 prize: ${r.decorationName||"Mystery"} saved to your collection`);
          } else {
            const completedCollection=r.skinFallback||r.backgroundFallback||r.decorationFallback;
            showToast(`${r.rank===1?"🥇":r.rank===2?"🥈":"🥉"} Last week's #${r.rank}: +${r.reward} coins${completedCollection?" (collection complete)":""}`);
          }
        }
      } finally {
        rewardClaimBusyRef.current=false;
      }
    };
    const onResume=()=>{if(!document.hidden)checkReward();};
    checkReward();
    document.addEventListener("visibilitychange",onResume);
    window.addEventListener("focus",onResume);
    window.addEventListener("pageshow",onResume);
    const retry=setInterval(checkReward,5*60*1000);
    return ()=>{
      disposed=true;
      document.removeEventListener("visibilitychange",onResume);
      window.removeEventListener("focus",onResume);
      window.removeEventListener("pageshow",onResume);
      clearInterval(retry);
    };
  },[user,prefsReady,studyWeekKey]);

  const [todaySecs, setTodaySecs] = useState(0);
  const [history, setHistory] = useState(null);   // full session history (for targets + badges)
  const [streak, setStreak] = useState(0);        // current consecutive-day study streak
  const [notificationDayKey,setNotificationDayKey]=useState(()=>assessmentDateKey(new Date()));
  useEffect(()=>{
    const now=new Date();
    const nextMidnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,2);
    const timer=setTimeout(()=>setNotificationDayKey(assessmentDateKey(new Date())),Math.max(1000,nextMidnight.getTime()-now.getTime()));
    return()=>clearTimeout(timer);
  },[notificationDayKey]);

  // Compute the current daily streak from history (counts back from today/yesterday)
  const computeStreak = useCallback(hist => currentStudyStreak(hist), []);

  // Load full history once on login, derive today + streak from it.
  // Returns the fresh values so callers (e.g. finishSession) can use them
  // immediately without waiting for state updates.
  const loadHistory = useCallback(async () => {
    const owner=auth.currentUser?.uid;
    let hist;
    try{hist=await fbLoadHistory(user);}
    catch(error){
      console.error("Could not refresh study history:",error);
      showToastRef.current?.("Study history could not be refreshed. Your saved data was left unchanged.",true);
      return {streak:0,todaySecs:0};
    }
    if(auth.currentUser?.uid!==owner)return {streak:0,todaySecs:0};
    if(nativeNotificationsAvailable&&owner)lsSet(`lumora.notifications.studyDates:${owner}`,[...new Set(
      studyDayTotals(hist).keys()
    )].sort().slice(-7));
    setHistory(hist);
    const now=Date.now();
    const tSecs=summarize(cleanSessions(hist,now),startOfStudyDay(now),now+1).secs;
    setTodaySecs(tSecs);
    const stk = computeStreak(hist);
    setStreak(stk);
    return { streak: stk, todaySecs: tSecs };
  }, [user, computeStreak]);

  const loadTodaySecs = loadHistory; // keep old call-sites working

  useEffect(() => { if (user) loadHistory(); }, [user, loadHistory]);
  const [studyDayKey,setStudyDayKey]=useState(()=>getStudyDateKey());
  useEffect(()=>{
    const rollover=()=>setStudyDayKey(getStudyDateKey());
    const timer=setInterval(rollover,1000);
    document.addEventListener("visibilitychange",rollover);
    window.addEventListener("focus",rollover);
    return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",rollover);window.removeEventListener("focus",rollover);};
  },[]);
  useEffect(()=>{
    if(!Array.isArray(history))return;
    const now=Date.now();
    setTodaySecs(summarize(cleanSessions(history,now),startOfStudyDay(now),now+1).secs);
    setStreak(currentStudyStreak(history,now));
  },[history,studyDayKey]);

  const notificationCounts=useMemo(()=>{
    if(!prefsReady||tasksLoading||!Array.isArray(history))return {tasks:0,exams:0,rewards:0,planner:0,achievements:0,friendRequests:0,total:0};
    const today=assessmentDayNumber(assessmentDateKey(new Date()));
    const openTasks=tasks.filter(task=>task&&!task.completed).length;
    const upcomingExams=exams.filter(exam=>{
      const examDay=assessmentDayNumber(exam?.date);
      return exam&&!exam.completed&&Number.isFinite(examDay)&&examDay>=today;
    }).length;
    const totalHours=history.reduce((sum,session)=>sum+(Number(session.secs)||0),0)/3600;
    const unclaimedRewards=MILESTONE_STAGES.filter((stage,index)=>
      totalHours>=stage.max&&!claimedMilestoneRewards.includes(index)
    ).length;
    const planner=openTasks+upcomingExams;
    const friendRequests=friendNetwork.incoming.length;
    return {tasks:openTasks,exams:upcomingExams,rewards:unclaimedRewards,planner,achievements:unclaimedRewards,friendRequests,total:planner+unclaimedRewards+friendRequests};
  },[prefsReady,tasksLoading,tasks,exams,history,claimedMilestoneRewards,friendNetwork.incoming,notificationDayKey]);

  // This-week focus seconds per subject (for weekly targets)
  const weekSubjSecs=useMemo(()=>{
    const now=Date.now();
    return summarize(cleanSessions(history,now),startOfStudyWeek(now),now+1).subjects;
  },[history,studyWeekKey,studyDayKey]);

  // Re-evaluate badges whenever the inputs that feed them change
  useEffect(()=>{
    // Wait for cloud prefs so an existing badge is never mistaken for a new
    // one while the account is still hydrating (which could re-award coins).
    if(!user || !prefsReady || history===null) return;
    const ctx = buildBadgeCtx({ history, streak, decorCount: decorations.length, subjects });
    awardBadges(ctx);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[history, streak, decorations, subjects, user, prefsReady,studyWeekKey,studyDayKey]);

  useLayoutEffect(()=>{
    const strip=subjScrollRef.current;
    const selected=strip?.querySelector('[aria-pressed="true"]');
    if(!selected)return;
    const bounds=strip.getBoundingClientRect();
    const chip=selected.getBoundingClientRect();
    if(chip.right>bounds.right-4)strip.scrollLeft+=chip.right-bounds.right+4;
    else if(chip.left<bounds.left+4)strip.scrollLeft+=chip.left-bounds.left-4;
  },[subject,subjects,prefsReady,tab,running,paused,subjScrollRef]);

  useEffect(()=>{
    const owner=verifiedStudy.current;
    if(isIOSWebView&&prefsReady&&owner?.uid===auth.currentUser?.uid&&owner?.username===user&&user){
      lsSet(studyProfileKey(owner.uid),{...owner,subjects,subject,duration,mode,timerStyle,pomodoro:sanitizePomodoroConfig(pomodoro)});
    }
  },[user,prefsReady,subjects,subject,duration,mode,timerStyle,pomodoro]);

  useEffect(()=>{
    const identity=auth.currentUser;
    if(!identity||!user||!prefsReady)return;
    let disposed=false,busy=false,again=false;
    let retryTimer;
    const current=()=>!disposed&&auth.currentUser?.uid===identity.uid;
    const sync=async()=>{
      if(busy){again=true;return;}
      busy=true;
      try{
        const rows=await pendingStudy(identity.uid);
        if(!current())return;
        setQueueRows(rows);
        if(!navigator.onLine||(!rows.length&&!offlineStudy))return;
        const verified=verifiedStudy.current;
        const account=isIOSWebView||verified?.uid!==identity.uid||verified?.username!==user
          ?await accountRequest(identity,"status"):{eligible:true,username:user};
        if(!current())return;
        if(!account.eligible||canonUsername(account.username)!==user){
          lsRemove(studyProfileKey(identity.uid));setAuthReady(false);setAuthHydrationAttempt(n=>n+1);return;
        }
        if(offlineStudy&&!running&&!paused){setAuthReady(false);setAuthHydrationAttempt(n=>n+1);return;}
        await uploadStudyRows(rows,{
          current,send:entry=>launchCall("saveLaunchSession",{entry}),
          remove:id=>removeStudy(identity.uid,id),
          reject:(entry,error)=>putStudy(identity.uid,entry,error),
          confirmed:async(result,entry)=>{
            setCoins(result.coinBalance);lsSet(LS_COINS,result.coinBalance);
            const fresh=await loadTodaySecs();
            if(!current())return;
            if(!result.alreadySaved&&!running&&!paused){
              const beforeHours=(history||[]).reduce((sum,row)=>sum+(Number(row.secs)||0),0)/3600;
              if(MILESTONE_STAGES.some(stage=>Number.isFinite(stage.max)&&beforeHours<stage.max&&beforeHours+entry.secs/3600>=stage.max))soundEffects.play("milestone");
            }
            setShowComplete(previous=>previous?.pendingId===entry.sessionId?{...previous,pendingId:null,adSessionId:result.alreadySaved?null:entry.sessionId,coinsEarned:Math.floor(entry.secs/60)*COINS_PER_MIN,streak:fresh?.streak||0,streakExtended:previous.firstToday&&fresh?.streak>0}:previous);
          }
        });
        const remaining=await pendingStudy(identity.uid);
        if(current()){
          setQueueRows(remaining);
          setShowComplete(previous=>previous?.pendingId&&remaining.find(row=>row.entry.sessionId===previous.pendingId)?.error?{...previous,syncError:remaining.find(row=>row.entry.sessionId===previous.pendingId).error}:previous);
          if(LAUNCH_SERVICES_ENABLED&&remaining.some(row=>!row.error)){clearTimeout(retryTimer);retryTimer=setTimeout(resume,60000);}
        }
      }catch(error){
        if(current()&&[401,403,404].includes(error.status)){
          lsRemove(studyProfileKey(identity.uid));setOfflineStudy(false);setAuthReady(false);setAuthHydrationAttempt(n=>n+1);
        }else if(current()&&navigator.onLine){clearTimeout(retryTimer);retryTimer=setTimeout(resume,60000);}
      }
      finally{busy=false;if(again&&current()){again=false;void sync();}}
    };
    const resume=()=>{if(!document.hidden)void sync();};
    sync();window.addEventListener("online",sync);window.addEventListener("lumora-study-queued",sync);
    document.addEventListener("visibilitychange",resume);
    return ()=>{disposed=true;clearTimeout(retryTimer);window.removeEventListener("online",sync);window.removeEventListener("lumora-study-queued",sync);document.removeEventListener("visibilitychange",resume);};
  },[user,prefsReady,offlineStudy,running,paused,authHydrationAttempt]);
  // Read the same clock refs as the timer after its effects commit.
  const notificationUid=auth.currentUser?.uid;
  const notificationReady=Boolean(authReady&&user&&prefsReady&&notificationUid&&
    (offlineStudy||verifiedStudy.current?.uid===notificationUid&&verifiedStudy.current?.username===user));
  const notificationRevision=useMemo(()=>({}),[activeSnapshot,running,paused,pomodoro.phase,pomodoro.round,
    pomodoro.awaitingNext,exams,tasks,history,queueRows,notificationDayKey,otherTabActive,nativeClockRevision]);
  const notifications=useStudyNotifications({uid:notificationUid,ready:notificationReady,revision:notificationRevision,
    beforeRefresh:()=>running&&!nativeEndPending.current ? pullNativeClock() : undefined,
    getSchedule:()=>({
      timer:running&&startTimeRef.current ? activeSnapshot({paused:false}) : null,
      exams:lsGet(`lumora.notifications.exams:${notificationUid}`,[]),
      tasks:lsGet(taskCacheKey(user),[]),
      studyDates:[...lsGet(`lumora.notifications.studyDates:${notificationUid}`,[]),
        ...studyDayTotals(queueRows.filter(({entry,error})=>!error&&Number(entry.startTs)>0).map(({entry})=>({...entry,ts:entry.startTs}))).keys()],
    }),
    onOpen:kind=>setTab(kind==="exams"||kind==="plans" ? "planner" : "timer"),
  });
  const liveTimerEnabled=notifications.preferences.liveTimer;
  const publishTimer=useCallback(async ()=>{
    if(!notificationReady||nativeRecoveryPending.current||nativeEndPending.current||otherTabActive)return;
    if(!nativeNotificationsAvailable)return;
    const state=makeStudyTimerState(running ? activeSnapshot({paused:!startTimeRef.current}) : null,subjectObj?.label);
    if(running&&!state){await pullNativeClock(true);return;}
    const commands=await syncStudyTimer(notificationUid,state,liveTimerEnabled);
    if(auth.currentUser?.uid===notificationUid&&state?.sessionId===sessionIdRef.current){
      await applyCurrentTimerCommands(commands);
    }
  },[notificationReady,notificationUid,running,activeSnapshot,subjectObj?.label,liveTimerEnabled,
    otherTabActive,applyCurrentTimerCommands,pullNativeClock,pomodoro.phase,pomodoro.round,pomodoro.awaitingNext,nativeClockRevision]);

  useEffect(()=>{
    if(!nativeNotificationsAvailable)return;
    void publishTimer();
    const handle=NativeApp.addListener("appStateChange",({isActive})=>{if(isActive)void publishTimer();});
    return ()=>{void handle.then(listener=>listener.remove()).catch(()=>{});};
  },[publishTimer]);

  useEffect(()=>{
    if(!nativeNotificationsAvailable)return;
    const open=sessionId=>{
      const saved=activeStudyStorage.read(auth.currentUser?.uid,user);
      if(!sessionId||sessionId===sessionIdRef.current||
        (sessionId===saved?.sessionId&&activeBelongsToUser(saved,user)))setTab("timer");
    };
    const openUrl=({url})=>{
      try{
        const link=new URL(url);
        if(link.protocol==="lumora-study-timer:"&&link.hostname==="open")open(link.searchParams.get("session"));
      }catch{}
    };
    const handles=[onStudyTimerOpen(event=>open(event.sessionId)),NativeApp.addListener("appUrlOpen",openUrl)];
    let disposed=false;
    void NativeApp.getLaunchUrl().then(event=>{if(event&&!disposed)openUrl(event);}).catch(()=>{});
    return ()=>{
      disposed=true;
      for(const handle of handles)void handle?.then(value=>value.remove()).catch(()=>{});
    };
  },[user]);

  const closeNotificationSettings=()=>{
    setShowNotificationSettings(false);
    if(!offlineStudy){
      setShowMenu(true);
      requestAnimationFrame(()=>document.getElementById("lumora-menu-notifications")?.focus());
    }
  };
  const requestSignOut=action=>setSignOutRequest({uid:auth.currentUser?.uid,action});
  const requestAuthSignOut=()=>requestSignOut(()=>firebaseSignOut(auth));
  const signOutConfirmation=signOutRequest&&<SignOutConfirmation
    hasPendingStudy={queueRows.some(row=>!row.error)}
    onCancel={()=>setSignOutRequest(null)}
    onConfirm={async()=>{
      if(auth.currentUser?.uid===signOutRequest.uid)await signOutRequest.action();
      setSignOutRequest(null);
    }}
  />;
  if(authReady&&user&&offlineStudy&&!running&&!paused)return <main className="setup-review"><h1>Offline study</h1>
    {showNotificationSettings&&<NotificationSettings notifications={notifications} onClose={closeNotificationSettings}/>}<label>Subject <select value={subject} onChange={e=>setSubject(e.target.value)}>{subjects.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    <label>Timer <select value={timerStyle==="pomodoro"?"pomodoro":mode} onChange={e=>{setTimerStyle(e.target.value==="pomodoro"?"pomodoro":"standard");setMode(e.target.value==="stopwatch"?"stopwatch":"timer");}}><option value="stopwatch">Stopwatch</option><option value="timer">Countdown</option><option value="pomodoro">Pomodoro</option></select></label>
    {showComplete&&<p role="status">{fmtMins(showComplete.secs)} saved on this iPhone</p>}<button onClick={startSession} disabled={loading}>Start session</button><button type="button" onClick={()=>setShowSessions(true)}>My Sessions</button>
    {showSessions&&<MySessionsPanel user={user} history={[]} queueRows={queueRows} subjects={subjects} onClose={()=>setShowSessions(false)}/>}
    <p role="status">{toast}</p>{nativeNotificationsAvailable&&<button type="button" onClick={()=>setShowNotificationSettings(true)}>Notifications</button>}<button onClick={()=>requestSignOut(handleLogout)}>Sign out</button>{signOutConfirmation}</main>;
  if(needsOnboardingAge)return <><OnboardingAgeStep onVerified={()=>{setNeedsOnboardingAge(false);setAuthReady(false);setAuthHydrationAttempt(attempt=>attempt+1);}}
    onSignOut={requestAuthSignOut}/>{signOutConfirmation}</>;
  if(!authReady)return <LoadingBrand message="Opening Lumora"/>;

  if(onboardingStep)return (
    <>
      {signOutConfirmation}
      <style>{APP_CSS+BACKGROUND_CSS}</style>
      {user && onboardingReplayRef.current && (
        <div style={{position:"sticky",top:0,zIndex:10,display:"flex",justifyContent:"center",background:"#fff",padding:"max(8px,env(safe-area-inset-top)) 16px 8px"}}>
          <div style={{width:"100%",maxWidth:472,display:"flex",justifyContent:"flex-end"}}>
            <button type="button" onClick={handleExitOnboarding} style={{minHeight:44,padding:"8px 14px",border:"1px solid #D9C7DE",borderRadius:12,background:"#fff",color:"#5B1B6B",fontSize:14,fontWeight:750,cursor:"pointer"}}>Exit onboarding</button>
          </div>
        </div>
      )}
      <div className="lumora-onboarding-stage">
      <div ref={onboardingMotion.ref} key={onboardingStep} className="lumora-onboarding-slide" data-motion={onboardingMotionDisabled?"off":"on"}>
        {onboardingStep===1
        ? <OnboardingWelcome onNext={()=>navigateOnboarding(2)} onSignIn={onboardingReplayRef.current?undefined:()=>setOnboardingStep(0)}/>
        : onboardingStep===2
        ? <OnboardingEducation initialValue={onboardingAnswers.educationStage} onBack={()=>navigateOnboarding(1)} onNext={educationStage=>{
            setOnboardingAnswers(current=>({...current,educationStage}));
            navigateOnboarding(3);
          }}/>
        : onboardingStep===3
        ? <OnboardingReferral initialValue={onboardingAnswers.referralSource} onBack={()=>navigateOnboarding(2)} onNext={referralSource=>{
            setOnboardingAnswers(current=>({...current,referralSource}));
            navigateOnboarding(4);
          }}/>
        : onboardingStep===4
        ? <OnboardingStudyHours initialValue={onboardingAnswers.studyHours} onBack={()=>navigateOnboarding(3)} onNext={studyHours=>{
            setOnboardingAnswers(current=>({...current,studyHours}));
            navigateOnboarding(5);
          }}/>
        : onboardingStep===5
        ? <OnboardingStudyGoals initialValue={onboardingAnswers.studyGoals} onBack={()=>navigateOnboarding(4)} onNext={studyGoals=>{
            setOnboardingAnswers(current=>({...current,studyGoals}));
            navigateOnboarding(6);
          }}/>
        : onboardingStep===6
        ? <CharacterEditor initialValue={characterAvatar} onBack={()=>navigateOnboarding(5)} onSave={async value=>{const next=normalizeCharacter(value);if(user)await saveCharacterAvatar(next);if(!onboardingMotion.isCurrentStep(6,user))return;setCharacterAvatar(next);setActiveSkin(`lumora-scholar-${next.model}`);lsSetR(LS_SKIN,`lumora-scholar-${next.model}`);if(!user)lsSet("lumora_character_avatar_draft",next);if(onboardingReplayRef.current){navigateOnboarding(7);return;}navigateOnboarding(7);}}/>
        : onboardingStep===7
        ? <OnboardingFinish answers={onboardingAnswers} character={characterAvatar} onEdit={step=>{editingSetupStep.current=step;onboardingMotion.navigate(step);}} isReplay={onboardingReplayRef.current} onBack={()=>navigateOnboarding(6)} onNext={()=>navigateOnboarding(8)}/>
        : <LoginScreen flow={user?"link":"create"} onLogin={handleLogin} initialSocialUser={redirectSocialUser} initialError={redirectAuthError} onBack={()=>navigateOnboarding(7)}
            onDone={async()=>{
              if(onboardingReplayRef.current)await fbSavePrefs(user,{onboardingAnswers});
              onboardingReplayRef.current=false;
              lsSetR(LS_ONBOARDING_COMPLETE,"1");
              navigateOnboarding(0);
            }}
            onSwitchAccount={()=>requestSignOut(async()=>{
              await handleLogout();
              onboardingReplayRef.current=false;
              setOnboardingStep(0);
            })}/>
        }
      </div>
      </div>
    </>
  );

  if(!user&&accountHydrationError)return (
    <div className="sg-shell lumora-auth-shell" style={appBackgroundStyle}>
      <style>{APP_CSS+BACKGROUND_CSS}</style>
      <main className="lumora-auth-stage">
        <section className="lumora-auth-panel" role="alert" aria-labelledby="account-check-title">
          <div className="lumora-auth-brand"><ImageAsset src={LUMORA_LOGO_IMAGE} alt="" fetchPriority="high"/><span>Lumora</span></div>
          <h1 id="account-check-title" className="lumora-auth-title">Account check paused</h1>
          <p className="lumora-auth-message is-error">{accountHydrationError}</p>
          <button type="button" className="lumora-auth-action" onClick={()=>{setAuthReady(false);setAccountHydrationError("");setAuthHydrationAttempt(attempt=>attempt+1);}}>Try again</button>
          <button type="button" className="lumora-auth-footer-link" onClick={requestAuthSignOut}>Sign out</button>
          {signOutConfirmation}
        </section>
      </main>
    </div>
  );

  if(!user)return (
    <div ref={onboardingMotion.ref} className="sg-shell lumora-auth-shell" style={{margin:"0 auto"}}>
      <style>{APP_CSS+BACKGROUND_CSS}</style>
      <LoginScreen flow="create" initialSignup={false} onLogin={handleLogin} initialSocialUser={redirectSocialUser} initialError={redirectAuthError}/>
    </div>
  );

  // Firestore is the account source of truth. Keep account-scoped controls
  // behind a short loading shell so a previous user's cached wallet, skins or
  // subjects can never flash or be acted on while the new account hydrates.
  if(!prefsReady)return <LoadingBrand message="Loading your saved workspace"/>;

  return (
    <div ref={onboardingMotion.ref} className={tab==="timer"&&!running&&!paused?"sg-shell lumora-workspace-shell lumora-focus-shell":"sg-shell lumora-workspace-shell"} style={appBackgroundStyle} data-background={renderedBackgroundId} data-background-tone={renderedBackgroundAppearance.tone}>
      <style>{APP_CSS+BACKGROUND_CSS}</style>
      <BackgroundLayer backgroundId={renderedBackgroundId} theme={theme} focusMode={running||paused} animationMode={animationMode} workspace/>
      {toast&&<div className="lumora-toast" role="status" style={S.toast}>{toast}</div>}
      {showPremium&&!running&&!paused&&<PremiumPanel billing={monetization} canGoBack={Boolean(premiumOrigin.current)} onClose={()=>{
        const origin=premiumOrigin.current;
        premiumOrigin.current=null;
        setShowPremium(false);
        if(origin==="shop")setShowShop(true);
        if(origin==="menu"){setMenuAccountExpanded(true);setShowMenu(true);}
        if(origin)requestAnimationFrame(()=>document.getElementById(`lumora-${origin}-subscriptions`)?.focus());
      }}/>}
      {showCoinRewards&&!running&&!paused&&<CoinRewardsPanel billing={monetization} coins={walletCoins} onClose={()=>{
        const origin=coinOrigin.current;
        coinOrigin.current=null;
        setShowCoinRewards(false);
        if(origin==="shop")setShowShop(true);
        if(origin==="background")setShowBackgroundShop(true);
        requestAnimationFrame(()=>document.getElementById(origin==="shop"?"lumora-shop-coins":origin==="background"?"lumora-background-coins":"lumora-header-coins")?.focus());
      }}/>}
      {signOutConfirmation}
      {subjectDialog?.page==="list"&&<SubjectManager subjects={subjects} selected={subject} focusEditId={subjectDialog.focusEditId}
        onSelect={id=>{changeSubject(id);closeSubjectDialog();}}
        onEdit={item=>setSubjectDialog({page:"edit",subject:item})}
        onAdd={()=>setSubjectDialog({page:"add"})}
        onTargets={()=>setSubjectDialog({page:"targets"})}
        onClose={closeSubjectDialog}/>}
      {subjectDialog?.page==="add"&&<AddSubjectModal onAdd={addSubject} onClose={closeSubjectDialog} existing={subjects}/>}
      {subjectDialog?.page==="edit"&&<AddSubjectModal key={subjectDialog.subject.id} subject={subjectDialog.subject} onSave={updateSubject}
        onRemove={subjects.length>1?removeSubject:null} onClose={closeSubjectDialog} existing={subjects}
        onCancel={()=>setSubjectDialog({page:"list",focusEditId:subjectDialog.subject.id})}/>}
      {showShop&&<CoinShop coins={walletCoins} ownedSkins={ownedSkins} activeSkin={activeSkin} enhancements={enhancements}
        onPremium={()=>{premiumOrigin.current="shop";setShowShop(false);setShowPremium(true);}} premiumActive={monetization.premium}
        onCoins={()=>{coinOrigin.current="shop";setShowShop(false);setShowCoinRewards(true);}}
        onBuy={handleBuySkin} onEquip={handleEquipSkin} onEnhance={handleEnhanceSkin} onClose={()=>setShowShop(false)}
        onOpenBackgrounds={()=>{setShowShop(false);setShowBackgroundShop(true);}}
        onBack={cameFromMenu?()=>{setShowShop(false);setShowMenu(true);}:null}/>}
      {showBackgroundShop&&<BackgroundShop
        coins={walletCoins}
        theme={theme}
        ownedBackgrounds={ownedBackgrounds}
        activeBackground={activeBackground}
        onBuy={handleBuyBackground}
        onEquip={handleEquipBackground}
        onPreview={setPreviewBackgroundId}
        onCoins={()=>{coinOrigin.current="background";setPreviewBackgroundId(null);setShowBackgroundShop(false);setShowCoinRewards(true);}}
        onClose={()=>{setPreviewBackgroundId(null);setShowBackgroundShop(false);}}
        onOpenTrees={()=>{setPreviewBackgroundId(null);setShowBackgroundShop(false);setShowShop(true);}}
        onBack={cameFromMenu?()=>{setPreviewBackgroundId(null);setShowBackgroundShop(false);setShowMenu(true);}:null}
      />}
      {showBadges&&<BadgesModal unlocked={badges} history={history} claimedRewards={claimedMilestoneRewards} onClaimReward={handleClaimMilestoneReward} onClose={()=>setShowBadges(false)}
        onBack={()=>{setShowBadges(false);setShowMenu(true);}}/>}
      {profileSelection&&<StudyProfile
        key={profileSelection.username}
        username={profileSelection.username}
        owner={canonUsername(profileSelection.username)===canonUsername(user)}
        skinId={activeSkin} avatar={characterAvatar} history={history}
        sharedStats={profileSelection.sharedStats} loadSharedStats={loadSharedStudyStats}
        onClose={()=>setProfileSelection(null)}
      />}
      {showSessions&&<MySessionsPanel user={user} history={history} queueRows={queueRows} subjects={subjects} onEdit={handleSessionEdited}
        onClose={()=>{setShowSessions(false);setSessionsFromMenu(false);}}
        onBack={sessionsFromMenu?()=>{setShowSessions(false);setSessionsFromMenu(false);setShowMenu(true);}:null}/>}
      {showNotificationSettings&&<NotificationSettings notifications={notifications} onClose={closeNotificationSettings}/>}
      {showSoundSettings&&<SoundSettings initialPreferences={soundPreferences} notificationSettings={nativeNotificationsAvailable?notifications:null} onSave={saveSoundPreferences} onClose={()=>{setShowSoundSettings(false);setShowMenu(true);}}/>}
      {showCharacterEditor&&<div style={{position:"fixed",inset:0,zIndex:440,overflowY:"auto"}}><CharacterEditor title="Edit your character" initialValue={characterAvatar} initialSkinId={activeSkin} ownedSkins={ownedSkins} onBack={()=>{setShowCharacterEditor(false);setShowMenu(true);}} onSave={async(value,id)=>{await saveCharacterAvatar(value,id);setShowMenu(true);}}/></div>}
      {showAccount&&<AccountPanel user={user}
        admin={isAdmin?{ user, coins, setCoins:adminSetCoins, grantAllSkins:adminUnlockAll }:null}
        onClose={()=>{setShowAccount(false);setAccountFromMenu(false);}}
        onBack={accountFromMenu?()=>{setShowAccount(false);setAccountFromMenu(false);setShowMenu(true);}:null}/>}
      {showFeedback&&user&&<FeedbackPanel key={user} enabled={FEEDBACK_ENABLED} onClose={()=>setShowFeedback(false)}/>}
      {showPrivacyData&&<PrivacyDataPanel sharePresence={privacyPrefs.sharePresence}
        onPresenceChange={async sharePresence=>{
          const previous=privacyPrefs.sharePresence;
          if(!sharePresence)setPrivacyPrefs({sharePresence:false});
          const saved=await fbSavePrefs(user,{privacy:{presenceOptIn:sharePresence}});
          if(saved)setPrivacyPrefs({sharePresence});
          else {setPrivacyPrefs({sharePresence:previous});showToast("Couldn’t save your privacy setting. Try again.",true);}
        }}
        onClose={()=>{setShowPrivacyData(false);setPrivacyFromMenu(false);}}
        onBack={privacyFromMenu?()=>{setShowPrivacyData(false);setPrivacyFromMenu(false);setShowMenu(true);}:null}/>}
      {showAdmin&&isAdmin&&<AdminPanel admin={{ user }}
        selfTools={{coins,setCoins:adminSetCoins,unlockAll:adminUnlockAll}}
        animationMode={animationMode} onAnimationModeChange={changeAnimationMode}
        onClose={()=>{setShowAdmin(false);setAdminFromMenu(false);}}
        onBack={adminFromMenu?()=>{setShowAdmin(false);setAdminFromMenu(false);setShowMenu(true);}:null}/>}
      {showExamModal&&<ExamCountdownModal exams={exams} subjects={subjects} editIndex={editingAssessmentIndex}
        onSave={handleSaveExams} onClose={()=>{setShowExamModal(false);setEditingAssessmentIndex(null);}}/>}
      {subjectDialog?.page==="targets"&&<WeeklyTargetsModal subjects={subjects} targets={targets} onSave={handleSaveTargets} onClose={closeSubjectDialog}/>}

      {running||paused ? (
        <><FocusScreen subject={subjectObj} mode={mode} elapsed={elapsed} duration={duration}
          sessionId={sessionIdRef.current} animationMode={animationMode} animationsDisabled={animationsDisabled}
          paused={paused} onPause={pauseSession} onEnd={endSessionFromFocus} coins={walletCoins} avatar={sessionLook.current.skin===STUDIO?sessionLook.current.avatar:characterAvatar} skin={sessionLook.current.skin} enhance={enhancements[activeSkin]||0}
          subjects={subjects} onChangeSubject={changeFocusSubject}
          presence={pomodoro.phase==="break"&&timerStyle==="pomodoro"?null:presence} currentUser={user}
          timerStyle={timerStyle} pomodoro={pomodoro} task={activeTaskRef.current}
          onSkipBreak={skipPomodoroBreak} onStartNext={startNextPomodoro}/>
        {shortEndRequested&&(
          <ShortSessionConfirm
            onKeepStudying={()=>{
              if(shortEndRequested.resume)setPaused(false);
              setShortEndRequested(false);
            }}
            onDiscard={()=>endSession(!startTimeRef.current,true)}/>
        )}</>
      ) : (
        <>
          {showComplete&&(
            <CompleteScreen subject={showComplete.subjectObj} secs={showComplete.secs}
              pendingId={showComplete.pendingId} syncError={showComplete.syncError} coinsEarned={showComplete.coinsEarned}
              streak={showComplete.streak||0} streakExtended={!!showComplete.streakExtended}
              timerMode={showComplete.timerMode} pomodoro={showComplete.pomodoro} task={showComplete.task}
              onCompleteTask={async()=>{
                if(showComplete.task){
                  const result=await updateTask(showComplete.task.id,{completed:true,expectedOccurrence:showComplete.task.occurrenceDate||""});
                  if(result?.ok)setShowComplete(current=>current?{...current,task:null}:current);
                  else showToast(result?.error||"That task could not be marked complete.",true);
                }
              }}
              onDismiss={()=>{const id=showComplete.adSessionId;setShowComplete(null);setElapsed(0);if(id)void monetization.sessionDismissed(id);}}/>
          )}

          <header className="sg-main-header" style={S.header}>
            <span className="sg-keepcolor lumora-study-brand" style={S.logo}><span className="lumora-study-brand-mark" aria-hidden="true"><ImageAsset src={LUMORA_LOGO_IMAGE} alt=""/></span><span>Lumora</span></span>
            <div className="lumora-study-header-actions">
              {tab==="timer"&&<button type="button" id="lumora-header-coins" className="lumora-study-coins" title="Coin balance and rewards" aria-label={walletCoins+" coins, view coin rewards"} onClick={()=>{coinOrigin.current="header";setShowCoinRewards(true);}}>
                <span className="lumora-study-coin-icon" aria-hidden="true">🪙</span>
                <span>{walletCoins.toLocaleString()}<span className="lumora-study-coins-unit"> coins</span></span>
              </button>}
              <button
                className="sg-main-menu-button"
                onClick={()=>{setMenuAccountExpanded(false);setShowMenu(true);}}
                style={S.menuBtn}
                title={notificationCounts.total?`${notificationCounts.total} notification${notificationCounts.total===1?"":"s"}`:"Menu"}
                aria-label={notificationCounts.total
                  ? `Menu, ${notificationCounts.total} notification${notificationCounts.total===1?"":"s"}`
                  : "Menu"}
              >
                <span className="lumora-study-menu-icon" aria-hidden="true"/>
                {notificationCounts.total>0&&<span className="sg-notification-count" aria-hidden="true">
                  {notificationCounts.total>9?"9+":notificationCounts.total}
                </span>}
              </button>
            </div>
          </header>

          {showMenu&&(
            <HeaderMenu
              initialAccountOpen={menuAccountExpanded}
              user={user} avatar={characterAvatar} skinId={activeSkin} coins={walletCoins} streak={streak}
              badgeCount={badges.length}
              plannerNotificationCount={notificationCounts.planner}
              achievementsNotificationCount={notificationCounts.achievements}
              friendRequestsNotificationCount={notificationCounts.friendRequests}
              activeView={tab}
              onNavigate={id=>{
                setShowMenu(false);
                setTab(id);
              }}
              themeStyle={appBackgroundStyle}
              backgroundId={renderedBackgroundId}
              animationMode={animationMode}
              onAnimationModeChange={changeAnimationMode}
              onTreeShop={()=>{setShowMenu(false);setCameFromMenu(true);setShowShop(true);}}
              onPremium={()=>{premiumOrigin.current="menu";setShowMenu(false);setShowPremium(true);}} premiumActive={monetization.premium}
              onBadges={()=>{setShowMenu(false);setShowBadges(true);}}
              onSessions={()=>{setShowMenu(false);setSessionsFromMenu(true);setShowSessions(true);}}
              onProfile={()=>{setShowMenu(false);openStudyProfile(user);}}
              onAccount={()=>{setMenuAccountExpanded(true);setShowMenu(false);setAccountFromMenu(true);setShowAccount(true);}}
              onPrivacyData={()=>{setShowMenu(false);setPrivacyFromMenu(true);setShowPrivacyData(true);}}
              onNotifications={nativeNotificationsAvailable?()=>{setMenuAccountExpanded(true);setShowMenu(false);setShowNotificationSettings(true);}:undefined}
              onSoundSettings={()=>{setMenuAccountExpanded(true);setShowMenu(false);setShowSoundSettings(true);}} onCharacterEditor={()=>{setShowMenu(false);setShowCharacterEditor(true);}}
              onFeedback={()=>{setShowMenu(false);setShowFeedback(true);}}
              onReplayOnboarding={handleReplayOnboarding}
              isAdmin={isAdmin}
              canAddTestCoins={canAddTestCoins}
              onAdmin={()=>{setShowMenu(false);setAdminFromMenu(true);setShowAdmin(true);}}
              onAddTestCoins={addTestCoins}
              onLogout={()=>requestSignOut(handleLogout)}
              onClose={()=>setShowMenu(false)}
            />
          )}

          {tab==="timer"&&<>
            <div className="sg-view-anim lumora-focus-view">
              <div className="lumora-focus-controls">
                {/* Studying now — passive accountability */}
                <StudyingNow presence={presence} currentUser={user}/>

                {/* Standard focus is implicit; Timer, Stopwatch and Pomodoro share one chooser. */}
                <div className="lumora-mode-picker" style={{position:"relative",marginBottom:16}}>
                  <button style={S.modePickBtn} type="button" aria-expanded={modePickerOpen} aria-controls={modePickerOpen?"lumora-timer-modes":undefined} onClick={()=>{ if(!running) setModePickerOpen(o=>!o); }}>
                    <span>{timerStyle==="pomodoro"?"🍅 Pomodoro":mode==="timer"?"⏳ Timer":"⏱ Stopwatch"}</span>
                    <span className="sg-centered-chevron" style={{...S.modeChev,transform:modePickerOpen?"rotate(180deg)":"none"}}>▾</span>
                  </button>
                  {modePickerOpen && (
                    <>
                      <div style={S.modeBackdrop} onClick={()=>setModePickerOpen(false)}/>
                      <div id="lumora-timer-modes" style={S.modePop} className="sg-pop-anim">
                        {[["timer","⏳","Timer","Count down and plant when done"],
                          ["stopwatch","⏱","Stopwatch","Count up freely, plant anytime"],
                          ["pomodoro","🍅","Pomodoro","Focus in timed rounds with short breaks"]].map(([m,ic,lbl,desc])=>{
                          const selected=m==="pomodoro"?timerStyle==="pomodoro":timerStyle==="standard"&&mode===m;
                          return (
                          <button key={m}
                            style={{...S.modeOpt,...(selected?{background:subjectObj.color+"14"}:{})}}
                            onClick={()=>{
                              if(m==="pomodoro")chooseTimerStyle("pomodoro");
                              else{chooseTimerStyle("standard");switchMode(m);}
                              setModePickerOpen(false);
                            }}>
                            <span style={{fontSize:20}}>{ic}</span>
                            <span style={{flex:1,textAlign:"left"}}>
                              <span style={{...S.modeOptLbl,color:selected?subjectObj.color:"#1a1a2e"}}>{lbl}</span>
                              <span style={S.modeOptDesc}>{desc}</span>
                            </span>
                            {selected && <span style={{color:subjectObj.color,fontWeight:800}}>✓</span>}
                          </button>
                        )})}
                      </div>
                    </>
                  )}
                </div>

                {timerStyle==="pomodoro"&&<details className="lumora-pomodoro-settings">
                  <summary>
                    <span className="lumora-pomodoro-settings-icon" aria-hidden="true">⚙</span>
                    <span>Pomodoro settings</span>
                    <span className="lumora-pomodoro-settings-chevron" aria-hidden="true"/>
                  </summary>
                  <section style={S.pomodoroSetup} aria-label="Pomodoro settings">
                    <div className="sg-pomodoro-presets" role="group" aria-label="Pomodoro preset">
                      {POMODORO_PRESETS.map(preset=><button type="button" key={preset.id}
                        aria-pressed={pomodoro.preset===preset.id}
                        onClick={()=>{
                          const values=preset.id==="custom"
                            ? {preset:"custom"}
                            : {preset:preset.id,focusLengthMinutes:preset.focusMinutes,breakLengthMinutes:preset.breakMinutes};
                          setPomodoroConfig(values);
                        }}>{preset.label}</button>)}
                    </div>
                    <div className="sg-pomo-grid">
                      <div className="sg-pomo-field">
                        <label htmlFor="sg-pomo-focus">Focus</label>
                        <input id="sg-pomo-focus" inputMode="numeric" type="number" min="5" max="180"
                          disabled={pomodoro.preset!=="custom"} value={pomodoro.focusLengthMinutes}
                          aria-label="Focus interval in minutes"
                          onChange={event=>setPomodoroConfig({preset:"custom",focusLengthMinutes:event.target.value})}/>
                      </div>
                      <div className="sg-pomo-field">
                        <label htmlFor="sg-pomo-break">Break</label>
                        <input id="sg-pomo-break" inputMode="numeric" type="number" min="1" max="60"
                          disabled={pomodoro.preset!=="custom"} value={pomodoro.breakLengthMinutes}
                          aria-label="Break interval in minutes"
                          onChange={event=>setPomodoroConfig({preset:"custom",breakLengthMinutes:event.target.value})}/>
                      </div>
                      <div className="sg-pomo-field">
                        <label htmlFor="sg-pomo-rounds">Rounds</label>
                        <select id="sg-pomo-rounds" value={pomodoro.plannedRounds}
                          aria-label="Number of focus rounds"
                          onChange={event=>setPomodoroConfig({plannedRounds:event.target.value})}>
                          {[1,2,3,4,5,6,7,8].map(round=><option key={round} value={round}>{round}</option>)}
                        </select>
                      </div>
                    </div>
                    <div style={S.pomodoroOptions}>
                      <label style={S.pomodoroOption}>
                        <input type="checkbox" checked={pomodoro.autoStartNext}
                          onChange={event=>setPomodoroConfig({autoStartNext:event.target.checked})}/>
                        Auto-start next focus
                      </label>
                      <label style={S.pomodoroOption}>
                        <input type="checkbox" checked={pomodoro.intervalCues}
                          onChange={event=>setPomodoroConfig({intervalCues:event.target.checked})}/>
                        Vibrate at intervals
                      </label>
                    </div>
                  </section>
                </details>}

                <div className="lumora-subject-toolbar">
                  <div className="sg-subject-scroll" ref={subjScrollRef} role="group" aria-label="Subjects"
                    data-more-left={!subjectScrollEdge.atStart} data-more-right={!subjectScrollEdge.atEnd}>
                    {subjects.map(item=>{
                      const selected=subject===item.id;
                      return <button key={item.id} type="button" aria-pressed={selected}
                        style={{...S.subjPill,"--lumora-subject-accent":item.color}}
                        onClick={()=>changeSubject(item.id)} title={item.label}>
                        <span aria-hidden="true" style={{...S.subjDot,background:item.color}}/>
                        <span aria-hidden="true">{item.emoji}</span>
                        <span className="lumora-subject-name">{item.label}</span>
                      </button>;
                    })}
                  </div>
                  <button type="button" className="lumora-subject-manage" aria-expanded={subjectDialog?.page==="add"} aria-label="Add subject" aria-haspopup="dialog" onClick={()=>setSubjectDialog({page:"add"})}><span className="lumora-cross" aria-hidden="true"/></button>
                  <button type="button" className="lumora-subject-manage" aria-label="Manage subjects"
                    aria-haspopup="dialog" onClick={()=>setSubjectDialog({page:"list"})}><span aria-hidden="true">···</span></button>
                </div>
              </div>

              {/* ── Focus center: tree preview, today total, timer, duration, plant ── */}
              <div style={S.focusCore} className="lumora-focus-core">
                {/* Today total + streak flame — the two numbers that matter daily */}
                <div style={S.todayWrap} className="lumora-today-wrap">
                  <div style={S.todayLabel}>TODAY</div>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <div className="lumora-today-time" style={S.todayTime}>
                      {todaySecs>0?fmtMins(todaySecs):"—"}
                    </div>
                    {streak>0 && (
                      <span style={{...S.streakChip,...(todaySecs>0?S.streakChipLit:{})}} title={`${streak}-day streak`}>
                        🔥{streak}
                      </span>
                    )}
                  </div>
                </div>

                {/* A calm, static learner stage keeps the focus tab distinct from StudyGrove. */}
                <div className="lumora-learner-stage">
                  {!loginStageImage&&<div className="lumora-learner-halo" style={{background:`radial-gradient(circle at 50% 42%, ${subjectObj.color}22, ${subjectObj.color}08 55%, transparent 72%)`}}/>}
                  <div className="lumora-learner-art">
                    {loginStageImage
                      ? STARTER_SKIN_IDS.includes(loginSkin.id)?<CharacterFullBody value={{...characterAvatar,model:loginSkin.id.endsWith("woman")?"woman":"man"}} stage={durationStageIndex} style={S.loginStageImage}/>:<ImageAsset src={loginStageImage} alt={`${loginSkin.name} ${loginSkin.progressionStages?.[durationStageIndex]||"stage preview"}`} fetchPriority="high" style={S.loginStageImage}/>
                      : <TreeSVG progress={0.85} color={subjectObj.color} paused={false} large skin={activeSkin} enhance={enhancements[activeSkin]||0}/>
                    }
                  </div>
                  {!loginStageImage&&<div className="lumora-learner-mound" style={{background:`radial-gradient(ellipse at 50% 30%, ${subjectObj.color}26, ${subjectObj.color}12 60%, transparent 75%)`}}/>}
                </div>

                {/* Weekly target progress (only if set) */}
                {targets[subject]>0 && (()=> {
                  const goalSecs = targets[subject]*3600;
                  const doneSecs = weekSubjSecs[subject]||0;
                  const pct = Math.min(doneSecs/goalSecs, 1);
                  return (
                    <div style={S.focusMeta}>
                      <span style={S.focusMetaItem}>This week · {subjectObj.label}</span>
                      <span style={S.focusMetaItem}>
                        <span style={S.metaTrack}><span style={{...S.metaFill,width:`${pct*100}%`,background:subjectObj.color}}/></span>
                        <b style={{color:pct>=1?subjectObj.color:"#888"}}>{fmtHrs(doneSecs)}/{targets[subject]}h</b>
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
            <div className="lumora-focus-action">
              {timerStyle==="standard"&&mode==="timer"&&loginStageImage&&<div role="status" aria-live="polite" className="lumora-stage-progress">Stage {durationStageIndex+1} of 5 · {loginSkin.progressionStages?.[durationStageIndex]} <span style={{opacity:.75}}>· {FOCUS_STAGE_RANGES[durationStageIndex]}</span></div>}
              <div className="lumora-timer-copy">
                <div className="lumora-timer-value" style={S.timerDisplay}>
                  {timerStyle==="pomodoro"?fmt(pomodoro.focusLengthMinutes*60):mode==="timer"?fmt(duration):"00:00"}
                </div>
                {otherTabActive||(!isIOSWebView&&!LAUNCH_SERVICES_ENABLED)
                  ? <div className="lumora-timer-description" id="lumora-study-status" role="status">
                    {otherTabActive?"A session is running in another tab.":"Session saving is unavailable in this build."}
                  </div>
                  : timerStyle==="pomodoro"&&<div className="lumora-timer-description">
                    {pomodoro.plannedRounds===1?"1 focus round":pomodoro.plannedRounds+" focus rounds"} · {pomodoro.breakLengthMinutes} min breaks
                  </div>}
              </div>
              {timerStyle==="standard"&&mode==="timer"&&(
                <div style={S.durationSliderWrap} className="lumora-duration-control">
                  <div style={S.durationScale}><span>5 min</span><span>3 hr</span></div>
                  <input className="sg-duration-slider" type="range" min="5" max="180" step="5"
                    value={Math.round(duration/60)} aria-label="Study duration in minutes"
                    aria-valuetext={`${Math.round(duration/60)} minutes`}
                    style={{"--sg-slider-color":subjectObj.color,"--sg-slider-progress":`${((duration/60-5)/175)*100}%`}}
                    onChange={event=>{setDuration(Number(event.target.value)*60);setElapsed(0);}}/>

                </div>
              )}

              <button className="sg-plant-btn" style={{...S.plantBtn,background:otherTabActive?"#B7BDB4":`linear-gradient(135deg,${subjectObj.color},var(--sg-theme-accent-strong,#2D6A4F))`,...(otherTabActive?{cursor:"not-allowed"}:{})}}
                onClick={startSession} disabled={otherTabActive||(!isIOSWebView&&!LAUNCH_SERVICES_ENABLED)}
                aria-describedby={otherTabActive||(!isIOSWebView&&!LAUNCH_SERVICES_ENABLED)?"lumora-study-status":undefined}>
                <span className="timer-state" key={timerStyle}>{timerStyle==="pomodoro"?"Start Pomodoro":"Start Learning"}</span>
              </button>
              {timerStyle!=="pomodoro"&&<small style={{display:"block",textAlign:"center",fontSize:12,color:"var(--sg-theme-muted,#686069)"}}>Sessions save automatically at six hours.</small>}
              {queueRows.length>0&&<div role="status" style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"center",gap:10,fontSize:13,padding:"8px 0"}}><span>{queueRows.filter(row=>!row.error).length>0? `${queueRows.filter(row=>!row.error).length} session(s) waiting to sync`:"Some sessions need attention."}</span><button type="button" style={{...fs.endBtn,flex:"none",padding:"8px 14px"}} onClick={()=>setShowSessions(true)}>My Sessions</button></div>}
            </div>
          </>}

          {(tab==="leaderboard"||boardOpenedUser===user)&&(
            <div hidden={tab!=="leaderboard"} style={{...S.boardView,...(tab!=="leaderboard"?{display:"none"}:{})}} key="view-board">
              <StudyingNow presence={presence} currentUser={user}/>
              <MemoLeaderboardHub currentUser={user} subjects={subjects} currentWeekKey={studyWeekKey} network={friendNetwork}
                onOpenProfile={openStudyProfile} onRetryNetwork={()=>setFriendNetworkAttempt(attempt=>attempt+1)}
                premiumActive={monetization.premium} premiumKnown={monetization.premiumKnown}
                onPremium={()=>{premiumOrigin.current=null;setShowPremium(true);}}/>
            </div>
          )}

          {tab==="planner"&&(
            <div style={S.boardView} className="sg-view-anim lumora-planner-view" key="view-planner">
              <div className="lumora-planner-heading">
                <span>STUDY PLANNER</span>
                <h2>Plan what comes next</h2>
                <p>Keep assessments and study tasks together, then return to Focus when you're ready.</p>
              </div>
              <ExamBanner exams={exams} subjects={subjects} loading={!prefsReady} error={assessmentError}
                onEdit={index=>{setEditingAssessmentIndex(index);setShowExamModal(true);}}
                onAdd={()=>{setEditingAssessmentIndex(null);setShowExamModal(true);}}
                onChange={handleSaveExams}/>
              <ChecklistCard tasks={tasks} loading={tasksLoading} error={tasksError}
                subjects={subjects} selectedTaskId={selectedTaskId}
                onSelect={chooseTask} onCreate={createTask} onUpdate={updateTask} onDelete={deleteTask}/>
            </div>
          )}

          {tab==="stats"&&(
            <div style={S.boardView} className="sg-view-anim" key="view-stats">
              <StatsPage user={user} initialHistory={history} subjects={subjects} targets={targets} milestones={MILESTONE_STAGES} friends={friendNetwork.friends}
                onPlan={({subjectId,minutes})=>{
                  if(running||paused){showToast("Finish your current session before setting up another.");return;}
                  if(subjects.some(item=>item.id===subjectId)){setSubject(subjectId);lsSetR(LS_SUBJECT,subjectId);}
                  setTimerStyle("standard");lsSetR(LS_TIMER_STYLE,"standard");
                  setMode("timer");lsSetR(LS_MODE,"timer");setDuration(minutes*60);setElapsed(0);setTab("timer");
                }}/>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = {
  app:{minHeight:"100vh",background:"var(--sg-shell-surface,#F5F7F2)",fontFamily:"'Noto Color Emoji','Inter','Segoe UI',sans-serif",maxWidth:440,margin:"0 auto",position:"relative",backdropFilter:"blur(8px)",WebkitBackdropFilter:"blur(8px)",borderLeft:"1px solid rgba(255,255,255,.32)",borderRight:"1px solid rgba(255,255,255,.32)",boxShadow:"0 0 34px rgba(24,45,31,.08)"},
  header:{display:"flex",justifyContent:"space-between",alignItems:"center",minHeight:64,padding:"14px 18px 12px"},
  logo:{fontSize:20,fontWeight:700,color:"var(--sg-theme-accent-strong,#2D6A4F)",letterSpacing:"-0.3px"},
  userChip:{fontSize:11,color:"#555",background:"var(--sg-theme-neutral,#fff)",border:"1px solid #e0e0e0",borderRadius:20,padding:"4px 9px"},
  coinChip:{fontSize:13,color:"#B8860B",background:"linear-gradient(180deg,#FFFBEF,#FFF4D6)",border:"1px solid #F0D875",borderRadius:22,padding:"7px 13px",fontWeight:700,boxShadow:"0 1px 2px rgba(184,134,11,0.12)"},
  menuBtn:{position:"relative",display:"flex",alignItems:"center",justifyContent:"center",width:38,height:38,background:"transparent",border:"none",borderRadius:0,padding:0,cursor:"pointer",boxShadow:"none"},
  menuAvatar:{width:22,height:22,borderRadius:"50%",background:"var(--sg-theme-accent-strong,#2D6A4F)",color:"#fff",fontSize:11,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0},
  logoutBtn:{background:"var(--sg-theme-neutral,#fff)",border:"1px solid #e0e0e0",borderRadius:20,padding:"4px 8px",fontSize:12,cursor:"pointer",color:"#888",lineHeight:1},
  nav:{display:"flex",gap:4,padding:"10px 12px 8px",borderBottom:"1px dotted #C6D4C3"},
  navBtn:{flex:1,padding:"8px 0",border:"none",background:"transparent",borderRadius:10,fontSize:12,fontWeight:500,color:"#888",cursor:"pointer"},
  navBtnActive:{background:"var(--sg-theme-panel-solid,#fff)",color:"var(--sg-theme-accent-strong,#2D6A4F)",fontWeight:700,boxShadow:"0 3px 12px var(--sg-theme-shadow,rgba(0,0,0,.08))"},
  modeRow:{display:"flex",gap:8,marginBottom:12},
  modeBtn:{flex:1,padding:"8px 0",border:"1.5px solid #E0E8DC",background:"var(--sg-theme-neutral,#fff)",borderRadius:20,fontSize:13,fontWeight:500,color:"#888",cursor:"pointer"},
  modeBtnActive:{fontWeight:700},
  subjectGrid:{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:10},
  subjLabelRow:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8},
  subjLabelTitle:{fontSize:12,fontWeight:700,color:"#888",textTransform:"uppercase",letterSpacing:"0.5px"},
  subjActionBtn:{fontSize:11,fontWeight:600,color:"#888",background:"var(--sg-theme-neutral,#fff)",border:"1px solid #E0E8DC",borderRadius:16,padding:"4px 10px",cursor:"pointer"},
  subjFadeL:{position:"absolute",left:0,top:0,bottom:6,width:24,background:"linear-gradient(to right,#F5F7F2,rgba(245,247,242,0))",pointerEvents:"none"},
  subjFadeR:{position:"absolute",right:0,top:0,bottom:6,width:24,background:"linear-gradient(to left,#F5F7F2,rgba(245,247,242,0))",pointerEvents:"none"},
  subjPill:{display:"flex",alignItems:"center",gap:7,padding:"12px 16px",border:"1.5px solid #E0E8DC",background:"var(--sg-theme-neutral,#fff)",borderRadius:24,cursor:"pointer",color:"#666",fontWeight:500,whiteSpace:"nowrap",transition:"all 0.15s"},
  subjDot:{width:8,height:8,borderRadius:"50%",flexShrink:0},
  targetCard:{background:"var(--sg-theme-neutral,#fff)",borderRadius:14,padding:"12px 14px",marginBottom:12,boxShadow:"0 1px 3px rgba(0,0,0,0.05)"},
  targetTop:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8},
  targetLabel:{fontSize:12,fontWeight:600,color:"#888"},
  targetVal:{fontSize:13,fontWeight:700},
  targetTrack:{height:7,background:"#EEF2EC",borderRadius:8,overflow:"hidden"},
  targetFill:{height:"100%",borderRadius:8,transition:"width 0.5s ease"},
  subjectBtn:{display:"flex",flexDirection:"column",alignItems:"center",padding:"9px 4px",border:"1.5px solid #E0E8DC",background:"var(--sg-theme-neutral,#fff)",borderRadius:12,cursor:"pointer"},
  subjectBtnActive:{fontWeight:600},
  addSubjectBtn:{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"9px 4px",border:"1.5px dashed #C8D8C4",background:"var(--sg-theme-neutral,#f9fbf8)",borderRadius:12,cursor:"pointer",fontSize:20,color:"#888",minHeight:56},
  loginStageImage:{width:182,height:228,objectFit:"contain",objectPosition:"center bottom"},
  todayWrap:{position:"relative",zIndex:3,display:"flex",flexDirection:"column",alignItems:"center",marginBottom:2},
  todayLabel:{fontSize:10,fontWeight:700,letterSpacing:"1.6px",textTransform:"uppercase"},
  todayTime:{fontSize:26,fontWeight:800,letterSpacing:"-0.5px",transition:"color 0.3s"},
  streakChip:{fontSize:12.5,fontWeight:800,color:"#B0B8B0",background:"#F5F7F2",border:"1.5px solid #E8ECE6",borderRadius:14,padding:"3px 9px",letterSpacing:"-0.2px",transition:"all 0.3s"},
  streakChipLit:{color:"#B8741A",background:"linear-gradient(180deg,#FFF4E0,#FFE9C4)",borderColor:"#F4C04B"},
  timerDisplay:{textAlign:"center",fontSize:48,fontWeight:800,letterSpacing:"-2px",margin:"0 0 4px"},
  durationSliderWrap:{width:"min(100%,330px)",margin:"0 auto 18px",padding:"4px 3px 6px"},
  durationScale:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,fontSize:10.5,color:"#A3AAA1",marginBottom:11},
  plantBtn:{display:"block",width:"100%",marginTop:8,padding:"16px 0",border:"none",borderRadius:16,fontSize:17,fontWeight:800,color:"#fff",cursor:"pointer",boxShadow:"0 4px 20px rgba(0,0,0,0.15)",letterSpacing:"-0.3px"},
  // ── Calm Focus layout ──
  segWrap:{display:"flex",gap:3,background:"var(--sg-theme-control-track,#EAF0E8)",borderRadius:22,padding:3,marginBottom:12},
  segBtn:{flex:1,padding:"8px 0",border:"none",background:"transparent",borderRadius:20,fontSize:13,fontWeight:700,color:"#8A968A",cursor:"pointer",transition:"all 0.2s"},
  modePickBtn:{display:"flex",alignItems:"center",justifyContent:"center",gap:8,width:"100%",padding:"14px 0",border:"1.5px solid var(--sg-theme-border,#E0E8DC)",background:"var(--sg-theme-panel-solid,#fff)",borderRadius:24,fontSize:15,fontWeight:700,color:"var(--sg-theme-text,#444)",cursor:"pointer"},
  modeChev:{fontSize:14,color:"#aaa",transition:"transform 0.2s",lineHeight:1},
  modeBackdrop:{position:"fixed",inset:0,zIndex:40},
  modePop:{position:"absolute",top:"calc(100% + 6px)",left:0,right:0,background:"var(--sg-theme-neutral,#fff)",borderRadius:16,padding:6,boxShadow:"0 8px 28px rgba(0,0,0,0.16)",border:"1px solid #EEF2EC",zIndex:50},
  modeOpt:{display:"flex",alignItems:"center",gap:11,width:"100%",padding:"11px 12px",border:"none",background:"transparent",borderRadius:12,cursor:"pointer",textAlign:"left"},
  modeOptLbl:{display:"block",fontSize:14,fontWeight:700},
  modeOptDesc:{display:"block",fontSize:11,color:"#aaa",marginTop:1},
  pomodoroSetup:{background:"rgba(255,255,255,.72)",border:"1px solid #E1E9DE",borderRadius:14,padding:"9px 10px 10px",marginBottom:12},
  pomodoroOptions:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap",marginTop:9},
  pomodoroOption:{display:"inline-flex",alignItems:"center",gap:6,minHeight:32,fontSize:10.5,fontWeight:650,color:"#68736A",cursor:"pointer"},
  focusCore:{display:"flex",flexDirection:"column",marginTop:2,minHeight:0},
  focusMeta:{display:"flex",alignItems:"center",justifyContent:"center",gap:16,marginTop:14,flexWrap:"wrap"},
  focusMetaItem:{display:"flex",alignItems:"center",gap:7,fontSize:12.5,color:"#999",fontWeight:600},
  metaTrack:{width:54,height:5,background:"#EEF2EC",borderRadius:6,overflow:"hidden"},
  metaFill:{height:"100%",borderRadius:6,transition:"width 0.5s ease"},
  boardView:{padding:"16px 16px 40px"},
  rewardCard:{background:"linear-gradient(180deg,#FFFDF7,#FFF9E9)",border:"1px solid #F0E1B8",borderRadius:15,padding:"12px 12px 10px",margin:"10px 0 12px"},
  rewardCardTop:{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:9},
  rewardCardTitle:{fontSize:11,fontWeight:750,color:"#786434",textTransform:"uppercase",letterSpacing:".6px"},
  rewardCycleBadge:{fontSize:9.5,fontWeight:700,color:"#84713B",background:"rgba(255,255,255,.72)",border:"1px solid rgba(205,174,94,.28)",borderRadius:20,padding:"3px 7px",whiteSpace:"nowrap"},
  rewardPrizeRow:{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:7},
  rewardPrize:{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",background:"rgba(255,255,255,.78)",border:"1px solid rgba(205,174,94,.25)",borderRadius:11,padding:"8px 4px",minHeight:62},
  rewardPrizeSkin:{background:"linear-gradient(180deg,rgba(244,239,255,.92),rgba(255,255,255,.82))",border:"1px solid rgba(145,115,194,.28)"},
  rewardMedal:{fontSize:18,lineHeight:1},
  rewardPlace:{fontSize:10.5,fontWeight:700,color:"#7C704F",marginTop:4},
  rewardCoins:{fontSize:11,fontWeight:800,color:"#A77711",marginTop:2},
  rewardSkin:{fontSize:10.5,fontWeight:800,color:"#7356A8",marginTop:3,textAlign:"center",lineHeight:1.15},
  rewardHint:{fontSize:10,color:"#A2946F",textAlign:"center",marginTop:8},
  weekNav:{display:"grid",gridTemplateColumns:"64px minmax(0,1fr) 64px",alignItems:"center",gap:5,background:"#EEF4EC",border:"1px solid #DDE7D9",borderRadius:14,padding:5,margin:"0 0 10px"},
  weekNavBtn:{minWidth:0,height:38,display:"flex",alignItems:"center",justifyContent:"center",gap:3,padding:"0 6px",border:"1px solid #D8E3D5",borderRadius:10,background:"var(--sg-theme-neutral,#fff)",color:"var(--sg-theme-accent-strong,#456451)",fontSize:10.5,fontWeight:750,lineHeight:1,cursor:"pointer",boxShadow:"0 1px 2px rgba(31,57,39,.05)"},
  weekNavArrow:{fontSize:18,fontWeight:500,lineHeight:.8,marginTop:-1},
  weekNavBtnDisabled:{opacity:.3,cursor:"default",boxShadow:"none",background:"rgba(255,255,255,.55)"},
  weekNavCenter:{minWidth:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",lineHeight:1.1},
  weekNavLabel:{fontSize:13.5,fontWeight:750,color:"#263C2E",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:"100%"},
  weekNavRange:{fontSize:9.5,fontWeight:600,color:"#879289",marginTop:3},
  toggleRow:{display:"flex",gap:3,marginBottom:14,background:"var(--sg-theme-control-track,#EAF0E8)",borderRadius:12,padding:3},
  toggleBtn:{flex:1,padding:"8px 0",border:"none",background:"transparent",borderRadius:9,fontSize:13,fontWeight:600,color:"var(--sg-theme-muted,#8A968A)",cursor:"pointer",transition:"all 0.2s"},
  toggleBtnActive:{background:"var(--sg-theme-neutral,#fff)",color:"var(--sg-theme-accent-strong,#2D6A4F)",fontWeight:700,boxShadow:"0 1px 4px rgba(0,0,0,0.10)"},
  boardRow:{display:"flex",alignItems:"center",background:"var(--sg-theme-neutral,#fff)",borderRadius:12,padding:"12px 14px",marginBottom:8,boxShadow:"0 1px 3px rgba(0,0,0,0.05)"},
  boardRowMe:{border:"2px solid var(--sg-theme-accent,#56B68B)",background:"var(--sg-theme-accent-wash,#F0FBF6)"},
  boardRank:{width:32,fontSize:18,textAlign:"center"},
  empty:{textAlign:"center",color:"#aaa",fontSize:14,marginTop:40},
  onboardingWelcome:{minHeight:"100dvh",background:"#fff",color:"#2B1D2F",display:"flex",justifyContent:"center",fontFamily:"inherit"},
  onboardingWelcomeInner:{width:"100%",maxWidth:520,minHeight:"100dvh",boxSizing:"border-box",padding:"max(clamp(42px,8dvh,76px),calc(env(safe-area-inset-top) + 14px)) max(24px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left))",display:"flex",flexDirection:"column",alignItems:"center",overflow:"hidden"},
  onboardingWelcomeCopy:{width:"100%",maxWidth:410,textAlign:"center",position:"relative",zIndex:1},
  onboardingEyebrow:{display:"block",fontSize:12,fontWeight:800,letterSpacing:"0.18em",color:"#9A5CAF",marginBottom:10},
  onboardingTitle:{fontSize:"clamp(42px,11vw,58px)",lineHeight:.98,fontWeight:850,letterSpacing:"-0.055em",color:"#3B0A4A",margin:"0 0 20px"},
  onboardingBody:{fontSize:"clamp(14px,3.7vw,16px)",lineHeight:1.55,fontWeight:500,color:"#75677A",margin:0},
  onboardingMascotWrap:{flex:"1 1 260px",minHeight:220,width:"min(100%,410px)",display:"flex",alignItems:"flex-end",justifyContent:"center",margin:"18px 0 8px",overflow:"hidden"},
  onboardingMascot:{display:"block",width:"min(100%,390px)",height:"100%",maxHeight:390,objectFit:"contain",objectPosition:"center bottom",mixBlendMode:"multiply"},
  onboardingNextButton:{flex:"0 0 auto",width:"100%",maxWidth:410,minHeight:56,padding:"0 21px",border:0,borderRadius:16,background:"linear-gradient(135deg,#5B1B6B,#7C3E8E)",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",gap:10,fontSize:17,fontWeight:800,letterSpacing:"0.01em",cursor:"pointer",boxShadow:"0 10px 24px rgba(91,27,107,.2)",WebkitTapHighlightColor:"transparent"},
  onboardingNextButtonDisabled:{background:"#E8DEE9",color:"#9A8D9D",cursor:"not-allowed",boxShadow:"none"},
  onboardingNextArrow:{fontSize:22,lineHeight:1,marginTop:-1},
  onboardingActions:{width:"100%",maxWidth:410,display:"flex",alignItems:"stretch",gap:10,marginTop:16},
  onboardingBackButton:{flex:"0 0 clamp(88px,27vw,116px)",minHeight:56,display:"flex",alignItems:"center",justifyContent:"center",gap:7,padding:"0 16px",border:"1.5px solid #D9C7DE",borderRadius:16,background:"#fff",color:"#5B1B6B",fontSize:15,fontWeight:800,cursor:"pointer",WebkitTapHighlightColor:"transparent"},
  onboardingBackArrow:{fontSize:21,lineHeight:1,marginTop:-2},
  onboardingQuestionInner:{width:"100%",maxWidth:520,minHeight:"100dvh",boxSizing:"border-box",padding:"max(clamp(30px,5dvh,52px),calc(env(safe-area-inset-top) + 14px)) max(24px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left))",display:"flex",flexDirection:"column",alignItems:"center"},
  onboardingQuestionCopy:{width:"100%",maxWidth:410,textAlign:"center"},
  onboardingQuestionTitle:{fontSize:"clamp(24px,5.8vw,29px)",lineHeight:1.18,fontWeight:850,letterSpacing:"-0.03em",color:"#3B0A4A",margin:0},
  onboardingQuestionMascotWrap:{width:"100%",height:"clamp(150px,34dvh,320px)",display:"flex",alignItems:"flex-end",justifyContent:"center",margin:"12px 0 14px",overflow:"hidden"},
  onboardingQuestionMascot:{display:"block",width:"min(100%,320px)",height:"100%",objectFit:"contain",objectPosition:"center bottom",mixBlendMode:"multiply"},
  onboardingOptions:{width:"100%",maxWidth:410,display:"flex",flexDirection:"column",gap:9},
  onboardingOption:{width:"100%",minHeight:50,padding:"10px 14px 10px 17px",border:"1.5px solid #E5D8E9",borderRadius:14,background:"#fff",color:"#3D3041",display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,fontSize:15,fontWeight:700,textAlign:"left",cursor:"pointer",boxShadow:"0 2px 8px rgba(59,10,74,.045)",WebkitTapHighlightColor:"transparent"},
  onboardingOptionSelected:{borderColor:"#7A3B8C",background:"#F7F0F9",color:"#3B0A4A",boxShadow:"0 0 0 2px rgba(91,27,107,.1)"},
  onboardingRadio:{width:22,height:22,borderRadius:"50%",border:"1.5px solid #CCB8D1",display:"grid",placeItems:"center",flex:"0 0 auto",fontSize:13,fontWeight:900,color:"#fff"},
  onboardingRadioSelected:{borderColor:"#5B1B6B",background:"#5B1B6B"},
  onboardingOtherInput:{width:"100%",maxWidth:410,boxSizing:"border-box",marginTop:9,padding:"13px 15px",border:"1.5px solid #7A3B8C",borderRadius:13,background:"#fff",color:"#342738",fontSize:15,outline:"none",boxShadow:"0 0 0 3px rgba(91,27,107,.1)"},
  loginWrap:{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",background:"linear-gradient(160deg,#EFE1F3 0%,#FBF8FC 60%)",padding:20},
  loginCard:{background:"var(--sg-theme-neutral,#fff)",borderRadius:24,padding:"40px 32px",width:"100%",maxWidth:340,boxShadow:"0 8px 32px rgba(91,27,107,0.12)",textAlign:"center"},
  loginTitle:{fontSize:28,fontWeight:800,color:"#3B0A4A",margin:"0 0 6px",letterSpacing:"-0.5px"},
  loginSub:{fontSize:14,color:"#888",margin:"0 0 24px"},
  loginHint:{fontSize:11,color:"#bbb",margin:"6px 0 16px",lineHeight:1.6,textAlign:"center"},
  input:{display:"block",width:"100%",padding:"12px 14px",border:"1.5px solid #E8DDEB",borderRadius:12,fontSize:15,outline:"none",boxSizing:"border-box",marginBottom:8},
  inputErr:{borderColor:"#E07B54"},
  errText:{color:"#E07B54",fontSize:12,margin:"0 0 8px",textAlign:"left"},
  primaryBtn:{display:"block",width:"100%",padding:"14px 0",background:"#5B1B6B",color:"#fff",border:"none",borderRadius:14,fontSize:16,fontWeight:700,cursor:"pointer",marginTop:8},
  linkBtn:{display:"block",width:"100%",background:"none",border:"none",color:"#9A5CAF",fontSize:13,fontWeight:600,cursor:"pointer",marginTop:12,padding:"4px 0"},
  recBox:{background:"#FBF7FC",border:"1px solid #E8DDEB",borderRadius:12,padding:"12px",margin:"4px 0 8px",textAlign:"left"},
  recHint:{fontSize:11,color:"#888",margin:"0 0 8px",lineHeight:1.5},
  recSelect:{width:"100%",padding:"10px",border:"1.5px solid #E8DDEB",borderRadius:10,fontSize:13,marginBottom:8,outline:"none",background:"var(--sg-theme-neutral,#fff)",color:"#333"},
  toast:{position:"fixed",left:"50%",transform:"translateX(-50%)",background:"#1a1a2e",color:"#fff",padding:"10px 20px",borderRadius:24,fontSize:13,fontWeight:500,boxShadow:"0 4px 16px rgba(0,0,0,0.2)",zIndex:400},
};
