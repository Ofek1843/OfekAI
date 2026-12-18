import { auth, db } from "./firebase-config.js";
import { addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";
import { exerciseImageUrl } from "./exercise-image.js";
import { resolveExerciseMedia, setExerciseMedia } from './exercise-media.js';
import { demonstrationModel, startDemonstrationPreference, onDemonstrationChange } from './exercise-demo-preference.js';
import { guardProtectedPage } from "./verification-gate.js";
import { installWorkoutExercisePreview } from './workout-exercise-preview.mjs';

const $ = selector => document.querySelector(selector);
const he = (localStorage.getItem("ofek-ai-language") || "en") === "he";

const rawUi = he ? {
  title: "מעקב אימון",
  description: "כל הסטים מולך. מזינים משקל וחזרות ומסמנים מה בוצע.",
  back: "← חזרה ל-FuelPhysique",
  plans: "התוכניות שלי",
  loading: "טוען את התוכנית הפעילה...",
  active: "תוכנית פעילה",
  choose: "בחר את האימון של היום",
  start: "התחלת אימון",
  noPlan: "אין תוכנית אימון פעילה",
  noPlanText: "צריך לבחור תוכנית פעילה לפני שמתחילים אימון.",
  choosePlan: "בחר תוכנית",
  live: "● אימון בתהליך",
  duration: "זמן",
  sets: "סטים",
  reps: "חזרות",
  rest: "מנוחה",
  prescriptionTargetReps: "חזרות יעד",
  effortRir: (value) => `מאמץ ${value} RIR`,
  rirGuidance:
    "בחרו משקל שהופך את החזרות האחרונות למאתגרות. סיימו את הסט כשנותרו לכם בערך מספר החזרות הנקיות המוצג.",
  target: "יעד",
  weight: "משקל (ק\"ג)",
  actualReps: "חזרות",
  rpe: "RPE",
  done: "בוצע",
  notes: "הערות לאימון (אופציונלי)",
  finish: "סיום ושמירת האימון",
  saving: "שומר...",
  saved: "האימון נשמר!",
  another: "התחלת אימון נוסף",
  home: "חזרה ל-FuelPhysique",

  completed: (done, total, minutes) =>
    `${done} מתוך ${total} סטים הושלמו ב-${minutes} דקות.`,

  loadError: "לא ניתן לטעון את התוכנית הפעילה.",
  saveError: "לא ניתן לשמור את האימון. נסה שוב.",
  noSessions: "בתוכנית הפעילה אין אימונים זמינים.",
  history: "היסטוריית אימונים",
  viewHistory: "צפייה בהיסטוריית האימונים",
  exercise: "תרגיל",
  focusLabel: "הסט הנוכחי",
  workingSet: "סט עבודה",
  warmupSet: "חימום",
  backSet: "חזרה לסט קודם",
  nextSet: "התחלת הסט הבא",
  pause: "השהיית אימון",
  resume: "המשך אימון",
  markDone: "סמן כבוצע",
  completeSet: "סיום הסט",
  restTimer: "טיימר מנוחה",

  restHint:
    "סיים את הסט, המתן את זמן המנוחה שנקבע ואז התחל את הסט הבא.",

  warmup: "סט חימום",

  warmupHint:
    "חימום נשמר ביומן, אבל לא נספר בסטטיסטיקת ההיפרטרופיה.",

  setCompleted: "הסט הושלם",
  setCompletedText: "טיימר המנוחה התחיל.",
  targetReps: "טווח חזרות",
  earlyNext: "התחלת הסט הבא מוקדם",

  earlyConfirm: (remaining, programmed) =>
    `האם אתה בטוח שברצונך להתחיל את הסט הבא מוקדם?\n\nזמן המנוחה שנקבע הוא ${programmed} שניות.\nנותרו עוד ${remaining} שניות.`,

  discardToolbar: "בטל טיוטת אימון",
  discardModalTitle: "לבטל את טיוטת האימון?",
  discardModalText:
    "כל הסטים שהושלמו והזמן שחלף באימון הזה יימחקו לצמיתות. פעולה זו אינה הפיכה.",
  discardKeep: "המשך באימון",
  discardConfirm: "בטל טיוטה",
  discardBusy: "מבטל...",
  discardFailed: "לא ניתן היה לבטל את הטיוטה. נסה שוב."

} : {
  title: "Workout Tracker",
  description: "Your sets, together. Enter weight and reps, then check off what you complete.",
  back: "← Back to FuelPhysique",
  plans: "My Workout Plans",
  loading: "Loading your active plan...",
  active: "ACTIVE PLAN",
  choose: "Choose today's workout",
  start: "Start Workout",
  noPlan: "No active workout plan",
  noPlanText: "Choose an active plan before starting a workout.",
  choosePlan: "Choose a plan",
  live: "● WORKOUT IN PROGRESS",
  duration: "Duration",
  sets: "sets",
  reps: "reps",
  rest: "rest",
  prescriptionTargetReps: "target reps",
  effortRir: (value) => `effort ${value} RIR`,
  rirGuidance:
    "Choose a load that makes the final reps challenging. Finish with roughly the shown number of clean reps still in reserve.",
  target: "Target",
  weight: "Weight (kg)",
  actualReps: "Reps",
  rpe: "RPE",
  done: "Done",
  notes: "Workout notes (optional)",
  finish: "Finish & Save Workout",
  saving: "Saving...",
  saved: "Workout saved!",
  another: "Start another workout",
  home: "Back to FuelPhysique",

  completed: (done, total, minutes) =>
    `${done} of ${total} sets completed in ${minutes} minutes.`,

  loadError: "Could not load your active workout plan.",
  saveError: "Could not save the workout. Please try again.",
  noSessions: "The active plan has no available sessions.",
  history: "Workout History",
  viewHistory: "View workout history",
  exercise: "Exercise",
  focusLabel: "Current set",
  workingSet: "Working set",
  warmupSet: "Warm-up",
  backSet: "Back one set",
  nextSet: "Start next set",
  pause: "Pause workout",
  resume: "Resume workout",
  markDone: "Mark done",
  completeSet: "Complete set",
  restTimer: "Rest timer",

  restHint:
    "Complete the set, wait for the programmed rest time, then start the next set.",

  warmup: "Warm-up set",

  warmupHint:
    "Warm-up sets are logged, but they do not count toward hypertrophy stats.",

  setCompleted: "Set completed",
  setCompletedText: "Your rest timer has started.",
  targetReps: "Target reps",
  earlyNext: "Start next set early",

  earlyConfirm: (remaining, programmed) =>
    `Are you sure you want to start the next set early?\n\nYour programmed rest is ${programmed} seconds.\n${remaining} seconds remain.`,

  discardToolbar: "Discard draft",
  discardModalTitle: "Discard this workout draft?",
  discardModalText:
    "All completed sets and elapsed workout progress will be permanently removed. This cannot be undone.",
  discardKeep: "Keep workout",
  discardConfirm: "Discard draft",
  discardBusy: "Discarding...",
  discardFailed: "Could not discard the draft. Please try again."
};

// The source strings are UTF-8. Re-decoding them here corrupts Hebrew in the
// browser, so keep the selected language object as-is.
const ui = rawUi;

const esc = (value = "") => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

const DRAFT_MAX_AGE_MS = 48 * 60 * 60 * 1000;
const draftKey = () => user ? `fuelphysique-workout-draft:${user.uid}` : "fuelphysique-workout-draft";
const timeBudgetKey = () => user ? `fuelphysique-workout-time-budget:${user.uid}` : "fuelphysique-workout-time-budget";
const RPE_HELP = he
  ? "RPE הוא דירוג המאמץ מ-1 עד 10. RPE 10 אומר שנשארו 0 חזרות, RPE 8 אומר בערך 2 חזרות נשארו."
  : "RPE (Rate of Perceived Exertion) rates effort from 1-10. RPE 10 means no reps left; RPE 8 means about two reps remained.";
const RIR_HELP = he
  ? "RIR הוא מספר החזרות שנשארו לפני כשל. RIR 0 = כשל; RIR 2 = בערך שתי חזרות נשארו."
  : "RIR (Reps In Reserve) is the number of reps left before failure. RIR 0 = failure; RIR 2 = about two reps left.";

let user;
let activePlanId;
let savedPlan;
let workoutStartedAt = 0;
let workoutElapsedBaseMs = 0;
let workoutRunningSince = 0;
let workoutTimerId = 0;
let focusTimerId = 0;
let paused = false;
let focus = { exerciseIndex: 0, setIndex: 0 };
let rest = { active: false, endsAt: 0, remainingMs: 0, paused: false };
let quickModeEnabled = localStorage.getItem("fuelphysique-quick-mode") !== "false";
let sessionOverride = null;
let timeBudgetMinutes = null;
let timeFitSummary = null;
let transitionTimerId = 0;
let completionTimerId = 0;
let previousPerformance = new Map();
let workoutSaving = false;

const read = input => input.value === "" ? null : Number(input.value);
const setValue = (selector, value) => { const el = $(selector); if (el) el.value = value ?? ""; };
const numberValue = (selector) => { const value = Number($(selector)?.value); return Number.isFinite(value) ? value : null; };

function localize() {
  document.documentElement.classList.add('workout-log-route');
  document.documentElement.lang = he ? "he" : "en";
  document.documentElement.dir = he ? "rtl" : "ltr";
  document.body.classList.toggle("quick-mode-enabled", quickModeEnabled);
  $('.table-workout-overview').setAttribute('aria-label', he ? 'התקדמות האימון' : 'Workout progress');
  $("#tableEntryHint").textContent = he ? "ממלאים את הטבלה ומסמנים כל סט שבוצע. אפשר לערוך בכל רגע." : "Fill in the table and check off each set. You can edit any row at any time.";
  $("#tableExpandAll").textContent = he ? "פתיחת כל התרגילים" : "Expand all exercises";
  $("#tablePauseButton").textContent = ui.pause;
  $("#tableRestLabel").textContent = he ? "מנוחה" : "Rest";
  $("#tableRestSkip").textContent = he ? "איפוס" : "Reset";
  const map = [
    ["pageTitle", "title"],
    ["pageDescription", "description"],
    ["backLink", "back"],
    ["historyLink", "history"],
    ["plansLink", "plans"],
    ["activeLabel", "active"],
    ["sessionLabel", "choose"],
    ["startWorkoutButton", "start"],
    ["emptyTitle", "noPlan"],
    ["emptyText", "noPlanText"],
    ["choosePlanLink", "choosePlan"],
    ["liveLabel", "live"],
    ["durationLabel", "duration"],
    ["notesLabel", "notes"],
    ["finishWorkoutButton", "finish"],
    ["successTitle", "saved"],
    ["anotherWorkoutButton", "another"],
    ["viewHistoryLink", "viewHistory"],
    ["homeLink", "home"],
    ["focusLabel", "focusLabel"],
    ["focusModeBadge", "workingSet"],
    ["focusWeightLabel", "weight"],
    ["focusRepsLabel", "actualReps"],
    ["focusRpeLabel", "rpe"],
    ["focusWarmupLabel", "warmup"],
    ["restLabel", "restTimer"],
    ["restHint", "restHint"],
    ["focusDoneButton", "completeSet"],
    ["focusBackButton", "backSet"],
    ["focusPauseButton", "pause"],
    ["focusNextButton", "nextSet"],
    ["discardWorkoutButton", "discardConfirm"],
    ["discardWorkoutToolbarButton", "discardToolbar"]
  ];
  for (const [id, key] of map) {
    const el = document.getElementById(id);
    if (el) el.textContent = ui[key];
  }
  const quickButton = document.getElementById("quickModeButton");
  if (quickButton) {
    quickButton.textContent = quickModeEnabled ? (he ? "⚡ מצב מהיר פעיל" : "⚡ Quick mode on") : (he ? "⚡ מצב מהיר כבוי" : "⚡ Quick mode off");
    quickButton.setAttribute("aria-pressed", String(quickModeEnabled));
  }
  const timeLabel = document.getElementById("timeBudgetLabel");
  if (timeLabel) timeLabel.textContent = he ? "זמן זמין היום" : "Time available today";
  const timeSuffix = document.getElementById("timeBudgetSuffix");
  if (timeSuffix) timeSuffix.textContent = he ? "דקות" : "min";
  const timeButton = document.getElementById("timeBudgetButton");
  if (timeButton) timeButton.textContent = he ? "התאם את האימון לזמן" : "Fit workout to time";
  const panel = document.getElementById("focusPanel");
  if (panel) panel.classList.toggle("quick-mode", quickModeEnabled);
  $("#trackerStatus").textContent = ui.loading;
  const targetLabel = $("#targetRepsLabel");
if (targetLabel) targetLabel.textContent = "RIR";

const completionTitle = $("#setCompletionTitle");
if (completionTitle) completionTitle.textContent = ui.setCompleted;

const completionText = $("#setCompletionText");
if (completionText) completionText.textContent = ui.setCompletedText;

const exitLink = $(".exit-workout-link");
if (exitLink) {
  exitLink.textContent = he ? "יציאה מהאימון" : "Exit workout";
}
}

function show(id) {
  document.body.classList.toggle('workout-in-progress', id === '#workoutPanel');
  ["#setupPanel", "#emptyPanel", "#workoutPanel", "#successPanel"].forEach(selector => {
    $(selector).classList.toggle("hidden", selector !== id);
  });
}

function formatTime(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
function populateWeightOptions() {
  const select = $("#focusWeight");
  if (!select || select.options.length) return;

  const options = [
    `<option value="">${he ? "בחר משקל" : "Choose weight"}</option>`,
    `<option value="0">${he ? "משקל גוף / 0 ק״ג" : "Bodyweight / 0 kg"}</option>`
  ];

  for (let weight = 2.5; weight <= 300; weight += 2.5) {
    const value = Number(weight.toFixed(1));

    options.push(
      `<option value="${value}">${value} kg</option>`
    );
  }

  select.innerHTML = options.join("");
}

function totalWorkoutSets(session) {
  return (session?.exercises || []).reduce((sum, exercise) => {
    const sets = Math.max(
      1,
      Math.min(20, parseInt(exercise?.sets, 10) || 1)
    );

    return sum + sets;
  }, 0);
}

function currentSetOrdinal(session) {
  let ordinal = 0;

  for (let index = 0; index < focus.exerciseIndex; index += 1) {
    ordinal += Math.max(
      1,
      Math.min(
        20,
        parseInt(session?.exercises?.[index]?.sets, 10) || 1
      )
    );
  }

  return ordinal + focus.setIndex + 1;
}

function showSetCompletion(visible) {
  const message = $("#setCompletionMessage");
  if (!message) return;

  message.classList.toggle("hidden", !visible);

  if ($("#setCompletionTitle")) {
    $("#setCompletionTitle").textContent = ui.setCompleted;
  }

  if ($("#setCompletionText")) {
    $("#setCompletionText").textContent = ui.setCompletedText;
  }
}

function workoutElapsedMs() {
  return workoutElapsedBaseMs + (paused ? 0 : Date.now() - workoutRunningSince);
}

function updateWorkoutTimer() {
  $("#workoutTimer").textContent = formatTime(Math.floor(workoutElapsedMs() / 1000));
}

function startWorkoutTimer() {
  clearInterval(workoutTimerId);
  updateWorkoutTimer();
  workoutTimerId = setInterval(updateWorkoutTimer, 1000);
}

function startRestTimer(seconds) {
  rest.active = true;
  rest.paused = false;
  rest.remainingMs = Math.max(0, Number(seconds || 0)) * 1000;
  rest.endsAt = Date.now() + rest.remainingMs;
  document.body.classList.add("rest-active");
  $("#focusPanel").classList.add("resting");
  updateRestTimer();
  clearInterval(focusTimerId);
  focusTimerId = setInterval(updateRestTimer, 250);
  const nextButton = $("#focusNextButton");
  if (nextButton) {
nextButton.disabled = false;
nextButton.textContent = ui.earlyNext;
    nextButton.classList.add("rest-button-active");
    nextButton.setAttribute("aria-busy", "true");
  }
}

function stopRestTimer() {
  rest.active = false;
  rest.paused = false;
  rest.remainingMs = 0;
  rest.endsAt = 0;
  document.body.classList.remove("rest-active");
  $("#focusPanel").classList.remove("resting");
  clearInterval(focusTimerId);
  $("#focusRestTimer").textContent = "00:00";
  $("#tableRestTimer").textContent = "00:00";
  $("#tableRestSkip").hidden = true;
  const nextButton = $("#focusNextButton");
  if (nextButton) {
    nextButton.disabled = false;
    nextButton.textContent = ui.nextSet;
    nextButton.classList.remove("rest-button-active");
    nextButton.removeAttribute("aria-busy");
  }
}

function pauseTimers() {
  if (paused) return;
  workoutElapsedBaseMs = workoutElapsedMs();
  paused = true;
  clearInterval(workoutTimerId);
  if (rest.active && !rest.paused) {
    rest.remainingMs = Math.max(0, rest.endsAt - Date.now());
    rest.paused = true;
    clearInterval(focusTimerId);
  }
  $("#focusPauseButton").textContent = ui.resume;
  $("#tablePauseButton").textContent = ui.resume;
}

function resumeTimers() {
  if (!paused) return;
  workoutRunningSince = Date.now();
  paused = false;
  startWorkoutTimer();
  if (rest.active && rest.paused) {
    rest.paused = false;
    rest.endsAt = Date.now() + rest.remainingMs;
    updateRestTimer();
    focusTimerId = setInterval(updateRestTimer, 250);
  }
  $("#focusPauseButton").textContent = ui.pause;
  $("#tablePauseButton").textContent = ui.pause;
}

function renderSetup() {
  const plan = savedPlan.plan || {};
  const sessions = Array.isArray(plan.sessions) ? plan.sessions : [];
  $("#planName").textContent = savedPlan.name || plan.programName || "Workout Plan";
  if (!sessions.length) {
    $("#trackerStatus").textContent = ui.noSessions;
    $("#trackerStatus").classList.add("error");
    const summary = $("#timeFitSummary");
    if (summary) summary.innerHTML = "";
    return show("#emptyPanel");
  }
  $("#sessionSelect").innerHTML = sessions.map((session, index) => `<option value="${index}">${esc(session.name || `${ui.exercise} ${index + 1}`)}</option>`).join("");
  const currentIndex = Number($("#sessionSelect")?.value || 0);
  const currentSession = sessions[currentIndex] || sessions[0];
  $("#trackerStatus").textContent = sessionOverride && Number.isFinite(timeBudgetMinutes)
    ? (he ? `מצב התאמת זמן פעיל: בערך ${timeBudgetMinutes} דקות.` : `Time-fit mode active: about ${timeBudgetMinutes} minutes.`)
    : "";
  $("#trackerStatus").classList.toggle("error", false);
  renderTimeFitSummary(currentSession, timeBudgetMinutes);
  show("#setupPanel");
}

function cloneExercise(exercise = {}) {
  return {
    ...exercise,
    sets: Math.max(1, Math.min(20, parseInt(exercise.sets, 10) || 1)),
    restSeconds: Math.max(0, Math.min(600, parseInt(exercise.restSeconds, 10) || 0))
  };
}

function cloneSession(session = {}) {
  return {
    ...session,
    exercises: Array.isArray(session.exercises) ? session.exercises.map(cloneExercise) : []
  };
}

function estimateExerciseMinutes(exercise) {
  const sets = Math.max(1, Math.min(20, parseInt(exercise?.sets, 10) || 1));
  const restSeconds = Math.max(0, Math.min(600, parseInt(exercise?.restSeconds, 10) || 0));
  const workSeconds = 45;
  return sets * ((restSeconds + workSeconds) / 60) + 0.25;
}

function estimateSessionMinutes(session) {
  return (session?.exercises || []).reduce((sum, exercise) => sum + estimateExerciseMinutes(exercise), 0);
}

function formatBudgetMinutes(value) {
  const minutes = Math.max(0, Number(value) || 0);
  return he ? `${Math.round(minutes)} דקות` : `${Math.round(minutes)} min`;
}

function buildTimeFitSummary(originalSession, adaptedSession, budgetMinutes) {
  const originalMinutes = estimateSessionMinutes(originalSession);
  const adaptedMinutes = estimateSessionMinutes(adaptedSession);
  const originalExercises = originalSession?.exercises || [];
  const adaptedExercises = adaptedSession?.exercises || [];
  const changes = [];
  let trimmedSets = 0;
  let trimmedExercises = 0;

  const max = Math.max(originalExercises.length, adaptedExercises.length);
  for (let i = 0; i < max; i += 1) {
    const before = originalExercises[i];
    const after = adaptedExercises[i];
    if (before && !after) {
      trimmedExercises += 1;
      changes.push(he
        ? `${before.name || `תרגיל ${i + 1}`} הוסר`
        : `${before.name || `Exercise ${i + 1}`} removed`);
      continue;
    }
    if (!before || !after) continue;
    const beforeSets = Math.max(1, Math.min(20, parseInt(before.sets, 10) || 1));
    const afterSets = Math.max(1, Math.min(20, parseInt(after.sets, 10) || 1));
    if (afterSets < beforeSets) {
      const diff = beforeSets - afterSets;
      trimmedSets += diff;
      changes.push(he
        ? `${after.name || `תרגיל ${i + 1}`}: ${diff}- סטים`
        : `${after.name || `Exercise ${i + 1}`}: -${diff} set${diff > 1 ? "s" : ""}`);
    }
  }

  const fits = adaptedMinutes <= Math.max(10, Number(budgetMinutes) || 0);
  return {
    fits,
    originalMinutes,
    adaptedMinutes,
    trimmedSets,
    trimmedExercises,
    changes: changes.slice(0, 3)
  };
}

function renderTimeFitSummary(session, budgetMinutes) {
  const box = $("#timeFitSummary");
  if (!box || !session) return;
  const parsedBudget = Number(budgetMinutes);
  if (!Number.isFinite(parsedBudget)) {
    const estimatedMinutes = estimateSessionMinutes(session);
    box.innerHTML = he
      ? `<strong>אורך אימון משוער</strong><p>האימון הזה אמור לקחת בערך ${formatBudgetMinutes(estimatedMinutes)}. אם יש לך פחות זמן היום, אפשר לקצר בלחיצה.</p>`
      : `<strong>Estimated workout length</strong><p>This workout should take about ${formatBudgetMinutes(estimatedMinutes)}. If you have less time, trim it with one click.</p>`;
    return;
  }
  const budget = Math.max(10, Math.round(parsedBudget));
  const adapted = sessionOverride && Number(sessionOverride.sessionIndex) === Number($("#sessionSelect")?.value)
    ? sessionOverride.session
    : shortenSessionToBudget(session, budget);
  const summary = buildTimeFitSummary(session, adapted, budget);
  if (summary.fits && summary.trimmedSets === 0 && summary.trimmedExercises === 0) {
    box.innerHTML = he
      ? `<strong>האימון כבר מתאים לזמן</strong><p>כל האימון נכנס בערך בתוך ${formatBudgetMinutes(summary.adaptedMinutes)}. אפשר להתחיל כמו שהוא.</p>`
      : `<strong>Workout already fits</strong><p>The full session fits in about ${formatBudgetMinutes(summary.adaptedMinutes)}. You can start right away.</p>`;
    return;
  }
  const changeList = summary.changes.length ? `<ul>${summary.changes.map(change => `<li>${esc(change)}</li>`).join("")}</ul>` : "";
  box.innerHTML = he
    ? `<strong>האימון קוצר לזמן שלך</strong><p>מ־${formatBudgetMinutes(summary.originalMinutes)} ל־${formatBudgetMinutes(summary.adaptedMinutes)}. קיצרנו ${summary.trimmedSets} סטים${summary.trimmedExercises ? ` ו-${summary.trimmedExercises} תרגילים` : ""} כדי להתאים לתקציב של ${budget} דקות.</p>${changeList}`
    : `<strong>Workout trimmed to time</strong><p>From about ${formatBudgetMinutes(summary.originalMinutes)} down to ${formatBudgetMinutes(summary.adaptedMinutes)}. We trimmed ${summary.trimmedSets} set${summary.trimmedSets === 1 ? "" : "s"}${summary.trimmedExercises ? ` and ${summary.trimmedExercises} exercise${summary.trimmedExercises === 1 ? "" : "s"}` : ""} to stay within ${budget} minutes.</p>${changeList}`;
}

function shortenSessionToBudget(session, budgetMinutes) {
  const next = cloneSession(session);
  const budget = Math.max(10, Number(budgetMinutes) || 0);
  if (!Number.isFinite(budget) || budget <= 0 || estimateSessionMinutes(next) <= budget) return next;
  const importantLimit = Math.min(2, next.exercises.length);
  let total = estimateSessionMinutes(next);

  const reduceOneSet = index => {
    const exercise = next.exercises[index];
    if (!exercise || exercise.sets <= 1) return false;
    exercise.sets -= 1;
    total = estimateSessionMinutes(next);
    return true;
  };

  while (total > budget) {
    let changed = false;
    for (let index = next.exercises.length - 1; index >= importantLimit; index -= 1) {
      if (reduceOneSet(index)) {
        changed = true;
        break;
      }
    }
    if (!changed) break;
  }

  while (total > budget && next.exercises.length > 1) {
    const last = next.exercises[next.exercises.length - 1];
    if (last.sets > 1) {
      last.sets -= 1;
    } else {
      next.exercises.pop();
    }
    total = estimateSessionMinutes(next);
  }

  return next;
}

function activeSessionForIndex(index) {
  const base = savedPlan.plan.sessions[index];
  if (!base) return null;
  if (sessionOverride && Number(sessionOverride.sessionIndex) === Number(index)) return sessionOverride.session;
  return base;
}

function renderExercise(exercise, index) {
  const name = exercise.name || `${ui.exercise} ${index + 1}`;
  const count = Math.max(1, Math.min(20, parseInt(exercise.sets, 10) || 1));
  const previous = previousPerformance.get(String(name).trim().toLocaleLowerCase()) || [];
  const rows = Array.from({ length: count }, (_, setIndex) => `
    <tr class="set-row" data-exercise-index="${index}" data-set-index="${setIndex}">
      <th scope="row"><span class="set-number">${setIndex + 1}</span><input class="rpe-input" type="hidden" value=""></th>
      <td><input class="weight-input" type="number" min="0" max="1000" step="0.25" inputmode="decimal" placeholder="—" aria-label="${esc(`${name}, ${he ? 'סט' : 'set'} ${setIndex + 1}, ${ui.weight}`)}">${previous[setIndex]?.weightKg != null ? `<small class="previous-value">${he ? 'קודם:' : 'Last:'} <bdi>${esc(previous[setIndex].weightKg)}</bdi></small>` : ''}</td>
      <td><input class="reps-input" type="number" min="1" max="999" step="1" inputmode="numeric" placeholder="${esc(exercise.reps || '—')}" aria-label="${esc(`${name}, ${he ? 'סט' : 'set'} ${setIndex + 1}, ${ui.actualReps}`)}">${previous[setIndex]?.reps != null ? `<small class="previous-value">${he ? 'קודם:' : 'Last:'} <bdi>${esc(previous[setIndex].reps)}</bdi></small>` : ''}</td>
      <td><label class="table-set-check"><input class="set-complete" type="checkbox" aria-label="${esc(`${name}, ${he ? 'סט' : 'set'} ${setIndex + 1}, ${ui.done}`)}"><span aria-hidden="true">✓</span></label></td>
    </tr>
  `).join("");
  return `
    <details class="exercise-card" data-exercise-index="${index}" ${index === 0 ? 'open' : ''}>
      <summary class="exercise-header">
        <img class="table-exercise-image" src="${esc(resolveExerciseMedia(exercise, demonstrationModel(savedPlan?.plan?.demonstrationModel)).url)}" alt="" loading="lazy">
        <div class="table-exercise-title">
          <h3>${esc(name)}</h3>
          <div class="prescription">
            <span>${count} ${ui.sets}</span>
            <span><bdi>${esc(exercise.reps || '—')}</bdi> ${he ? 'חזרות' : 'reps'}</span>
          </div>
        </div>
        <span class="exercise-set-status"><span class="exercise-dots" aria-hidden="true">${'<i></i>'.repeat(count)}</span><span class="exercise-completed-count">0 / ${count}</span><small>${he ? 'הושלמו' : 'complete'}</small></span>
        <span class="exercise-chevron" aria-hidden="true">⌄</span>
      </summary>
      <div class="table-exercise-body">
      <div class="exercise-workspace">
      <figure class="exercise-guide">
        <button class="exercise-guide-preview" type="button" data-exercise-preview data-exercise-name="${esc(name)}" aria-label="${esc((he ? 'הגדלת ההמחשה: ' : 'Enlarge demonstration: ') + name)}"><img src="${esc(resolveExerciseMedia(exercise, demonstrationModel(savedPlan?.plan?.demonstrationModel)).url)}" alt="${esc(name)}" loading="lazy"><span class="exercise-image-expand" aria-hidden="true">↗</span></button>
        <figcaption><strong>${he ? 'המחשת התרגיל' : 'Exercise demonstration'}</strong><span>${he ? 'לחצו על התמונה לתצוגה גדולה' : 'Select the image for a closer look'}</span></figcaption>
        <div class="exercise-guide-prescription"><span>${he ? 'מנוחה בין סטים' : 'Rest between sets'}<strong><bdi>${esc(exercise.restSeconds || 0)}</bdi> ${he ? 'שניות' : 'sec'}</strong></span><span class="exercise-effort-guidance">${he ? "מאמץ" : "Effort"} (RIR)<strong><bdi>${esc(exercise.rir ?? '1–3')}</bdi></strong></span></div>
      </figure>
      <div class="exercise-entry">
      <div class="exercise-entry-heading"><div><h4>${he ? 'הסטים שלך' : 'Your sets'}</h4><p>${he ? 'מזינים נתונים ומסמנים בסיום כל סט' : 'Enter your numbers and check off each set'}</p></div>
      <details class="table-fill-options"><summary>${he ? 'מילוי מהיר' : 'Quick fill'} <span aria-hidden="true">⌄</span></summary><div class="table-exercise-actions"><button type="button" data-fill-empty>${he ? 'העתקה מהסט הראשון' : 'Copy first set'}</button>${previous.length ? `<button type="button" data-copy-previous>${he ? 'מהאימון הקודם' : 'Use last workout'}</button>` : ''}</div></details></div>
      <table class="sets-table" aria-label="${esc(name)}">
        <thead><tr><th scope="col">${he ? 'סט' : 'Set'}</th><th scope="col">${he ? 'משקל (ק״ג)' : 'Weight (kg)'}</th><th scope="col">${he ? 'חזרות' : 'Reps'}</th><th scope="col">${ui.done}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="exercise-entry-status" role="status"></p>
      ${exercise.notes ? `<p class="exercise-note">${esc(exercise.notes)}</p>` : ''}
      </div></div>
      </div>
    </details>
  `;
}

function updateTableProgress() {
  const cards = [...document.querySelectorAll('.exercise-card')];
  let done = 0, total = 0;
  cards.forEach(card => {
    const rows = [...card.querySelectorAll('.set-row')];
    const completed = rows.filter(row => row.querySelector('.set-complete').checked).length;
    card.querySelector('.exercise-completed-count').textContent = `${completed} / ${rows.length}`;
    card.classList.toggle('all-sets-completed', completed === rows.length);
    card.querySelectorAll('.exercise-dots i').forEach((dot, i) => dot.classList.toggle('done', rows[i].querySelector('.set-complete').checked));
    rows.filter(row => !row.classList.contains('warmup-set')).forEach(row => { total++; if (row.querySelector('.set-complete').checked) done++; });
  });
  $('#tableProgressText').textContent = he ? `${done} מתוך ${total} סטים הושלמו` : `${done} of ${total} sets complete`;
  $('#tableProgress').value = total ? Math.round(done / total * 100) : 0;
  $('#finishWorkoutButton').disabled = workoutSaving || !cards.some(card => [...card.querySelectorAll('.set-complete')].some(input => input.checked));
  $('#tablePauseButton').textContent = paused ? ui.resume : ui.pause;
}

function validTableRow(row, requireWeight = false) {
  const weight = row.querySelector('.weight-input'), reps = row.querySelector('.reps-input');
  weight.setCustomValidity('');
  if (requireWeight && weight.value === '') weight.setCustomValidity(he ? 'הזן משקל. לאימון במשקל גוף אפשר להזין 0.' : 'Enter a weight. Use 0 for bodyweight.');
  const invalid = [weight, reps].find(input => !input.checkValidity());
  if (invalid) { row.closest('details').open = true; invalid.reportValidity(); invalid.focus(); return false; }
  return true;
}

function onTableInput(event) {
  const row = event.target.closest('.set-row');
  if (!row) return;
  row.querySelector('.weight-input').setCustomValidity('');
  const completed = row.querySelector('.set-complete');
  if (completed.checked && (row.querySelector('.weight-input').value === '' || !row.querySelector('.weight-input').validity.valid || !row.querySelector('.reps-input').validity.valid)) {
    completed.checked = false;
    row.classList.remove('completed');
    updateTableProgress();
  }
  focus = { exerciseIndex: Number(row.dataset.exerciseIndex), setIndex: Number(row.dataset.setIndex) };
  saveCurrentDraft();
}

function onTableChange(event) {
  const row = event.target.closest('.set-row');
  if (!row) return;
  const checkbox = row.querySelector('.set-complete');
  if (checkbox.checked && !validTableRow(row, true)) checkbox.checked = false;
  row.classList.toggle('completed', checkbox.checked);
  focus = { exerciseIndex: Number(row.dataset.exerciseIndex), setIndex: Number(row.dataset.setIndex) };
  if (event.target === checkbox && checkbox.checked) startRestTimer(restSecondsForCurrentSet());
  updateTableProgress();
  saveCurrentDraft();
}

function fillTableRows(event) {
  const button = event.target.closest('[data-fill-empty], [data-copy-previous]');
  if (!button) return;
  const card = button.closest('.exercise-card'), rows = [...card.querySelectorAll('.set-row')];
  const name = card.querySelector('h3').textContent.trim().toLocaleLowerCase();
  const previous = previousPerformance.get(name) || [];
  const first = rows[0];
  if (button.hasAttribute('data-fill-empty') && (first.querySelector('.weight-input').value === '' || !validTableRow(first))) {
    card.querySelector('.exercise-entry-status').textContent = he ? 'מלא קודם את המשקל בסט הראשון.' : 'Enter the first set’s weight first.';
    first.querySelector('.weight-input').focus(); return;
  }
  rows.forEach((row, i) => {
    if (row.querySelector('.set-complete').checked) return;
    for (const [selector, field] of [['.weight-input', 'weightKg'], ['.reps-input', 'reps']]) {
      const source = button.hasAttribute('data-copy-previous') ? previous[i]?.[field] : first.querySelector(selector).value;
      const input = row.querySelector(selector);
      if (input.value === '' && source != null && source !== '') input.value = source;
    }
  });
  card.querySelector('.exercise-entry-status').textContent = he ? 'השדות הריקים מולאו. סמן כל סט לאחר שביצעת אותו.' : 'Empty fields filled. Check each set after you perform it.';
  saveCurrentDraft();
}

async function loadPreviousPerformance() {
  previousPerformance = new Map();
  try {
    const snapshot = await getDocs(query(collection(db, 'users', user.uid, 'workoutLogs'), orderBy('completedAt', 'desc'), limit(30)));
    snapshot.docs.forEach(log => (log.data().exercises || []).forEach(exercise => {
      const key = String(exercise.name || '').trim().toLocaleLowerCase();
      const sets = (exercise.sets || []).map(set => set.completed && set.weightKg != null && Number.isFinite(Number(set.weightKg)) && Number(set.weightKg) >= 0 ? set : null);
      if (sets.some(Boolean) && !previousPerformance.has(key)) previousPerformance.set(key, sets);
    }));
  } catch (error) { console.warn('Previous workout unavailable', error); }
}

function setHighlightedRow(exerciseIndex, setIndex) {
  document.querySelectorAll(".set-row").forEach(row => {
    const active = Number(row.dataset.exerciseIndex) === exerciseIndex && Number(row.dataset.setIndex) === setIndex;
    row.classList.toggle("active-set", active);
  });
}

function animateSetTransition(direction = "forward") {
  const panel = $("#focusPanel");
  if (!panel) return;
  clearTimeout(transitionTimerId);
  panel.classList.remove("transition-forward", "transition-back", "transition-exercise");
  panel.classList.add(direction === "back" ? "transition-back" : direction === "exercise" ? "transition-exercise" : "transition-forward");
  transitionTimerId = setTimeout(() => {
    panel.classList.remove("transition-forward", "transition-back", "transition-exercise");
  }, 320);
}

function renderNextSetPreview() {
  const sessionIndex = Number($("#workoutPanel").dataset.sessionIndex);
  const session = activeSessionForIndex(sessionIndex);
  const preview = $("#nextSetPreview");
  if (!preview || !session) return;
  const currentExercise = session.exercises?.[focus.exerciseIndex];
  const currentTotal = Math.max(1, Math.min(20, parseInt(currentExercise?.sets, 10) || 1));
  const nextSetNumber = focus.setIndex + 2;
  const nextExercise = session.exercises?.[focus.exerciseIndex + 1];
  if (nextSetNumber <= currentTotal) {
    preview.innerHTML = `
      <strong>${he ? "הסט הבא" : "Next set"}</strong>
      <span>${esc(currentExercise?.name || `${ui.exercise} ${focus.exerciseIndex + 1}`)} · ${he ? "סט" : "set"} ${nextSetNumber} · RIR ${esc(currentExercise?.rir ?? "1–3")} · ${esc(currentExercise?.restSeconds || 0)}s ${ui.rest}</span>
    `;
    return;
  }
  if (nextExercise) {
    const total = Math.max(1, Math.min(20, parseInt(nextExercise.sets, 10) || 1));
    preview.innerHTML = `
      <strong>${he ? "התרגיל הבא" : "Next exercise"}</strong>
      <span>${esc(nextExercise.name || `${ui.exercise} ${focus.exerciseIndex + 2}`)} · ${total} ${ui.sets} · RIR ${esc(nextExercise.rir ?? "1–3")}</span>
    `;
    return;
  }
  preview.innerHTML = `<strong>${he ? "סיום האימון קרוב" : "Workout nearly done"}</strong><span>${he ? "אין עוד סטים אחרי זה." : "There are no more sets after this one."}</span>`;
}

function getPreviousSetData() {
  const sessionIndex = Number($("#workoutPanel").dataset.sessionIndex);
  const session = activeSessionForIndex(sessionIndex);
  if (!session) return null;
  let exerciseIndex = focus.exerciseIndex;
  let setIndex = focus.setIndex - 1;
  while (exerciseIndex >= 0) {
    if (setIndex >= 0) {
      const row = document.querySelector(`.set-row[data-exercise-index="${exerciseIndex}"][data-set-index="${setIndex}"]`);
      if (row) {
        return {
          weight: row.querySelector(".weight-input")?.value || null,
          reps: row.querySelector(".reps-input")?.value || null,
          rpe: row.querySelector(".rpe-input")?.value || null,
          warmup: row.classList.contains("warmup-set")
        };
      }
      setIndex -= 1;
    } else {
      exerciseIndex -= 1;
      if (exerciseIndex < 0) break;
      const total = Math.max(1, Math.min(20, parseInt(session.exercises?.[exerciseIndex]?.sets, 10) || 1));
      setIndex = total - 1;
    }
  }
  return null;
}

function copyPreviousSetIntoFocus() {
  const previous = getPreviousSetData();
  if (!previous) return false;
  if (previous.weight !== null) $("#focusWeight").value = previous.weight;
  if (previous.reps !== null) $("#focusReps").value = previous.reps;
  if (previous.rpe !== null) $("#focusRpe").value = previous.rpe;
  if (previous.warmup !== null) $("#focusWarmup").checked = previous.warmup;
  writeFocusToRow(false);
  saveCurrentDraft();
  return true;
}

function adjustFocusNumber(selector, delta, min, max, step = 1) {
  const current = numberValue(selector);
  const next = Math.min(max, Math.max(min, (current ?? 0) + delta * step));
  $(selector).value = String(next);
  writeFocusToRow(false);
  saveCurrentDraft();
}

function workoutCompletionPercent(session) {
  const total = totalWorkoutSets(session);
  if (!total) return 0;
  const completed = document.querySelectorAll(".set-row .set-complete:checked").length;
  return Math.max(0, Math.min(100, Math.round((completed / total) * 100)));
}

// The active exercise's technique image is critical, above-the-fold
// content, so it is never lazy-loaded and its container is never hidden
// while waiting: a hidden ancestor (display:none) blocks the browser's lazy
// intersection check from ever firing, and the old code only removed
// "hidden" inside img.onload -- a deadlock where the image can never load
// because it's hidden, and can never become visible because it never loads.
// The container now stays visible at a fixed size (CSS aspect-ratio:1) the
// whole time; only a loading-skeleton/error state toggles inside it, so
// there is never a layout shift and never a giant blank region.
let displayedExerciseMedia = null;
onDemonstrationChange(() => {
  if (displayedExerciseMedia) updateFocusExerciseImage(...displayedExerciseMedia);
});
function updateFocusExerciseImage(exercise, nextExercise) {
  displayedExerciseMedia = [exercise, nextExercise];
  const media = $("#focusExerciseMedia");
  const img = $("#focusExerciseImage");
  if (!media || !img) return;

  media.classList.remove("image-loaded", "image-error");

  const source = exercise?.demoName || exercise?.name || exercise?.exerciseId || "";
  if (!source) {
    img.removeAttribute("src");
    media.classList.add("image-error");
    return;
  }

  img.onload = () => {
    media.classList.add("image-loaded");
    preloadExerciseImage(nextExercise);
  };
  setExerciseMedia(img, exercise, demonstrationModel(savedPlan?.plan?.demonstrationModel));
}

// Warms the browser cache for the next exercise's image once the current
// one has actually finished loading, so advancing to the next set/exercise
// shows its image immediately instead of triggering a fresh fetch.
function preloadExerciseImage(exercise) {
  const source = exercise?.demoName || exercise?.name || exercise?.exerciseId || "";
  if (!source) return;
  const preloadImg = new Image();
  preloadImg.src = resolveExerciseMedia(exercise, demonstrationModel(savedPlan?.plan?.demonstrationModel)).url;
}

function syncFocusFromRow() {
  const row = document.querySelector(
    `.set-row[data-exercise-index="${focus.exerciseIndex}"][data-set-index="${focus.setIndex}"]`
  );

  if (!row) return;

  document.querySelectorAll(".exercise-card").forEach(card => {
    card.classList.toggle(
      "active-card",
      Number(card.dataset.exerciseIndex) === focus.exerciseIndex
    );
  });

  const previous = quickModeEnabled
    ? getPreviousSetData()
    : null;

  setValue(
    "#focusWeight",
    row.querySelector(".weight-input")?.value ||
      previous?.weight
  );

  setValue(
    "#focusReps",
    row.querySelector(".reps-input")?.value ||
      previous?.reps
  );

  setValue(
    "#focusRpe",
    row.querySelector(".rpe-input")?.value ||
      previous?.rpe
  );

  $("#focusWarmup").checked =
    row.classList.contains("warmup-set");

  $("#focusModeBadge").textContent =
    row.classList.contains("warmup-set")
      ? ui.warmupSet
      : ui.workingSet;

  const exerciseCards =
    $("#exerciseList").querySelectorAll(".exercise-card");

  $("#focusExerciseName").textContent =
    exerciseCards[focus.exerciseIndex]
      ?.querySelector("h3")
      ?.childNodes?.[0]
      ?.textContent?.trim() ||
    `${ui.exercise} ${focus.exerciseIndex + 1}`;

  const sessionIndex = Number(
    $("#workoutPanel").dataset.sessionIndex
  );

  const session = activeSessionForIndex(sessionIndex);
  const exercise =
    session?.exercises?.[focus.exerciseIndex];
  const nextExercise =
    session?.exercises?.[focus.exerciseIndex + 1];

  updateFocusExerciseImage(exercise, nextExercise);

  const percentBadge = $("#focusPercentBadge");
  if (percentBadge && session) {
    percentBadge.textContent = `${workoutCompletionPercent(session)}%`;
  }

  const exerciseSets = Math.max(
    1,
    Math.min(
      20,
      parseInt(exercise?.sets, 10) || 1
    )
  );

  $("#focusSetMeta").textContent = he
    ? `סט ${focus.setIndex + 1} מתוך ${exerciseSets}`
    : `Set ${focus.setIndex + 1} of ${exerciseSets}`;

  const target = $("#focusTargetReps");

  if (target) {
    target.textContent = String(
      exercise?.rir ?? "1-3"
    ).replace("-", "–");
  }

  const progress = $("#focusProgress");

  if (progress && session) {
    progress.textContent = he
      ? `תרגיל ${focus.exerciseIndex + 1} מתוך ${session.exercises.length} · סט ${currentSetOrdinal(session)} מתוך ${totalWorkoutSets(session)}`
      : `Exercise ${focus.exerciseIndex + 1} of ${session.exercises.length} · Set ${currentSetOrdinal(session)} of ${totalWorkoutSets(session)}`;
  }

  showSetCompletion(
    Boolean(
      row.querySelector(".set-complete")?.checked
    )
  );

  setHighlightedRow(
    focus.exerciseIndex,
    focus.setIndex
  );

  animateSetTransition("forward");
  renderNextSetPreview();
}

function writeFocusToRow(markComplete) {
  const row = document.querySelector(`.set-row[data-exercise-index="${focus.exerciseIndex}"][data-set-index="${focus.setIndex}"]`);
  if (!row) return;
  row.querySelector(".weight-input").value = $("#focusWeight").value;
  row.querySelector(".reps-input").value = $("#focusReps").value;
  row.querySelector(".rpe-input").value = $("#focusRpe").value;
  row.querySelector(".set-complete").checked = Boolean(markComplete);
  row.classList.toggle("completed", Boolean(markComplete));
  row.classList.toggle("warmup-set", $("#focusWarmup").checked);
  if (markComplete) {
    row.classList.remove("complete-pulse");
    void row.offsetWidth;
    row.classList.add("complete-pulse");
    clearTimeout(completionTimerId);
    completionTimerId = setTimeout(() => row.classList.remove("complete-pulse"), 700);
  }
}

function saveCurrentDraft() {
  if (!user || !savedPlan || $("#workoutPanel").classList.contains("hidden")) return;
  const sessionIndex = Number($("#workoutPanel").dataset.sessionIndex);
  const session = activeSessionForIndex(sessionIndex);
  if (!session) return;
  localStorage.setItem(draftKey(), JSON.stringify({
    version: 2,
    savedAt: Date.now(),
    workoutStartedAt,
    workoutElapsedBaseMs,
    workoutRunningSince,
    activePlanId,
    sessionIndex,
    focus,
    notes: $("#workoutNotes").value,
    paused,
    rest: {
      active: rest.active,
      paused: rest.paused,
      remainingMs: rest.paused ? rest.remainingMs : Math.max(0, rest.endsAt - Date.now())
    },
    exercises: collect(session)
  }));
}

function clearDraft() {
  if (user) localStorage.removeItem(draftKey());
}

function collect(session) {
  return [...document.querySelectorAll(".exercise-card")].map((card, index) => ({
    name: session.exercises?.[index]?.name || `${ui.exercise} ${index + 1}`,
    exerciseIndex: index,
    sets: [...card.querySelectorAll(".set-row")].map((row, setIndex) => ({
      setNumber: setIndex + 1,
      targetReps: String(session.exercises?.[index]?.reps || ""),
      targetRir: String(session.exercises?.[index]?.rir ?? "1-3"),
      weightKg: read(row.querySelector(".weight-input")),
      reps: read(row.querySelector(".reps-input")),
      rpe: read(row.querySelector(".rpe-input")),
      completed: row.querySelector(".set-complete").checked,
      warmup: row.classList.contains("warmup-set")
    }))
  }));
}

function restSecondsForCurrentSet() {
  const sessionIndex = Number($("#workoutPanel").dataset.sessionIndex);
  const session = activeSessionForIndex(sessionIndex);
  return Number(session?.exercises?.[focus.exerciseIndex]?.restSeconds || 0);
}

function applyCurrentFocus(rowAdvance = false) {
  writeFocusToRow(true);
  saveCurrentDraft();

  const sessionIndex = Number($("#workoutPanel").dataset.sessionIndex);
  const session = activeSessionForIndex(sessionIndex);
  const percentBadge = $("#focusPercentBadge");
  if (percentBadge && session) {
    percentBadge.textContent = `${workoutCompletionPercent(session)}%`;
  }

  const restSeconds = restSecondsForCurrentSet();
  startRestTimer(restSeconds);
  if (rowAdvance) {
    // Keep the focus on the same row while the rest timer runs.
    setHighlightedRow(focus.exerciseIndex, focus.setIndex);
  }
}

function moveFocus(delta) {
  const sessionIndex = Number($("#workoutPanel").dataset.sessionIndex);
  const session = activeSessionForIndex(sessionIndex);
  const exercises = session.exercises || [];
  const previousExerciseIndex = focus.exerciseIndex;
  let exerciseIndex = focus.exerciseIndex;
  let setIndex = focus.setIndex + delta;
  while (exerciseIndex >= 0 && exerciseIndex < exercises.length) {
    const totalSets = Math.max(1, Math.min(20, parseInt(exercises[exerciseIndex]?.sets, 10) || 1));
    if (setIndex >= 0 && setIndex < totalSets) break;
    if (setIndex < 0) {
      exerciseIndex -= 1;
      if (exerciseIndex < 0) break;
      setIndex = Math.max(1, Math.min(20, parseInt(exercises[exerciseIndex]?.sets, 10) || 1)) - 1;
    } else {
      exerciseIndex += 1;
      if (exerciseIndex >= exercises.length) break;
      setIndex = 0;
    }
  }
  if (exerciseIndex < 0 || exerciseIndex >= exercises.length) return false;
  focus = { exerciseIndex, setIndex };
  if (focus.exerciseIndex !== previousExerciseIndex) animateSetTransition("exercise");
  syncFocusFromRow();
  saveCurrentDraft();
  return true;
}

function finishOrAdvanceSet() {
  const weight = $("#focusWeight")?.value;

  if (weight === "") {
    $("#trackerStatus").textContent = he
      ? "בחר משקל לפני סיום הסט."
      : "Choose a weight before completing the set.";

    $("#trackerStatus").classList.add("error");
    $("#focusWeight")?.focus();
    return;
  }

  $("#trackerStatus").textContent = "";
  $("#trackerStatus").classList.remove("error");

  writeFocusToRow(true);
  showSetCompletion(true);
  saveCurrentDraft();

  startRestTimer(
    restSecondsForCurrentSet()
  );
}
function openEarlyRestModal(remaining, programmed) {
  return new Promise(resolve => {
    const modal = $("#earlyRestModal");
    const title = $("#earlyRestModalTitle");
    const text = $("#earlyRestModalText");
    const backButton = $("#earlyRestBackButton");
    const agreeButton = $("#earlyRestAgreeButton");
    const backdrop = modal?.querySelector(
      "[data-close-early-modal]"
    );

    if (
      !modal ||
      !title ||
      !text ||
      !backButton ||
      !agreeButton
    ) {
      resolve(false);
      return;
    }

    title.textContent = he
      ? "להתחיל את הסט הבא מוקדם?"
      : "Start the next set early?";

    text.textContent = he
      ? `זמן המנוחה שנקבע הוא ${programmed} שניות.\nנותרו עוד ${remaining} שניות.`
      : `Your programmed rest is ${programmed} seconds.\n${remaining} seconds remain.`;

    backButton.textContent = he
      ? "חזרה"
      : "Back";

    agreeButton.textContent = he
      ? "אישור"
      : "Agree";

    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";

    const close = approved => {
      modal.classList.add("hidden");
      document.body.style.overflow = "";

      backButton.removeEventListener(
        "click",
        onBack
      );

      agreeButton.removeEventListener(
        "click",
        onAgree
      );

      backdrop?.removeEventListener(
        "click",
        onBack
      );

      document.removeEventListener(
        "keydown",
        onKeydown
      );

      resolve(approved);
    };

    const onBack = () => close(false);
    const onAgree = () => close(true);

    const onKeydown = event => {
      if (event.key === "Escape") {
        close(false);
      }
    };

    backButton.addEventListener(
      "click",
      onBack
    );

    agreeButton.addEventListener(
      "click",
      onAgree
    );

    backdrop?.addEventListener(
      "click",
      onBack
    );

    document.addEventListener(
      "keydown",
      onKeydown
    );

    agreeButton.focus();
  });
}

function openDiscardDraftModal() {
  return new Promise(resolve => {
    const modal = $("#discardDraftModal");
    const title = $("#discardDraftModalTitle");
    const text = $("#discardDraftModalText");
    const keepButton = $("#discardDraftKeepButton");
    const confirmButton = $("#discardDraftConfirmButton");
    const backdrop = modal?.querySelector("[data-close-discard-modal]");

    if (!modal || !title || !text || !keepButton || !confirmButton) {
      resolve(false);
      return;
    }

    title.textContent = ui.discardModalTitle;
    text.textContent = ui.discardModalText;
    keepButton.textContent = ui.discardKeep;
    confirmButton.textContent = ui.discardConfirm;

    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";

    const close = confirmed => {
      modal.classList.add("hidden");
      document.body.style.overflow = "";
      keepButton.removeEventListener("click", onKeep);
      confirmButton.removeEventListener("click", onConfirm);
      backdrop?.removeEventListener("click", onKeep);
      document.removeEventListener("keydown", onKeydown);
      resolve(confirmed);
    };

    const onKeep = () => close(false);
    const onConfirm = () => close(true);
    const onKeydown = event => {
      if (event.key === "Escape") close(false);
    };

    keepButton.addEventListener("click", onKeep);
    confirmButton.addEventListener("click", onConfirm);
    backdrop?.addEventListener("click", onKeep);
    document.addEventListener("keydown", onKeydown);

    keepButton.focus();
  });
}

async function startNextSet() {
  if (rest.active) {
    const remaining = Math.max(
      0,
      Math.ceil(
        (rest.endsAt - Date.now()) / 1000
      )
    );

    if (remaining > 0) {
      const programmed =
        restSecondsForCurrentSet();

      const approved =
        await openEarlyRestModal(
          remaining,
          programmed
        );

      if (!approved) return;
    }
  }

  stopRestTimer();
  showSetCompletion(false);

  if (!moveFocus(1)) {
    $("#trackerStatus").textContent = he
      ? "כל הסטים הושלמו. אפשר לשמור את האימון."
      : "All sets are complete. You can save the workout.";

    $("#focusPanel")?.classList.add("hidden");
    $("#finishBar")?.classList.remove("hidden");

    $("#finishBar")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });

    saveCurrentDraft();
  }
}
function backOneSet() {
  stopRestTimer();
  if (moveFocus(-1)) {
    animateSetTransition("back");
    saveCurrentDraft();
  }
}

