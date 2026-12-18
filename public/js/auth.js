import { auth, db } from "./firebase-config.js";
import { trackEvent, trackPageView } from "./analytics.js";
import { doc, getDoc, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signInWithRedirect,
  getRedirectResult,
  getAdditionalUserInfo,
  linkWithCredential,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js";

import {
  TERMS_VERSION,
  REDIRECT_NEXT_STORAGE_KEY,
  GOOGLE_OAUTH_SCOPES,
  resolveNextPath,
  shouldUseRedirect,
  needsTermsAcceptance,
  buildUserDocumentMerge,
  getFriendlyAuthError,
  isUserCancelledAuth,
  getAuthStrings,
  buildGoogleAuthDiagnostic,
  isPostLoginGoogleStage,
  completeGoogleProfileBootstrap
} from "./auth-google-core.mjs";

import {
  buildActionCodeSettings,
  getVerificationStrings
} from "./email-verification-core.mjs";

let locale = "en";
try {
  if (localStorage.getItem("ofek-ai-language") === "he") locale = "he";
} catch { /* Continue with the default language when browser storage is blocked. */ }
const he = locale === "he";
const embeddedBrowser = /Instagram|FBAN|FBAV|TikTok|musical_ly|BytedanceWebview/i.test(navigator.userAgent);
const strings = getAuthStrings(locale);
const verificationStrings = getVerificationStrings(locale);
const actionCodeSettings = buildActionCodeSettings(window.location.origin, { localDevelopment: Boolean(auth.emulatorConfig) });

// Firebase's own emailed templates (verification, password reset) render in
// whatever language this is set to — must be set before either is
// triggered so the recipient gets a template matching the app's language,
// not always English.
auth.languageCode = locale;

// The requested destination survives a full-page signInWithRedirect round
// trip via sessionStorage — the ?next= query string is gone by the time the
// provider navigates back to this page.
const requestedNext = new URLSearchParams(window.location.search).get("next");
const storedNext = safeSessionGet(REDIRECT_NEXT_STORAGE_KEY);
const nextPath = resolveNextPath(requestedNext || storedNext);

const loginTab =
  document.getElementById("loginTab");

const signupTab =
  document.getElementById("signupTab");

const submitButton =
  document.getElementById("submitButton");

const passwordInput =
  document.getElementById("password");

const emailInput =
  document.getElementById("email");

const displayNameInput =
  document.getElementById("displayName");

const nameGroup =
  document.getElementById("nameGroup");

const authForm =
  document.getElementById("authForm");

const authMessage =
  document.getElementById("authMessage");
const termsGroup = document.getElementById("termsGroup");
const termsAccepted = document.getElementById("termsAccepted");
const rememberMeInput = document.getElementById("rememberMe");

const googleButton = document.getElementById("googleButton");
const googleButtonLabel = document.getElementById("googleButtonLabel");
const authSeparator = document.getElementById("authSeparator");

const termsGatePanel = document.getElementById("termsGatePanel");
const termsGateAccepted = document.getElementById("termsGateAccepted");
const termsGateSubmit = document.getElementById("termsGateSubmit");
const termsGateCancel = document.getElementById("termsGateCancel");
const termsGateMessage = document.getElementById("termsGateMessage");

const linkAccountPanel = document.getElementById("linkAccountPanel");
const linkEmail = document.getElementById("linkEmail");
const linkPassword = document.getElementById("linkPassword");
const linkSubmit = document.getElementById("linkSubmit");
const linkCancel = document.getElementById("linkCancel");
const linkMessage = document.getElementById("linkMessage");

const forgotPasswordLink = document.getElementById("forgotPasswordLink");
const forgotPasswordPanel = document.getElementById("forgotPasswordPanel");
const forgotPasswordEmail = document.getElementById("forgotPasswordEmail");
const forgotPasswordSubmit = document.getElementById("forgotPasswordSubmit");
const forgotPasswordCancel = document.getElementById("forgotPasswordCancel");
const forgotPasswordMessage = document.getElementById("forgotPasswordMessage");

let currentMode = "login";
let authenticationCompleted = false;
let signupCompletionTracked = false;
// True from the moment a Google flow starts until it either redirects into
// the product or is fully cancelled. While it's set, the onAuthStateChanged
// guard must NOT redirect: a first-time Google user IS signed in but has not
// accepted the terms yet, and redirecting them would both bypass the gate and
// create an auth.html -> dashboard -> auth.html loop.
let googleFlowInProgress = false;
// Set once a popup has been blocked, so the next attempt goes straight to the
// redirect flow instead of silently failing the same way again.
let preferRedirectFallback = false;
// The Google credential recovered from an account-collision error, held only
// in memory for the duration of the linking flow.
let pendingGoogleCredential = null;
// The authenticated-but-not-yet-cleared user held between showing the terms
// gate and the user accepting it.
let pendingProfile = null;
let googleAuthStage = "redirect_result";
const localAuthDiagnosticsEnabled = ["localhost", "127.0.0.1"].includes(window.location.hostname);

function setGoogleAuthStage(stage) {
  googleAuthStage = stage;
}

function reportGoogleAuthDiagnostic(error, user = auth.currentUser) {
  const diagnostic = buildGoogleAuthDiagnostic({
    stage: googleAuthStage,
    errorCode: error?.code,
    userPresent: Boolean(user?.uid)
  });

  if (localAuthDiagnosticsEnabled) {
    console.debug("Google authentication diagnostic:", diagnostic);
    return diagnostic;
  }

  // Production deliberately receives only the stable classification. Never
  // log the raw Firebase error, credential, token, user object or provider
  // response in a browser console.
  console.error(
    isPostLoginGoogleStage(diagnostic.stage)
      ? "Google post-login initialization failed."
      : "Google authentication failed."
  );
  return diagnostic;
}

trackPageView({ page: "auth" });

function safeSessionGet(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch (error) {
    // Private-mode Safari and some embedded webviews throw on storage access.
    return null;
  }
}

function safeSessionSet(key, value) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch (error) {
    /* Non-fatal: we fall back to the default destination after the redirect. */
  }
}