function togglePause() {
  if (paused) {
    resumeTimers();
    $("#trackerStatus").textContent = "";
    return;
  }
  pauseTimers();
  $("#trackerStatus").textContent = he ? "האימון הושהה זמנית." : "Workout paused.";
}

function bindFocusInputs() {
  ["#focusWeight", "#focusReps", "#focusRpe", "#focusWarmup"].forEach(selector => {
    $(selector).addEventListener("input", () => {
      const row = document.querySelector(`.set-row[data-exercise-index="${focus.exerciseIndex}"][data-set-index="${focus.setIndex}"]`);
      if (!row) return;
      row.querySelector(".weight-input").value = $("#focusWeight").value;
      row.querySelector(".reps-input").value = $("#focusReps").value;
      row.querySelector(".rpe-input").value = $("#focusRpe").value;
      row.classList.toggle("warmup-set", $("#focusWarmup").checked);
      $("#focusModeBadge").textContent = $("#focusWarmup").checked ? ui.warmupSet : ui.workingSet;
      saveCurrentDraft();
    });
  });
}

function openWorkout(index, startTime = Date.now()) {
  const session = activeSessionForIndex(index);
  workoutStartedAt = startTime;
  workoutElapsedBaseMs = 0;
  workoutRunningSince = Date.now();
  paused = false;
  $("#focusPauseButton").textContent = ui.pause;
  $("#sessionName").textContent = session.name || `${ui.exercise} ${index + 1}`;
  $("#workoutMeta").textContent = savedPlan.name || savedPlan.plan.programName || "Workout Plan";
  $("#exerciseList").innerHTML = (session.exercises || []).map(renderExercise).join("");
  $("#workoutPanel").dataset.sessionIndex = index;
  $("#focusPanel")?.classList.remove("hidden");
  $("#finishBar")?.classList.remove("hidden");
  show("#workoutPanel");
  startWorkoutTimer();
  focus = { exerciseIndex: 0, setIndex: 0 };
  syncFocusFromRow();
  stopRestTimer();
  updateTableProgress();
  return session;
}

function beginWorkout() {
  const index = Number($("#sessionSelect").value);
  openWorkout(index);
  saveCurrentDraft();
}

let discardInProgress = false;

async function discardDraft() {
  // Guards against a second tap while the confirmation modal is open or
  // while the (currently local-only) discard is being applied.
  if (discardInProgress) return;
  discardInProgress = true;

  const toolbarButton = $("#discardWorkoutToolbarButton");
  const finishBarButton = $("#discardWorkoutButton");
  [toolbarButton, finishBarButton].forEach(button => {
    if (button) button.disabled = true;
  });

  try {
    const confirmed = await openDiscardDraftModal();
    if (!confirmed) return;

    [toolbarButton, finishBarButton].forEach(button => {
      if (button) button.textContent = ui.discardBusy;
    });

    // There is no server-side/database draft today -- only localStorage --
    // so this has nothing to await. The try/catch and busy-state stay in
    // place so a future server-persisted draft can be wired in here without
    // reworking the discard flow or its double-submit guard.
    clearInterval(workoutTimerId);
    clearInterval(focusTimerId);
    stopRestTimer();
    clearDraft();
    localStorage.removeItem(timeBudgetKey());

    sessionOverride = null;
    timeBudgetMinutes = null;
    timeFitSummary = null;
    workoutStartedAt = 0;
    workoutElapsedBaseMs = 0;
    workoutRunningSince = 0;
    paused = false;
    focus = { exerciseIndex: 0, setIndex: 0 };

    $("#workoutNotes").value = "";
    $("#exerciseList").innerHTML = "";
    $("#trackerStatus").textContent = "";
    $("#trackerStatus").classList.remove("error");

    renderSetup();
  } catch (error) {
    console.error("Discard draft failed:", error);
    $("#trackerStatus").textContent = ui.discardFailed;
    $("#trackerStatus").classList.add("error");
  } finally {
    discardInProgress = false;
    [toolbarButton, finishBarButton].forEach(button => {
      if (!button) return;
      button.disabled = false;
      button.textContent = ui.discardConfirm;
    });
  }
}