function safeSessionRemove(key) {
  try {
    window.sessionStorage.removeItem(key);
  } catch (error) {
    /* Non-fatal. */
  }
}

function showMessage(text, type) {
  authMessage.textContent = text;
  authMessage.className = `message ${type}`;
}

function trackSignupCompletion(method) {
  // Local handoff only; never send the account preference to analytics.
  try { if (auth.currentUser?.uid) sessionStorage.setItem('fp_personalization_onboarding_uid', auth.currentUser.uid); } catch {}
  if (signupCompletionTracked) return;
  signupCompletionTracked = true;
  trackEvent("signup_completed", { method });
}

function clearMessage() {
  authMessage.textContent = "";
  authMessage.className = "message";
}

function showPanelMessage(element, text, type) {
  if (!element) return;
  element.textContent = text;
  element.className = `message ${type}`;
}

function revealPage() {
  document.body.classList.remove("auth-checking");
}

function changeMode(mode) {
  currentMode = mode;

  const isLogin = mode === "login";

  loginTab.classList.toggle(
    "active",
    isLogin
  );

  signupTab.classList.toggle(
    "active",
    !isLogin
  );

  nameGroup.classList.toggle(
    "hidden",
    isLogin
  );

  displayNameInput.required = !isLogin;
  termsGroup?.classList.toggle("hidden", isLogin);
  document.querySelector(".forgot-password-row").hidden = !isLogin;
  document.querySelector(".privacy-note").hidden = !isLogin;
  document.getElementById("signupNotice").hidden = isLogin;
  loginTab.setAttribute("aria-pressed", String(isLogin));
  signupTab.setAttribute("aria-pressed", String(!isLogin));
  if (termsAccepted) {
    termsAccepted.required = !isLogin;
    if (isLogin) termsAccepted.checked = false;
  }

  submitButton.textContent = isLogin
    ? (he ? "כניסה" : "Log in")
    : (he ? "יצירת חשבון" : "Create account");

  passwordInput.autocomplete = isLogin
    ? "current-password"
    : "new-password";

  clearMessage();
}

function getFriendlyError(errorCode) {
  return getFriendlyAuthError(errorCode, locale);
}

// --- Localized labels for the Google/terms/linking UI ---------------------
// Applied at render time from the shared string table so English and Hebrew
// can never drift apart in the markup.
function applyLocalizedLabels() {
  if (googleButtonLabel) googleButtonLabel.textContent = strings.continueWithGoogle;
  if (authSeparator) authSeparator.textContent = strings.orSeparator;

  setTextById("termsGateTitle", strings.termsGateTitle);
  setTextById("termsGateBody", strings.termsGateBody);
  renderTermsGateConsent();
  if (termsGateSubmit) termsGateSubmit.textContent = strings.termsGateAccept;
  if (termsGateCancel) termsGateCancel.textContent = strings.termsGateDecline;

  setTextById("linkTitle", strings.linkTitle);
  setTextById("linkBody", strings.linkBody);
  setTextById("linkPasswordLabel", strings.linkPasswordLabel);
  if (linkSubmit) linkSubmit.textContent = strings.linkSubmit;
  if (linkCancel) linkCancel.textContent = strings.linkCancel;

  if (forgotPasswordLink) forgotPasswordLink.textContent = verificationStrings.forgotPasswordLink;
  setTextById("forgotPasswordTitle", verificationStrings.forgotPasswordTitle);
  setTextById("forgotPasswordBody", verificationStrings.forgotPasswordBody);
  setTextById("forgotPasswordEmailLabel", verificationStrings.forgotPasswordEmailLabel);
  if (forgotPasswordSubmit) forgotPasswordSubmit.textContent = verificationStrings.forgotPasswordSubmit;
  if (forgotPasswordCancel) forgotPasswordCancel.textContent = verificationStrings.forgotPasswordCancel;

  if (he) {
    document.documentElement.dir = "rtl";
    document.documentElement.lang = "he";
    document.title = "כניסה והרשמה | FuelPhysique";
    document.querySelector(".brand p").textContent = "תוכניות אימון ותזונה אישיות ומעקב אחר ההתקדמות שלך במקום אחד.";
    const privacyNote = document.querySelector(".privacy-note");
    privacyNote.firstChild.textContent = "תוכניות האימון, התפריטים, יומן התזונה וההתקדמות נשמרים בחשבון שלך. ";
    privacyNote.querySelector("a").textContent = "תנאי השימוש והצהרת הבריאות";
    loginTab.textContent = "כניסה";
    signupTab.textContent = "הרשמה";
    for (const [id, label] of Object.entries({displayName:"שם מלא", email:"כתובת אימייל", password:"סיסמה", linkEmail:"כתובת אימייל"})) {
      document.querySelector('label[for="' + id + '"]').textContent = label;
    }
    displayNameInput.placeholder = "שם פרטי ומשפחה";
    passwordInput.placeholder = "לפחות 6 תווים";
    document.getElementById("linkPassword").placeholder = "הסיסמה שלך";
    document.querySelector(".remember-consent span").textContent = "לזכור אותי במכשיר הזה";
  }
  changeMode(currentMode);
  const hint = document.getElementById("embeddedHint");
  if (embeddedBrowser) {
    hint.hidden = false;
    hint.textContent = he
      ? "אם הכניסה עם Google לא עובדת כאן, נסו אימייל. במעבר לדפדפן אחר הטיוטה עשויה להישאר כאן."
      : "If Google sign-in is unavailable, try email. Your draft may stay here if you switch browsers.";
  }
}

// Rebuilds the consent sentence from localized text nodes with the terms
// link in the middle. Built from DOM nodes rather than an HTML string so no
// markup is ever injected, and so each locale can place the link where its
// own sentence structure needs it.
function renderTermsGateConsent() {
  function policyLink(url, text) {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = text;
    return link;
  }
  for (const id of ["termsGateCheckboxLabel", "signupConsent"]) {
    document.getElementById(id).replaceChildren(
      strings.termsGateCheckboxBefore,
      policyLink("/terms.html", he ? "תנאי השימוש והצהרת הבריאות" : "Terms and Health Disclaimer"),
      he ? " ואת " : " and the ",
      policyLink("/privacy.html", he ? "מדיניות הפרטיות" : "Privacy Notice"),
      strings.termsGateCheckboxAfter
    );
  }
  for (const id of ["signupNotice", "gateNotice"]) {
    document.getElementById(id).replaceChildren(he
      ? "ההרשמה מגיל 15. מסירת הפרטים לבחירתך. ללא פרטי החובה אי אפשר ליצור חשבון. מפעיל האתר Ofek Zehavi משתמש בהם לניהול החשבון ולשמירת תוכניות באמצעות Firebase של Google. "
      : "For ages 15 and up. Providing details is voluntary. Required fields are needed to create an account. The site operator Ofek Zehavi uses Google Firebase to manage accounts and save plans. ",
      policyLink("/privacy.html#rights", he ? "עיון, תיקון ויצירת קשר" : "Access, correction and contact")
    );
  }
}

function setTextById(id, text) {
  const element = document.getElementById(id);
  if (element && text) element.textContent = text;
}

function setGoogleButtonBusy(isBusy) {
  if (!googleButton) return;
  googleButton.disabled = isBusy;
  if (googleButtonLabel) {
    googleButtonLabel.textContent = isBusy ? strings.googleLoading : strings.continueWithGoogle;
  }
}