function restoreDraft() {
  let draft;
  try {
    draft = JSON.parse(localStorage.getItem(draftKey()) || "null");
  } catch {
    clearDraft();
    return false;
  }
  if (!draft || draft.activePlanId !== activePlanId || Date.now() - Number(draft.savedAt) > DRAFT_MAX_AGE_MS || !savedPlan.plan.sessions?.[draft.sessionIndex]) {
    if (draft) clearDraft();
    return false;
  }
  openWorkout(Number(draft.sessionIndex), Number(draft.workoutStartedAt) || Date.now());
  workoutElapsedBaseMs = Number(draft.workoutElapsedBaseMs) || 0;
  workoutRunningSince = Number(draft.workoutRunningSince) || Date.now();
  paused = Boolean(draft.paused);
  if (paused) {
    clearInterval(workoutTimerId);
    $("#focusPauseButton").textContent = ui.resume;
  }
  focus = draft.focus || { exerciseIndex: 0, setIndex: 0 };
  $("#workoutNotes").value = String(draft.notes || "");
  const cards = [...document.querySelectorAll(".exercise-card")];
  (draft.exercises || []).forEach((exercise, exerciseIndex) => {
    (exercise.sets || []).forEach((set, setIndex) => {
      const row = cards[exerciseIndex]?.querySelectorAll(".set-row")?.[setIndex];
      if (!row) return;
      row.querySelector(".weight-input").value = set.weightKg ?? "";
      row.querySelector(".reps-input").value = set.reps ?? "";
      row.querySelector(".rpe-input").value = set.rpe ?? "";
      row.querySelector(".set-complete").checked = Boolean(set.completed);
      row.classList.toggle("completed", Boolean(set.completed));
      row.classList.toggle("warmup-set", Boolean(set.warmup));
    });
  });
  syncFocusFromRow();
  const restoredCard = cards[Number(focus.exerciseIndex)];
  if (restoredCard) restoredCard.open = true;
  updateTableProgress();
  if (draft.rest && draft.rest.active) {
    startRestTimer(Number(draft.rest.remainingMs || 0) / 1000);
    if (draft.rest.paused) {
      rest.paused = true;
      clearInterval(focusTimerId);
    }
  }
  $("#trackerStatus").textContent = he ? "האימון שלא הסתיים שוחזר אוטומטית." : "Your unfinished workout was restored automatically.";
  return true;
}