const ALL_PANELS = [termsGatePanel, linkAccountPanel, forgotPasswordPanel];

function openPanel(panel) {
  document.body.classList.add("auth-panel-open");
  for (const element of ALL_PANELS) element?.classList.remove("visible");
  panel?.classList.add("visible");
  revealPage();
  const heading = panel?.querySelector("h2");
  if (heading) {
    heading.tabIndex = -1;
    heading.focus();
  }
}

function closePanels() {
  document.body.classList.remove("auth-panel-open");
  for (const element of ALL_PANELS) element?.classList.remove("visible");
}

function redirectToProduct() {
  safeSessionRemove(REDIRECT_NEXT_STORAGE_KEY);
  window.location.replace(nextPath);
}

// --- Shared post-authentication path -------------------------------------
// Runs for every successful Google credential (popup, redirect return, and
// post-linking). Reads the existing profile first so a returning user is
// never re-prompted for terms they already accepted, and so the merge write
// can never blank out a value this provider didn't supply.
async function finalizeGoogleUser(user, { isNewLink = false, isNewUser = false } = {}) {
  const profileRef = doc(db, "users", user.uid);
  const completion = await completeGoogleProfileBootstrap({
    loadProfile: async () => {
      const snapshot = await getDoc(profileRef);
      return snapshot.exists() ? snapshot.data() : null;
    },
    mergeProfile: (existingProfile) => setDoc(profileRef, buildUserDocumentMerge({
      authUser: user,
      existingProfile,
      providerId: GoogleAuthProvider.PROVIDER_ID,
      acceptedTermsVersion: null,
      now: serverTimestamp()
    }), { merge: true }),
    currentTermsVersion: TERMS_VERSION,
    onStage: setGoogleAuthStage
  });
  const { existingProfile } = completion;

  if (completion.profileLoadError) {
    // Prompting once more is the safe failure mode; silently granting access
    // without a recorded acceptance is not. Local diagnostics preserve the
    // stage and Firebase code without leaking the raw exception in production.
    reportGoogleAuthDiagnostic(completion.profileLoadError, user);
  }

  if (completion.status === "terms_required") {
    pendingProfile = { user, existingProfile, isNewLink, isNewUser, providerId: GoogleAuthProvider.PROVIDER_ID };
    openPanel(termsGatePanel);
    showPanelMessage(termsGateMessage, "", "");
    return;
  }

  if (completion.profileMergeError) {
    // Authentication and current Terms acceptance already succeeded. Provider
    // metadata enrichment is best-effort and must not turn a valid Google
    // credential into a false authentication failure.
    reportGoogleAuthDiagnostic(completion.profileMergeError, user);
  }

  authenticationCompleted = true;
  if (isNewUser) trackSignupCompletion('google');
  else trackEvent("login", { method: "google" });
  showMessage(strings.signingIn, "success");
  setGoogleAuthStage("return_redirect");
  redirectToProduct();
}

// --- Google sign-in entry point ------------------------------------------
async function startGoogleSignIn({ forceRedirect = false } = {}) {
  clearMessage();
  googleFlowInProgress = true;
  setGoogleButtonBusy(true);

  const provider = new GoogleAuthProvider();
  // Authentication only. GOOGLE_OAUTH_SCOPES is deliberately empty: Firebase
  // already receives basic profile + email, and this product has no reason to
  // ask for Gmail, Contacts, Drive or Calendar access.
  for (const scope of GOOGLE_OAUTH_SCOPES) provider.addScope(scope);
  // Always let the user pick which Google account to use rather than silently
  // reusing whichever one the browser last signed into.
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    setGoogleAuthStage("persistence");
    await setPersistence(
      auth,
      rememberMeInput?.checked
        ? browserLocalPersistence
        : browserSessionPersistence
    );

    const useRedirect = forceRedirect || preferRedirectFallback || shouldUseRedirect({
      userAgent: window.navigator.userAgent,
      isStandalone: isStandaloneDisplayMode()
    });

    if (useRedirect) {
      // Persist the destination before navigating away — the query string
      // does not survive the provider round trip.
      if (requestedNext) safeSessionSet(REDIRECT_NEXT_STORAGE_KEY, requestedNext);
      setGoogleAuthStage("redirect_start");
      await signInWithRedirect(auth, provider);
      return; // The page navigates; getRedirectResult picks it up on return.
    }

    setGoogleAuthStage("popup");
    const result = await signInWithPopup(auth, provider);
    setGoogleAuthStage("credential_completion");
    await finalizeGoogleUser(result.user, { isNewUser: getAdditionalUserInfo(result)?.isNewUser === true });
  } catch (error) {
    handleGoogleError(error);
    if (forceRedirect) {
      googleFlowInProgress = false;
      revealPage();
    }
  } finally {
    setGoogleButtonBusy(false);
    // googleFlowInProgress stays set while a panel is open so the
    // onAuthStateChanged guard cannot redirect past the terms gate.
    if (!isPanelOpen()) googleFlowInProgress = false;
  }
}