async function finishWorkout() {
  if (workoutSaving) return;
  const button = $("#finishWorkoutButton");
  const rows = [...document.querySelectorAll('.set-row')];
  if (!rows.some(row => row.querySelector('.set-complete').checked)) return;
  if (rows.some(row => !validTableRow(row, row.querySelector('.set-complete').checked))) return;
  const sessionIndex = Number($("#workoutPanel").dataset.sessionIndex);
  const session = activeSessionForIndex(sessionIndex);
  const exercises = collect(session);
  const sets = exercises.flatMap(item => item.sets);
  const workingSets = sets.filter(set => !set.warmup);
  const durationSeconds = Math.max(1, Math.floor(workoutElapsedMs() / 1000));
  workoutSaving = true;
  const controls = [...document.querySelectorAll('#exerciseList input, #exerciseList button, #workoutNotes, #discardWorkoutToolbarButton, #discardWorkoutButton')];
  const disabledBeforeSave = controls.map(control => control.disabled);
  controls.forEach(control => { control.disabled = true; });
  button.disabled = true;
  button.textContent = ui.saving;
  try {
    await addDoc(collection(db, "users", user.uid, "workoutLogs"), {
      workoutPlanId: activePlanId,
      workoutPlanName: savedPlan.name || savedPlan.plan.programName || "Workout Plan",
      sessionIndex,
      sessionName: session.name || `Session ${sessionIndex + 1}`,
      startedAt: new Date(workoutStartedAt),
      completedAt: serverTimestamp(),
      durationSeconds,
      completedSets: workingSets.filter(set => set.completed).length,
      totalSets: workingSets.length,
      notes: $("#workoutNotes").value.trim(),
      exercises
    });
    exercises.forEach(exercise => {
      const completed = exercise.sets.map(set => set.completed && set.weightKg != null ? set : null);
      if (completed.some(Boolean)) previousPerformance.set(String(exercise.name).trim().toLocaleLowerCase(), completed);
    });
    clearInterval(workoutTimerId);
    clearInterval(focusTimerId);
    clearDraft();
    stopRestTimer();
    $("#successSummary").textContent = ui.completed(workingSets.filter(set => set.completed).length, workingSets.length, Math.max(1, Math.round(durationSeconds / 60)));
    window.fpV47Success?.($("#finishWorkoutButton"));
    show("#successPanel");

    // Fire-and-forget: checks for new personal records and pushes a
    // notification if any are found. Must never block or fail the save flow
    // above, which is why it's a separate try/catch after the workout is
    // already saved and the success panel is already shown.
    try {
      await fetch("/api/notifications/finish-workout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await user.getIdToken()}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ exercises })
      });
    } catch (prError) {
      console.error("Personal-record check failed:", prError);
    }
  } catch (error) {
    console.error("Workout save error:", error);
    const errorMsg = error?.message || error?.code || "Save failed";
    $("#trackerStatus").textContent = `${ui.saveError} (${errorMsg})`;
    $("#trackerStatus").classList.add("error");
    saveCurrentDraft();

    // Log more details for debugging
    if (error?.code) console.error("Firebase error code:", error.code);
    if (error?.details) console.error("Error details:", error.details);
  } finally {
    workoutSaving = false;
    controls.forEach((control, i) => { control.disabled = disabledBeforeSave[i]; });
    button.disabled = false;
    button.textContent = ui.finish;
  }
}

function updateRestTimer() {
  if (!rest.active || rest.paused) return;
  const remaining = Math.max(0, Math.ceil((rest.endsAt - Date.now()) / 1000));
  const total = Math.max(1, Math.ceil(rest.remainingMs / 1000));
  const progress = Math.max(0, Math.min(100, (remaining / total) * 100));
  $("#focusRestTimer").textContent = formatTime(remaining);
  $("#tableRestTimer").textContent = formatTime(remaining);
  $("#tableRestSkip").hidden = remaining <= 0;
  const nextButton = $("#focusNextButton");
if (nextButton) {
  nextButton.disabled = false;

  nextButton.textContent =
    remaining > 0
      ? ui.earlyNext
      : ui.nextSet;

  nextButton.classList.add(
    "rest-button-active"
  );

  nextButton.setAttribute(
    "aria-busy",
    "true"
  );
}
  $("#restHint").textContent = remaining > 0
    ? (he ? "תן לטיימר להסתיים ואז עבור לסט הבא." : "Let the timer finish, then move to the next set.")
    : (he ? "אפשר לעבור לסט הבא." : "You can move to the next set.");
  const progressBar = $("#restProgress");
  if (progressBar) progressBar.style.setProperty("--rest-progress", `${progress}%`);
  if (remaining <= 0) {
    clearInterval(focusTimerId);
    rest.active = false;
    document.body.classList.remove("rest-active");
    $("#focusPanel").classList.remove("resting");
    if (nextButton) {
      nextButton.disabled = false;
      nextButton.textContent = ui.nextSet;
      nextButton.classList.remove("rest-button-active");
      nextButton.removeAttribute("aria-busy");
    }
  }
}