// One Tap is optional: the existing button remains available when Google or
// the browser cannot display it. Reuse the same terms and profile bootstrap.
let oneTapRequested = false;
function offerGoogleOneTap() {
  if (oneTapRequested || auth.emulatorConfig || auth.currentUser || googleFlowInProgress || isPanelOpen()) return;
  oneTapRequested = true;
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.async = true;
  script.onload = () => {
    if (auth.currentUser || googleFlowInProgress || isPanelOpen() || !window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: "644398760036-7p2v9d9iqep1jdd9fv7qfpdej2q5i215.apps.googleusercontent.com",
      auto_select: false,
      callback: async ({ credential }) => {
        if (!credential || auth.currentUser || googleFlowInProgress || isPanelOpen()) return;
        googleFlowInProgress = true;
        setGoogleButtonBusy(true);
        try {
          await setPersistence(auth, rememberMeInput?.checked ? browserLocalPersistence : browserSessionPersistence);
          const result = await signInWithCredential(auth, GoogleAuthProvider.credential(credential));
          await finalizeGoogleUser(result.user, { isNewUser: getAdditionalUserInfo(result)?.isNewUser === true });
        } catch (error) {
          handleGoogleError(error);
        } finally {
          setGoogleButtonBusy(false);
          if (!isPanelOpen()) googleFlowInProgress = false;
        }
      }
    });
    window.google.accounts.id.prompt();
  };
  document.head.append(script);
}

function isStandaloneDisplayMode() {
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    window.navigator.standalone === true
  );
}

function isPanelOpen() {
  return document.body.classList.contains("auth-panel-open");
}

function handleGoogleError(error) {
  reportGoogleAuthDiagnostic(error);

  if (error?.code === "auth/account-exists-with-different-credential") {
    startAccountLinking(error);
    return;
  }

  if (error?.code === "auth/popup-blocked") {
    // Next attempt uses the redirect flow, which no popup blocker can stop.
    preferRedirectFallback = true;
  }

  // A user who closed the popup did not fail — show it as a neutral notice,
  // not a red error.
  showMessage(
    getFriendlyError(error?.code),
    isUserCancelledAuth(error?.code) ? "success" : "error"
  );
}

// --- Existing-account collision -> safe linking flow ----------------------
// Firebase refuses to silently create a second identity for an email that
// already has a password account. We recover the Google credential from the
// error, prove ownership via the existing password, then LINK — the uid, and
// therefore every plan, workout and nutrition document, is preserved.
function startAccountLinking(error) {
  pendingGoogleCredential = GoogleAuthProvider.credentialFromError(error);
  const collidingEmail = error?.customData?.email || "";

  if (!pendingGoogleCredential) {
    showMessage(getFriendlyError(error?.code), "error");
    return;
  }

  if (linkEmail) linkEmail.value = collidingEmail;
  if (linkPassword) linkPassword.value = "";
  showPanelMessage(linkMessage, getFriendlyError(error?.code), "error");
  googleFlowInProgress = true;
  openPanel(linkAccountPanel);
  linkPassword?.focus();
  trackEvent("google_link_prompted", { method: "google" });
}

async function submitAccountLinking() {
  const email = linkEmail?.value?.trim();
  const password = linkPassword?.value || "";

  if (!email || password.length < 6) {
    showPanelMessage(linkMessage, getFriendlyAuthError("auth/missing-password", locale), "error");
    return;
  }

  if (!pendingGoogleCredential) {
    showPanelMessage(linkMessage, getFriendlyError("default"), "error");
    return;
  }

  linkSubmit.disabled = true;
  linkSubmit.textContent = strings.linkLoading;

  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    await linkWithCredential(credential.user, pendingGoogleCredential);
    pendingGoogleCredential = null;

    showPanelMessage(linkMessage, strings.linkSuccess, "success");
    trackEvent("google_link_completed", { method: "google" });

    closePanels();
    await finalizeGoogleUser(credential.user, { isNewLink: true });
  } catch (error) {
    console.error("Google account linking error:", error);
    showPanelMessage(linkMessage, getFriendlyError(error?.code), "error");
  } finally {
    linkSubmit.disabled = false;
    linkSubmit.textContent = strings.linkSubmit;
  }
}

async function cancelAccountLinking() {
  pendingGoogleCredential = null;
  closePanels();
  googleFlowInProgress = false;
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Sign-out after cancelled linking failed:", error);
  }
  clearMessage();
}

// --- Terms gate ----------------------------------------------------------
async function submitTermsAcceptance() {
  if (!termsGateAccepted?.checked) {
    showPanelMessage(termsGateMessage, strings.termsGateRequired, "error");
    return;
  }

  if (!pendingProfile?.user) {
    showPanelMessage(termsGateMessage, getFriendlyError("default"), "error");
    return;
  }

  termsGateSubmit.disabled = true;

  try {
    const { user, existingProfile, isNewUser = false, providerId = "" } = pendingProfile;

    const token = await user.getIdToken(true);
    const acceptance = await fetch("/api/legal/acceptance", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ accepted: true })
    });
    const acceptanceBody = await acceptance.json().catch(() => ({}));
    if (!acceptance.ok || acceptanceBody.accepted !== true) {
      const error = new Error(acceptanceBody.error || "Could not record your Terms acceptance.");
      error.code = acceptanceBody.code;
      throw error;
    }

    // The server is authoritative for legal acceptance. This client merge is
    // limited to ordinary profile metadata and deliberately omits every legal
    // field, preserving the server timestamp and accepted version. Once the
    // server confirms acceptance, optional provider metadata must not strand
    // the authenticated user on the gate.
    setGoogleAuthStage("profile_merge");
    try {
      await setDoc(doc(db, "users", user.uid), buildUserDocumentMerge({
        authUser: user,
        existingProfile,
        providerId,
        acceptedTermsVersion: null,
        now: serverTimestamp()
      }), { merge: true });
    } catch (error) {
      reportGoogleAuthDiagnostic(error, user);
    }

    authenticationCompleted = true;
    pendingProfile = null;

    if (isNewUser) {
      trackSignupCompletion("google");
    }

    closePanels();
    redirectToProduct();
  } catch (error) {
    console.error("Could not record the terms acceptance:", error);
    showPanelMessage(termsGateMessage, getFriendlyError(error?.code), "error");
    termsGateSubmit.disabled = false;
  }
}

// Declining is not an implicit logout. The signed-in member remains on this
// clearly explained gate and can review the legal pages or accept later.
function cancelTermsAcceptance() {
  showPanelMessage(termsGateMessage, locale === "he"
    ? "נדרשת הסכמה לתנאים ולהצהרת הבריאות כדי להשתמש ב-FuelPhysique."
    : "Accept the Terms and Health Disclaimer to continue to FuelPhysique.", "error");
}

// --- Forgot password -------------------------------------------------------
// Requesting a reset link must never reveal whether an email address is
// actually registered — that is an account-enumeration leak. Firebase's
// sendPasswordResetEmail already rejects unregistered addresses with
// auth/user-not-found; that specific code is deliberately treated as SUCCESS
// here so the confirmation shown is identical either way.
function openForgotPassword() {
  clearMessage();
  if (forgotPasswordEmail) forgotPasswordEmail.value = emailInput.value.trim();
  showPanelMessage(forgotPasswordMessage, "", "");
  openPanel(forgotPasswordPanel);
  forgotPasswordEmail?.focus();
  trackEvent("password_reset_requested");
}

async function submitForgotPassword() {
  const email = forgotPasswordEmail?.value?.trim();

  if (!email) {
    showPanelMessage(forgotPasswordMessage, getFriendlyAuthError("auth/invalid-email", locale), "error");
    return;
  }

  forgotPasswordSubmit.disabled = true;
  forgotPasswordSubmit.textContent = verificationStrings.forgotPasswordSubmitting;

  try {
    await sendPasswordResetEmail(auth, email, actionCodeSettings);
    showPanelMessage(forgotPasswordMessage, verificationStrings.forgotPasswordConfirmation, "success");
  } catch (error) {
    console.error("Password reset request error:", error?.code || "unknown");

    // Privacy-safe by design: an unregistered address is not distinguishable
    // from a registered one that was just emailed.
    if (error?.code === "auth/user-not-found" || error?.code === "auth/invalid-email") {
      showPanelMessage(forgotPasswordMessage, verificationStrings.forgotPasswordConfirmation, "success");
      return;
    }

    showPanelMessage(forgotPasswordMessage, getFriendlyError(error?.code), "error");
  } finally {
    forgotPasswordSubmit.disabled = false;
    forgotPasswordSubmit.textContent = verificationStrings.forgotPasswordSubmit;
  }
}