function applyTimeBudget() {
  const sessionIndex = Number($("#sessionSelect").value);
  const session = savedPlan.plan.sessions[sessionIndex];
  const budget = numberValue("#timeBudgetMinutes");
  if (!session || !budget) {
    $("#trackerStatus").textContent = he ? "בחר זמן זמין תקין כדי לקצר את האימון." : "Choose a valid time budget to trim the workout.";
    $("#trackerStatus").classList.add("error");
    return;
  }
  sessionOverride = {
    sessionIndex,
    session: shortenSessionToBudget(session, budget)
  };
  timeBudgetMinutes = Math.max(10, Math.round(budget));
  localStorage.setItem(timeBudgetKey(), JSON.stringify({
    activePlanId,
    sessionIndex,
    timeBudgetMinutes
  }));
  $("#trackerStatus").classList.remove("error");
  renderSetup();
}

function refreshTimeFitPreview() {
  if (!savedPlan?.plan?.sessions?.length) return;
  const sessionIndex = Number($("#sessionSelect").value || 0);
  const session = savedPlan.plan.sessions[sessionIndex];
  if (!session) return;
  const budget = numberValue("#timeBudgetMinutes");
  renderTimeFitSummary(session, budget);
}

async function load() {
  const userSnap = await getDoc(doc(db, "users", user.uid));
  activePlanId = userSnap.exists() ? userSnap.data().activeWorkoutPlanId : null;
  if (!activePlanId) {
    $("#trackerStatus").textContent = "";
    return show("#emptyPanel");
  }
  const planSnap = await getDoc(doc(db, "users", user.uid, "workoutPlans", activePlanId));
  if (!planSnap.exists()) return show("#emptyPanel");
  savedPlan = { id: planSnap.id, ...planSnap.data() };
  await loadPreviousPerformance();
  startDemonstrationPreference();
  // The time-fit controls are no longer offered. Do not silently shorten a
  // workout using a previously saved budget when the controls are hidden.
  sessionOverride = null;
  timeBudgetMinutes = null;
  renderSetup();
  const params = new URLSearchParams(window.location.search);
  const requestedPlan = params.get("plan");
  const requestedSession = params.get("session");
  const sessions = savedPlan.plan?.sessions || [];
  const requestedIndex = sessions.findIndex((session, index) => String(session.id ?? index) === requestedSession);
  const validNotificationLink = requestedPlan === activePlanId && requestedIndex >= 0;
  if (validNotificationLink) {
    $("#sessionSelect").value = String(requestedIndex);
    $("#trackerStatus").textContent = he ? "האימון המתוזמן שלך מוכן." : "Your scheduled workout is ready.";
    $("#trackerStatus").classList.remove("error");
    renderTimeFitSummary(sessions[requestedIndex], Number($("#timeBudgetMinutes")?.value) || null);
  } else {
    restoreDraft();
  }
}

populateWeightOptions();
localize();
bindFocusInputs();
installWorkoutExercisePreview();

$("#startWorkoutButton").addEventListener("click", beginWorkout);
$("#timeBudgetButton").addEventListener("click", applyTimeBudget);
$("#timeBudgetMinutes").addEventListener("input", refreshTimeFitPreview);
document.querySelectorAll("[data-time-preset]").forEach(button => {
  button.addEventListener("click", () => {
    const preset = button.dataset.timePreset;
    if (!preset) return;
    $("#timeBudgetMinutes").value = preset;
    refreshTimeFitPreview();
  });
});
$("#sessionSelect").addEventListener("change", () => {
  if (!sessionOverride) return;
  const selectedIndex = Number($("#sessionSelect").value);
  if (Number(sessionOverride.sessionIndex) !== selectedIndex) {
    sessionOverride = null;
    timeBudgetMinutes = null;
    $("#trackerStatus").textContent = "";
  }
  refreshTimeFitPreview();
});
$("#focusDoneButton").addEventListener("click", finishOrAdvanceSet);
$("#focusNextButton").addEventListener("click", startNextSet);
$("#focusBackButton").addEventListener("click", backOneSet);
$("#focusPauseButton").addEventListener("click", togglePause);
$("#quickModeButton").addEventListener("click", () => {
  quickModeEnabled = !quickModeEnabled;
  localStorage.setItem("fuelphysique-quick-mode", String(quickModeEnabled));
  localize();
  syncFocusFromRow();
});
$("#copyPreviousButton").addEventListener("click", copyPreviousSetIntoFocus);
$("#weightMinusButton").addEventListener("click", () => adjustFocusNumber("#focusWeight", -1, 0, 1000, 2.5));
$("#weightPlusButton").addEventListener("click", () => adjustFocusNumber("#focusWeight", 1, 0, 1000, 2.5));
$("#repsMinusButton").addEventListener("click", () => adjustFocusNumber("#focusReps", -1, 0, 999, 1));
$("#repsPlusButton").addEventListener("click", () => adjustFocusNumber("#focusReps", 1, 0, 999, 1));
$("#exerciseList").addEventListener("input", onTableInput);
$("#exerciseList").addEventListener("change", onTableChange);
$("#exerciseList").addEventListener("click", fillTableRows);
$("#tablePauseButton").addEventListener("click", togglePause);
$("#tableRestSkip").addEventListener("click", stopRestTimer);
$("#tableExpandAll").addEventListener("click", () => {
  const cards = [...document.querySelectorAll('.exercise-card')];
  const open = !cards.every(card => card.open);
  cards.forEach(card => { card.open = open; });
  $("#tableExpandAll").textContent = open ? (he ? 'סגירת כל התרגילים' : 'Collapse all exercises') : (he ? 'פתיחת כל התרגילים' : 'Expand all exercises');
  $("#tableExpandAll").setAttribute('aria-expanded', String(open));
});
$("#workoutNotes").addEventListener("input", saveCurrentDraft);
window.addEventListener("pagehide", saveCurrentDraft);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) saveCurrentDraft();
});
$("#finishWorkoutButton").addEventListener("click", finishWorkout);
$("#anotherWorkoutButton").addEventListener("click", () => {
  clearDraft();
  localStorage.removeItem(timeBudgetKey());
  sessionOverride = null;
  timeBudgetMinutes = null;
  $("#workoutNotes").value = "";
  renderSetup();
});
$("#discardWorkoutButton").addEventListener("click", discardDraft);
$("#discardWorkoutToolbarButton")?.addEventListener("click", discardDraft);

// Workout Tracker opens drafts and writes completed-set data, so it's
// gated the same way as every other protected page — see
// verification-gate.js's guardProtectedPage.
guardProtectedPage({
  onAuthenticated: async (current) => {
    user = current;
    try {
      await load();
    } catch (error) {
      console.error(error);
      $("#trackerStatus").textContent = ui.loadError;
      $("#trackerStatus").classList.add("error");
      show("#emptyPanel");
    }
  }
});