function cancelForgotPassword() {
  closePanels();
  clearMessage();
  document.getElementById("forgotPasswordLink")?.focus();
}

// --- Wiring --------------------------------------------------------------
loginTab.addEventListener("click", () => {
  changeMode("login");
});
signupTab.addEventListener("click", () => {
  changeMode("signup");
  trackEvent("signup_started", { method: "email_password" });
});

// Public "Get started" links open the account-creation tab directly. Other
// values (including a missing mode) retain the regular login default.
if (new URLSearchParams(window.location.search).get("mode") === "signup") {
  changeMode("signup");
}

googleButton?.addEventListener("click", () => {
  if (currentMode === "signup") {
    trackEvent("signup_started", { method: "google" });
  }
  startGoogleSignIn();
});

termsGateSubmit?.addEventListener("click", submitTermsAcceptance);
termsGateCancel?.addEventListener("click", cancelTermsAcceptance);
linkSubmit?.addEventListener("click", submitAccountLinking);
linkCancel?.addEventListener("click", cancelAccountLinking);

forgotPasswordLink?.addEventListener("click", (event) => {
  event.preventDefault();
  openForgotPassword();
});
forgotPasswordSubmit?.addEventListener("click", submitForgotPassword);
forgotPasswordCancel?.addEventListener("click", cancelForgotPassword);

authForm.addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();
    clearMessage();

    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const displayName =
      displayNameInput.value
        .replace(/\s+/g, " ")
        .trim();

    if (!email || !password) {
      showMessage(
        (he ? "יש להזין כתובת אימייל וסיסמה." : "Please enter your email and password."),
        "error"
      );

      return;
    }

    if (
      currentMode === "signup" &&
      displayName.length < 2
    ) {
      showMessage(
        (he ? "יש להזין שם מלא." : "Please enter your full name."),
        "error"
      );

      return;
    }

    if (currentMode === "signup" && !termsAccepted?.checked) {
      showMessage((he ? "כדי ליצור חשבון יש לאשר את תנאי השימוש, הצהרת הבריאות ומדיניות הפרטיות." : "You must accept the Terms and Health Disclaimer to create an account."), "error");
      return;
    }

    if (password.length < 6) {
      showMessage(
        (he ? "הסיסמה צריכה להכיל לפחות 6 תווים." : "The password must contain at least 6 characters."),
        "error"
      );

      return;
    }

    submitButton.disabled = true;

    submitButton.textContent =
      currentMode === "login"
        ? (he ? "מתחברים…" : "Logging in...")
        : (he ? "יוצרים חשבון…" : "Creating account...");

    try {
      await setPersistence(
        auth,
        rememberMeInput?.checked
          ? browserLocalPersistence
          : browserSessionPersistence
      );

      if (currentMode === "signup") {
        const userCredential =
          await createUserWithEmailAndPassword(
            auth,
            email,
            password
          );

        await updateProfile(
          userCredential.user,
          {
            displayName
          }
        );

        const token = await userCredential.user.getIdToken(true);
        const acceptance = await fetch("/api/legal/acceptance", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ accepted: true })
        });
        const acceptanceBody = await acceptance.json().catch(() => ({}));
        if (!acceptance.ok || acceptanceBody.accepted !== true) {
          const error = new Error(acceptanceBody.error || "Could not record your Terms acceptance.");
          error.code = acceptanceBody.code;
          throw error;
        }

        await setDoc(doc(db, "users", userCredential.user.uid), {
          email: userCredential.user.email || email,
          displayName,
          authProviders: ["password"],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true });

        // auth.languageCode was already set at module load, before this call,
        // so the emailed template renders in the visitor's language.
        // Verification is optional. Start the email send without holding up
        // the signed-in session or redirect; a failure must never block entry.
        void sendEmailVerification(userCredential.user, actionCodeSettings)
          .catch((verificationError) => {
            console.error("Could not send the optional verification email:", verificationError?.code || "unknown");
          });

        authenticationCompleted = true;
        trackSignupCompletion("email_password");
        showMessage(verificationStrings.signupSuccess, "success");
      } else {
        const userCredential = await signInWithEmailAndPassword(
          auth,
          email,
          password
        );

        // Do not schedule a product redirect until this existing account has
        // passed the same current-version Terms check as the Google flow.
        // Otherwise a legacy password user can briefly enter a protected
        // page and see an unexplained API 403 before the centralized gate.
        const snapshot = await getDoc(doc(db, "users", userCredential.user.uid));
        const existingProfile = snapshot.exists() ? snapshot.data() : null;
        if (needsTermsAcceptance(existingProfile, TERMS_VERSION)) {
          pendingProfile = { user: userCredential.user, existingProfile, providerId: "" };
          googleFlowInProgress = true;
          openPanel(termsGatePanel);
          showPanelMessage(termsGateMessage, "", "");
          revealPage();
          return;
        }

        authenticationCompleted = true;

        showMessage(
          (he ? "הכניסה הצליחה. מעבירים אותך לאתר…" : "Logged in successfully. Redirecting..."),
          "success"
        );
      }

window.setTimeout(() => {
  redirectToProduct();
}, 800);
    } catch (error) {
      console.error("Firebase authentication error:", error?.code || "unknown");

      showMessage(
        getFriendlyError(error.code),
        "error"
      );
    } finally {
      submitButton.disabled = false;

      submitButton.textContent =
        currentMode === "login"
          ? (he ? "כניסה" : "Log in")
          : (he ? "יצירת חשבון" : "Create account");
    }
  }
);

// --- Bootstrap -----------------------------------------------------------
// The redirect result is resolved BEFORE the onAuthStateChanged guard is
// registered. Doing it the other way round races: the guard would see the
// signed-in user from the redirect and bounce them into the product before
// the terms gate ever had a chance to run.
async function bootstrap() {
  applyLocalizedLabels();

  try {
    setGoogleAuthStage("redirect_result");
    const result = await getRedirectResult(auth);
    if (result?.user) {
      googleFlowInProgress = true;
      setGoogleAuthStage("credential_completion");
      await finalizeGoogleUser(result.user, { isNewUser: getAdditionalUserInfo(result)?.isNewUser === true });
      // finalizeGoogleUser either redirected or opened the terms gate; in
      // both cases the auth-state guard must not also act.
      if (isPanelOpen()) {
        revealPage();
        return;
      }
      return;
    }
  } catch (error) {
    handleGoogleError(error);
    if (isPanelOpen()) {
      revealPage();
      return;
    }
  } finally {
    safeSessionRemove(REDIRECT_NEXT_STORAGE_KEY);
  }

  // Landing-page Google CTAs request a direct provider handoff. Wait for
  // Firebase's persisted auth state first so an existing session is never
  // silently switched to a different Google account. Use redirect (not a
  // popup) because the explicit gesture occurred on the previous page.
  if (!embeddedBrowser && new URLSearchParams(window.location.search).get("provider") === "google") {
    const initialUser = await new Promise((resolve) => {
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        unsubscribe();
        resolve(user);
      }, () => resolve(null));
    });
    if (!initialUser) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("provider");
      window.history.replaceState(null, "", `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
      googleFlowInProgress = true;
      await startGoogleSignIn({ forceRedirect: true });
      return;
    }
  }

  onAuthStateChanged(auth, async (user) => {
    // Never redirect while a Google flow is mid-way (terms gate or account
    // linking open): the user is authenticated but not yet cleared for
    // product access, and redirecting would both bypass the gate and bounce
    // them straight back here.
    if (googleFlowInProgress || isPanelOpen()) {
      revealPage();
      return;
    }

    if (user && !authenticationCompleted) {
      // Existing password users land here after the protected-page gate. A
      // Firebase session is not itself proof that the current Terms version
      // was accepted, so check the profile before any redirect.
      try {
        const snapshot = await getDoc(doc(db, "users", user.uid));
        const existingProfile = snapshot.exists() ? snapshot.data() : null;
        if (needsTermsAcceptance(existingProfile, TERMS_VERSION)) {
          pendingProfile = { user, existingProfile, providerId: "" };
          googleFlowInProgress = true;
          openPanel(termsGatePanel);
          showPanelMessage(termsGateMessage, "", "");
          revealPage();
          return;
        }
        authenticationCompleted = true;
        redirectToProduct();
      } catch (error) {
        console.error("Could not confirm Terms acceptance:", error);
        showMessage(getFriendlyError(error?.code), "error");
        revealPage();
      }
      return;
    }

    revealPage();
    if (!user && !embeddedBrowser) offerGoogleOneTap();
  });
}

bootstrap();
// Signed-in users enter the product through the dashboard.
