import { auth, db } from "./firebase-config.js";
import './product-feedback.mjs?v=20261106-1';
import { mountHealthScreening, healthScreeningPayload } from "./health-screening.mjs";
import { trackEvent, trackPageView, generationFailureCategory } from "./analytics.js";
import { setupPlanSharing } from "./plan-sharing.js?v=20261014-rir-1";
import { createWeeklyScheduleDays } from "./schedule-utils.js";
import { getEquipmentLabel, buildEquipmentSummaryText } from "./equipment-i18n.mjs";
import { derivePriorityFromGoal } from "./workout-priority.js";
import { exerciseImageUrl, fallbackExerciseImageUrl } from "./exercise-image.js";
import { resolveExerciseMedia, setExerciseMedia } from './exercise-media.js';
import { demonstrationModel } from './exercise-demo-preference.js';
import { guardProtectedPage } from "./verification-gate.js";
import { builderErrorMessage } from "./builder-errors.mjs";
import { t } from "./i18n.js?v=20261002-brand-quality-1";
import { fetchWithDeadline } from "./request-deadline.mjs";
import { clearGuestDraft, readGuestDraft, restoreForm, serializeForm, showSignupPrompt } from "./guest-trial.mjs?v=20261020-guest-dashboard-1";
import { prepareWorkoutJourney, revealWorkoutControl, workoutSuitabilityError, restoreWorkoutAnswers, workoutDraftFields } from "./workout-builder-journey.mjs";
const builderFetch = (url, options) => fetchWithDeadline(url, options, { language: currentLanguage });

import {
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";
const form = document.querySelector("#workout-builder-form");
const measuredFormStages = new Set();
function measureFormStage(stage) {
  if (window.fpAnalyticsConsent !== 'granted' || measuredFormStages.has(stage)) return;
  measuredFormStages.add(stage);
  try { trackEvent(stage, { builder: 'workout' }); } catch { /* Analytics must never block the form. */ }
}
form?.addEventListener('change', event => { if (event.isTrusted) measureFormStage('builder_form_started'); });
form?.addEventListener('input', event => { if (event.isTrusted) measureFormStage('builder_form_started'); });
const button = document.querySelector("#generate-button");
button?.addEventListener("click", () => trackEvent("generate_clicked", { builder: "workout" }));
const statusElement = document.querySelector("#builder-status");
const resultElement = document.querySelector("#program-result");
const currentLanguage =
  ["en", "he", "es", "fr", "de", "ar", "zh"].includes(localStorage.getItem("ofek-ai-language"))
    ? localStorage.getItem("ofek-ai-language")
    : "en";
let resumedGuestDraft = false;
let generationInFlight = false;

function restoreWorkoutDraft(fields) {
  restoreWorkoutAnswers(form, fields, restoreForm);
  applyMuscleFocus({
    muscleFocusMode: fields.find(field => field.name === "muscleFocusMode" && field.checked)?.value,
    selectedMuscles: fields.filter(field => field.name === "selectedMuscles").map(field => field.value)
  });
  applyCalisthenicsImplicitBodyweight();
  updateAvailableDayLimit();
  wizardStepIndex = wizardSteps.length - 1;
  renderWizardStep();
}

function resumeGuestWorkout(user) {
  if (!user || new URLSearchParams(location.search).get("resumeGuest") !== "workout") return;
  const fields = readGuestDraft("workout");
  if (!fields) return;
  restoreWorkoutDraft(fields);
  // This completion was already measured on the guest form. Resuming after
  // authentication submits the same answers; it is not another completion.
  measuredFormStages.add('builder_form_completed');
  resumedGuestDraft = true;
  const cleanUrl = new URL(location.href);
  cleanUrl.searchParams.delete("resumeGuest");
  history.replaceState(null, "", cleanUrl);
  // The submit handler validates every step, then generates once. Do not
  // click through a wizard loop: validation could keep one step open forever.
  setTimeout(() => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })), 0);
}

guardProtectedPage({ onAuthenticated: resumeGuestWorkout, onSignedOut: () => {
  document.body.style.visibility = "visible";
  // Cancellation/back from auth must recover answers without generating.
  const fields = readGuestDraft("workout");
  if (fields) restoreWorkoutDraft(fields);
} });
trackPageView({ page: "workout-builder" });
trackEvent("builder_open", { builder: "workout" });
async function authHeaders(contentType = "application/json") {
  const user = auth.currentUser;
  if (!user) throw new Error("Authentication required.");
  return {
    Authorization: `Bearer ${await user.getIdToken()}`,
    "Content-Type": contentType
  };
}

const isHebrew = currentLanguage === "he";
const ui = isHebrew
  ? {
      pageTitle: "בונה תוכניות אימון",
      pageDescription:
        "בנה תוכנית אימונים אישית לפי המטרה, הניסיון, לוח הזמנים, הציוד והמגבלות שלך.",

      primaryGoal: "מטרה עיקרית",
      trainingExperience: "ניסיון באימונים",
      trainingDays: "מספר אימונים בשבוע",
      sessionDuration: "משך האימון בדקות",
      trainingStyle: "סגנון האימון",
      availableEquipment: "ציוד זמין",
      limitations: "פציעות או מגבלות",
      limitationsPlaceholder:
        "תאר פציעות, כאבים או מגבלות תנועה.",

      generate: "צור את התוכנית שלי",
      generating: "יוצר תוכנית...",
      generatingStatus: "יוצר את תוכנית האימונים שלך...",

      day: "יום",
      exercises: "תרגילים",
      exercise: "תרגיל",
      muscle: "שריר",
      equipment: "ציוד",
      sets: "סטים",
      reps: "חזרות",
      rest: "מנוחה",
      targetReps: "חזרות יעד",
      effort: "מאמץ",
      rirUnit: (value) => `${value} RIR`,
      rirGuidanceTitle: "עצימות האימון",
      rirGuidance:
        "השתמשו ביעד ה-RIR כדי לבחור את המשקל. סיימו כל סט עבודה כאשר להערכתכם נותר בערך מספר החזרות הנקיות שמוצג.",
      rirHelpLabel: "מה זה RIR?",
      rirHelpTitle: "RIR — חזרות שנותרו במלאי",
      rirHelpClose: "סגירה",
      rirHelpBody: [
        "RIR הוא ראשי תיבות של Reps In Reserve — כמה חזרות נקיות נשארו לכם בסיום הסט.",
        "RIR 2 אומר שבסיום הסט אתם מעריכים שיכולתם לבצע עוד כשתי חזרות נקיות.",
        "יעד ה-RIR מתאר את המאמץ בסיום הסט. מספר חזרות קבוע אינו סימן לסיום הסט.",
        "חזרה שבה הטכניקה מתקלקלת אינה נחשבת חזרה נקייה במלאי.",
        "לבניית שריר, סיימו כל סט עבודה קרוב לכשל תוך שמירה על טכניקה טובה. אין צורך להגיע לכשל מוחלט בכל סט."
      ],
      print: "הדפס / שמור",

      personalizedPlan: "תוכנית אישית של FuelPhysique",
      programDescription:
        "תוכנית אימונים אישית ומבוססת מחקר שנבנתה לפי המטרה, הניסיון והציוד שלך.",

      frequency: "תדירות",
      duration: "משך התוכנית",
      goal: "מטרה",
      daysPerWeek: "ימים בשבוע",
      weeks: "שבועות",

      general: "כללי",
      equipmentFallback: "ציוד",

      weeklyVolumeTitle: "נפח אימון שבועי לפי קבוצת שריר",
      weeklyVolumeSubtitle:
        "טווח מומלץ שבועי לפי הפרופיל שלך — לא יעד רפואי מדויק ואוניברסלי.",
      weeklyVolumeSets: (count) => `${count} סטים שבועיים`,
      weeklyVolumeRecommendedRange: (min, max) => `טווח מומלץ: ${min}–${max}`,
      weeklyVolumeProgrammingRange: (min, max) => `טווח התכנון: ${min}–${max}`,
      weeklyVolumeTargetRange: (min, max) => `טווח היעד: ${min}–${max}`,
      weeklyVolumeBelow: "מתחת לטווח התכנון",
      weeklyVolumeValidBelowPreferred: "מתחת לטווח היעד",
      weeklyVolumeInPreferredZone: "בתוך טווח היעד",
      weeklyVolumeValidAbovePreferred: "מעל טווח היעד",
      weeklyVolumeAbove: "מעל טווח התכנון",
      weeklyVolumeSecondary: "נפח תומך",
      weeklyVolumeNotTargeted: "לא ממוקד בתוכנית זו",
      weeklyVolumeIncomplete: "החישוב לא הושלם",
      weeklyVolumeSecondaryNote: "קבוצת שריר משנית — מוצגת למידע בלבד ואינה קובעת אם התוכנית תקינה.",
      weeklyVolumeDetails: (direct, fractional) =>
        `${direct} ישירים + ${fractional} עקיפים`,
      weeklyVolumeUnmapped: "כמה תרגילים לא נכללו בחישוב (אין מיפוי שריר ידוע).",
      weeklyVolumeStartingWeek: "נפח תחילת התוכנית (לא כולל התקדמות)",
      weeklyVolumeAdd: "הוסף נפח",
      weeklyVolumeLower: "הפחת נפח",
      weeklyVolumeAdjustHint: "שינוי של סט אחד בתרגיל קשור",
      weeklyVolumeCapReached: "הגעת לתקרת התכנון של המוצר; היא אינה תקרת בטיחות רפואית אישית."
    }
  : {
      pageTitle: "Workout Builder",
      pageDescription:
        "Build a personalized workout plan based on your goals, experience, schedule, equipment, and limitations.",

      primaryGoal: "Primary goal",
      trainingExperience: "Training experience",
      trainingDays: "Training days per week",
      sessionDuration: "Session duration in minutes",
      trainingStyle: "Training style",
      availableEquipment: "Available equipment",
      limitations: "Injuries or limitations",
      limitationsPlaceholder:
        "Describe any injuries, pain, or movement limitations.",

      generate: "Generate My Program",
      generating: "Generating...",
      generatingStatus: "Generating your workout program...",

      day: "Day",
      exercises: "exercises",
      exercise: "Exercise",
      muscle: "Muscle",
      equipment: "Equipment",
      sets: "Sets",
      reps: "Reps",
      rest: "Rest",
      targetReps: "Target reps",
      effort: "Effort",
      rirUnit: (value) => `${value} RIR`,
      rirGuidanceTitle: "Training effort",
      rirGuidance:
        "Use the prescribed RIR to choose your load. Finish each working set with approximately the shown number of clean repetitions still possible.",
      rirHelpLabel: "What does RIR mean?",
      rirHelpTitle: "RIR — Reps In Reserve",
      rirHelpClose: "Close",
      rirHelpBody: [
        "RIR stands for Reps In Reserve — how many clean reps you have left when you end the set.",
        "RIR 2 means that when you finish the set, you estimate you could have completed about 2 more clean repetitions.",
        "The RIR target describes your effort at the end of the set. A fixed repetition count is not a cue to stop.",
        "If your form breaks down, that repetition should not be counted as a clean reserve rep.",
        "For muscle growth, finish each working set close to failure while keeping good form. You do not need to train to complete failure on every set."
      ],
      print: "Print / Save",

      personalizedPlan: "FuelPhysique Personalized Plan",
      programDescription:
        "A personalized evidence-based training program built around your goal, experience and available equipment.",

      frequency: "Frequency",
      duration: "Duration",
      goal: "Goal",
      daysPerWeek: "days/week",
      weeks: "weeks",

      general: "General",
      equipmentFallback: "Equipment",

      weeklyVolumeTitle: "Weekly Muscle Volume",
      weeklyVolumeSubtitle:
        "Recommended weekly range for your profile — not a universal or medically exact optimum.",
      weeklyVolumeSets: (count) => `${count} weekly sets`,
      weeklyVolumeRecommendedRange: (min, max) => `Recommended range: ${min}–${max}`,
      weeklyVolumeProgrammingRange: (min, max) => `Programming range: ${min}–${max}`,
      weeklyVolumeTargetRange: (min, max) => `Target range: ${min}–${max}`,
      weeklyVolumeBelow: "Below programming range",
      weeklyVolumeValidBelowPreferred: "Below target range",
      weeklyVolumeInPreferredZone: "Within target range",
      weeklyVolumeValidAbovePreferred: "Above target range",
      weeklyVolumeAbove: "Above programming range",
      weeklyVolumeSecondary: "Supporting volume",
      weeklyVolumeNotTargeted: "Not targeted in this plan",
      weeklyVolumeIncomplete: "Calculation incomplete",
      weeklyVolumeSecondaryNote: "A secondary muscle group — shown for visibility only, never counted against whether this plan is valid.",
      weeklyVolumeDetails: (direct, fractional) =>
        `${direct} direct + ${fractional} indirect`,
      weeklyVolumeUnmapped: "A few exercises were not included in this calculation (no known muscle mapping).",
      weeklyVolumeStartingWeek: "Starting-week volume (progression not shown)",
      weeklyVolumeAdd: "Add volume",
      weeklyVolumeLower: "Lower volume",
      weeklyVolumeAdjustHint: "Adjust one set on a related exercise",
      weeklyVolumeCapReached: "This muscle has reached the product programming cap, not an individually validated safety limit."
    };

const builderPageLabels = {
  en: { title: "Workout Builder", description: "Build a personalized workout plan based on your goals, experience, schedule, equipment, and limitations.", back: "← FuelPhysique", plans: "📂 My Workout Plans" },
  he: { title: "בונה תוכניות אימון", description: "בנה תוכנית אימונים אישית לפי המטרה, הניסיון, לוח הזמנים, הציוד והמגבלות שלך.", back: "← FuelPhysique", plans: "📂 תוכניות האימון שלי" },
  es: { title: "Creador de entrenamientos", description: "Crea un plan de entrenamiento personalizado según tus objetivos, experiencia, horario, equipo y limitaciones.", back: "← FuelPhysique", plans: "📂 Mis planes de entrenamiento" },
  fr: { title: "Créateur d’entraînement", description: "Créez un programme personnalisé selon vos objectifs, votre expérience, votre emploi du temps, votre équipement et vos limites.", back: "← FuelPhysique", plans: "📂 Mes programmes" },
  de: { title: "Trainingsplan erstellen", description: "Erstelle einen persönlichen Trainingsplan nach deinen Zielen, deiner Erfahrung, deinem Zeitplan, deiner Ausrüstung und deinen Einschränkungen.", back: "← FuelPhysique", plans: "📂 Meine Trainingspläne" },
  ar: { title: "منشئ خطة التدريب", description: "أنشئ خطة تدريب شخصية وفق أهدافك وخبرتك وجدولك ومعداتك وقيودك.", back: "← FuelPhysique", plans: "📂 خطط التدريب الخاصة بي" },
  zh: { title: "训练计划生成器", description: "根据你的目标、经验、时间安排、器械和限制创建个性化训练计划。", back: "← FuelPhysique", plans: "📂 我的训练计划" }
};
const builderLabels = builderPageLabels[currentLanguage] || builderPageLabels.en;
ui.pageTitle = builderLabels.title;
ui.pageDescription = builderLabels.description;
ui.pageTitle = currentLanguage === "en" ? "Build a workout plan that fits your life" : (window.FuelSimpleUI?.copy('workout') || ui.pageTitle);
if (currentLanguage === "en") ui.pageDescription = "Personalized to your goals, experience, schedule, and equipment.";
ui.generate = window.FuelSimpleUI?.copy('createWorkout') || ui.generate;
ui.primaryGoal = t(currentLanguage, "primaryGoal");
ui.trainingExperience = t(currentLanguage, "trainingExperience");
ui.limitations = t(currentLanguage, "limitations");
    function setText(selector, text) {
  const element = document.querySelector(selector);

  if (element) {
    element.textContent = text;
  }
}

function translateBuilderInterface() {
  setText("h1", ui.pageTitle);

  const description =
    document.querySelector(".builder-description") ||
    document.querySelector(".builder-header > p") ||
    document.querySelector("header p");

  if (description) {
    description.textContent = ui.pageDescription;
  }

  setText('label[for="goal"], [data-builder-label="goal"]', ui.primaryGoal);
  setText('label[for="experience"], [data-builder-label="experience"]', ui.trainingExperience);
  setText('label[for="daysPerWeek"], [data-builder-label="daysPerWeek"]', ui.trainingDays);
  setText('label[for="sessionDuration"], [data-builder-label="sessionDuration"]', ui.sessionDuration);
  setText('label[for="trainingStyle"], [data-builder-label="trainingStyle"]', ui.trainingStyle);
  setText('label[for="limitations"], [data-builder-label="limitations"]', ui.limitations);

const equipmentHeading =
  document.querySelector(
    [
      ".equipment-section legend",
      ".equipment-section-title",
      "[data-equipment-title]",
      ".equipment-grid-title",
    ].join(",")
  );
  if (equipmentHeading) {
    equipmentHeading.textContent = ui.availableEquipment;
  }

  const limitationsInput =
    document.querySelector(
      '#limitations, [name="limitations"]'
    );

  if (limitationsInput) {
    limitationsInput.placeholder =
      ui.limitationsPlaceholder;
  }

  button.textContent = ui.generate;
}

translateBuilderInterface();
document.querySelector(".builder-navigation a:first-child")?.replaceChildren(document.createTextNode(builderLabels.back));
document.querySelector(".builder-navigation a:nth-child(2)")?.replaceChildren(document.createTextNode(builderLabels.plans));
const hebrewOptionLabels = {
  buildMuscle: "בניית שריר",
  loseFat: "ירידה באחוזי שומן",
  increaseStrength: "שיפור כוח",
  improveSkills: "שיפור מיומנויות קליסטניקס",
  maintainPerformance: "שמירה על מסת שריר",

  beginner: "מתחיל",
  intermediate: "בינוני",
  advanced: "מתקדם",
  professional: "אתלט מקצועי",

  gym: "חדר כושר",
  calisthenics: "קליסטניקס",
  hybrid: "משולב",

  hypertrophy: "בניית שריר",
  strength: "כוח",
  endurance: "סיבולת",
  skills: "מיומנויות"

  // Equipment labels are NOT listed here — they come exclusively from
  // equipment-i18n.mjs (getEquipmentLabel/buildEquipmentSummaryText), keyed
  // by canonical equipment id and gated on the active locale. That is the
  // only source of truth for equipment display text; duplicating it here
  // was the root cause of Hebrew equipment names leaking into English mode
  // (this dictionary was applied unconditionally, without checking isHebrew).
};

function normalizeOptionKey(value = "") {
  return String(value)
    .trim()
    .toLowerCase()
    .replaceAll("_", " ")
    .replaceAll("-", " ");
}

function translateFormOptions() {
  if (!isHebrew) {
    return;
  }

  document.querySelectorAll("select option").forEach((option) => {
    const valueKey = normalizeOptionKey(option.value);
    const textKey = normalizeOptionKey(option.textContent);

    const translation =
      hebrewOptionLabels[option.value] ||
      hebrewOptionLabels[valueKey] ||
      hebrewOptionLabels[textKey];

    if (translation) {
      option.textContent = translation;
    }
  });

  document
    .querySelectorAll('input[type="checkbox"][name="equipment"]')
    .forEach((input) => {
      const label =
        input.closest("label") ||
        document.querySelector(`label[for="${input.id}"]`);

      if (!label) {
        return;
      }

      // Equipment checkbox values are canonical ids (bodyweight, pullupbar,
      // rings, dumbbell, barbell, machine, cable) — resolve display text
      // through the single equipment-i18n dictionary, not hebrewOptionLabels.
      const translation = getEquipmentLabel("he", input.value);

      if (!translation || translation === input.value) {
        return;
      }

      const textNode = [...label.childNodes].find(
        (node) =>
          node.nodeType === Node.TEXT_NODE &&
          node.textContent.trim()
      );

      if (textNode) {
        textNode.textContent = ` ${translation} `;
      } else {
        const textElement = label.querySelector(
          ".visual-choice-content strong, .equipment-name"
        );

        if (textElement) {
          textElement.textContent = translation;
        }
      }
    });
}

translateFormOptions();
document.documentElement.lang = currentLanguage;
mountHealthScreening(form, currentLanguage);
prepareWorkoutJourney(form, currentLanguage);
document.documentElement.dir = ["he", "ar"].includes(currentLanguage) ? "rtl" : "ltr";

function localizeWeekdays() {
  const locale = document.documentElement.lang || 'en';
  const formatter = new Intl.DateTimeFormat(locale, {weekday:'long', timeZone:'UTC'});
  document.querySelectorAll('.weekday-grid input[name="availableDays"]').forEach((input,index) => {
    const label = input.nextElementSibling;
    if (label) {
      // These names come from Intl, not the legacy English/Hebrew-only copier.
      label.removeAttribute('data-en'); label.removeAttribute('data-he');
      label.setAttribute('data-no-auto-translate','');
      label.textContent = formatter.format(new Date(Date.UTC(2024,0,1 + index)));
    }
  });
}
localizeWeekdays();
if (typeof MutationObserver !== 'undefined') new MutationObserver(localizeWeekdays).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});


const wizardSteps = [...document.querySelectorAll(".wizard-step")];
const wizardBackButton = document.querySelector("#wizardBackButton");
const wizardNextButton = document.querySelector("#wizardNextButton");
const wizardProgressBar = document.querySelector("#wizardProgressBar");
const wizardStepLabel = document.querySelector("#wizardStepLabel");
const wizardStepTitle = document.querySelector("#wizardStepTitle");
const wizardError = document.querySelector("#wizardError");
let wizardStepIndex = 0;

function applyBuilderLanguage() {
  document.querySelectorAll("[data-en][data-he]").forEach(element => {
    element.textContent = isHebrew ? element.dataset.he : element.dataset.en;
  });
  const limitations = document.querySelector("#limitations");
  if (limitations) limitations.placeholder = isHebrew
    ? "תאר פציעות, כאבים או מגבלות תנועה."
    : "Describe any injuries, pain, or movement limitations.";
}

// Calisthenics style implies bodyweight training is available even if the
// user never checked the Bodyweight box — the server applies the same rule
// independently (see server.js's equipmentForGeneration), so this is
// belt-and-suspenders: it keeps the payload/summary honest about what's
// actually being used, not the sole source of correctness.
//
// Deliberately NOT using the `disabled` attribute to lock the checkbox:
// disabled form controls are excluded from FormData entirely, which would
// drop "bodyweight" from the submitted equipment list and could even trip
// the wizard's own "choose at least one equipment option" check for a user
// who only wanted bodyweight training. Instead the box stays enabled and
// checked, and a "change" listener snaps it back to checked if the user
// tries to uncheck it while Calisthenics is selected.
function applyCalisthenicsImplicitBodyweight() {
  const style = document.querySelector("#trainingStyle")?.value;
  const isCalisthenics = style === "calisthenics";
  const bodyweightInput = document.querySelector('input[name="equipment"][value="bodyweight"]');
  const bodyweightCard = bodyweightInput?.closest(".visual-choice-card");
  const hint = document.querySelector("#calisthenicsBodyweightHint");

  hint?.classList.toggle("hidden", !isCalisthenics);
  bodyweightCard?.classList.toggle("is-implied", isCalisthenics);

  if (bodyweightInput && isCalisthenics) {
    bodyweightInput.checked = true;
  }
}

function preventUncheckingImpliedBodyweight() {
  const bodyweightInput = document.querySelector('input[name="equipment"][value="bodyweight"]');
  if (!bodyweightInput) return;
  bodyweightInput.addEventListener("change", () => {
    const isCalisthenics = document.querySelector("#trainingStyle")?.value === "calisthenics";
    if (isCalisthenics && !bodyweightInput.checked) {
      bodyweightInput.checked = true;
    }
  });
}

function setupVisualSelections() {
  document.querySelectorAll("[data-sync-select]").forEach(group => {
    const select = document.querySelector(`#${group.dataset.syncSelect}`);
    if (!select) return;
    group.querySelectorAll('input[type="radio"]').forEach(input => {
      input.addEventListener("change", () => {
        if (!input.checked) return;
        select.value = input.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        clearWizardError();
      });
    });
  });
  document.querySelectorAll('.visual-choice-card input[type="checkbox"]').forEach(input => {
    input.addEventListener("change", clearWizardError);
  });
  document.querySelector("#trainingStyle")?.addEventListener("change", applyCalisthenicsImplicitBodyweight);
  preventUncheckingImpliedBodyweight();
  applyCalisthenicsImplicitBodyweight();
}

function selectedAvailableDays() {
  return [...document.querySelectorAll('input[name="availableDays"]:checked')].map(input => input.value);
}

function updateAvailableDayLimit() {
  const limit = Number(document.querySelector("#daysPerWeek")?.value || 1);
  const boxes = [...document.querySelectorAll('input[name="availableDays"]')];
  while (boxes.filter(box => box.checked).length > limit) {
    boxes.filter(box => box.checked).at(-1).checked = false;
  }
  const selected = boxes.filter(box => box.checked).length;
  boxes.forEach(box => { box.disabled = !box.checked && selected >= limit; });
  const hint = document.querySelector("#availableDaysHint");
  if (hint) hint.textContent = isHebrew
    ? `בחר בדיוק ${limit} ${limit === 1 ? "יום" : "ימים"}. נבחרו ${selected}.`
    : `Choose exactly ${limit} day${limit === 1 ? "" : "s"}. ${selected} selected.`;
}

function clearWizardError() {
  if (!wizardError) return;
  wizardError.textContent = "";
  wizardError.classList.add("hidden");
}

function showWizardError(message) {
  if (!wizardError) return;
  wizardError.textContent = message;
  wizardError.classList.remove("hidden");
  revealWorkoutControl(wizardError);
  trackEvent("builder_validation_error", { builder: "workout" });
}

// --- Muscle Focus ------------------------------------------------------
//
// Optional step. The default is "balanced" with no selection, which produces
// exactly the legacy request shape, so a user who skips this step is
// unaffected. Nothing here is derived from sex, gender or any other profile
// field -- personalization comes only from what the user explicitly picks.
//
// The IDs below are the engine's own canonical muscle keys (see
// lib/workout-volume-targets.js MUSCLE_POLICY), so no translation layer is
// needed between this UI and the solver contract.
const MUSCLE_FOCUS_MODES = Object.freeze(["balanced", "prioritize", "selected_only"]);
const MUSCLE_FOCUS_DEFAULT_MODE = "balanced";

const FOCUS_MUSCLES = Object.freeze([
  { id: "chest", en: "Chest", he: "חזה", view: "front" },
  { id: "delts", en: "Shoulders / Delts", he: "כתפיים", view: "front" },
  { id: "biceps", en: "Biceps", he: "יד קדמית", view: "front" },
  { id: "core", en: "Core / Abs", he: "בטן וליבה", view: "front" },
  { id: "quads", en: "Quads", he: "ארבע ראשי", view: "front" },
  { id: "calves", en: "Calves", he: "תאומים", view: "front" },
  { id: "back", en: "Back", he: "גב", view: "back" },
  { id: "rear_delts", en: "Rear Delts", he: "כתף אחורית", view: "back" },
  { id: "traps", en: "Traps", he: "טרפז", view: "back" },
  { id: "triceps", en: "Triceps", he: "יד אחורית", view: "back" },
  { id: "glutes", en: "Glutes", he: "ישבן", view: "back" },
  { id: "hamstrings", en: "Hamstrings", he: "מיתר הברך", view: "back" }
]);

const muscleFocusState = {
  mode: MUSCLE_FOCUS_DEFAULT_MODE,
  selected: new Set(),
  view: "front"
};

const muscleLabel = (muscle) => (isHebrew ? muscle.he : muscle.en);

// Original simplified silhouette built from plain rounded rectangles and
// ellipses. Not a medical chart and not traced from any third-party artwork.
// Purely a convenience layer: it is aria-hidden and every region has an
// equivalent text chip, which is the authoritative control.
function muscleDiagramSvg(view) {
  const regions = {
    front: [
      { id: "delts", shapes: '<ellipse cx="34" cy="52" rx="12" ry="9"/><ellipse cx="86" cy="52" rx="12" ry="9"/>' },
      { id: "chest", shapes: '<rect x="42" y="46" width="36" height="24" rx="8"/>' },
      { id: "biceps", shapes: '<rect x="20" y="64" width="13" height="30" rx="6"/><rect x="87" y="64" width="13" height="30" rx="6"/>' },
      { id: "core", shapes: '<rect x="47" y="74" width="26" height="34" rx="7"/>' },
      { id: "quads", shapes: '<rect x="42" y="118" width="16" height="44" rx="8"/><rect x="62" y="118" width="16" height="44" rx="8"/>' },
      { id: "calves", shapes: '<rect x="44" y="168" width="13" height="30" rx="6"/><rect x="63" y="168" width="13" height="30" rx="6"/>' }
    ],
    back: [
      { id: "traps", shapes: '<path d="M44 40 L76 40 L68 60 L52 60 Z"/>' },
      { id: "rear_delts", shapes: '<ellipse cx="34" cy="54" rx="12" ry="9"/><ellipse cx="86" cy="54" rx="12" ry="9"/>' },
      { id: "back", shapes: '<rect x="42" y="62" width="36" height="42" rx="8"/>' },
      { id: "triceps", shapes: '<rect x="20" y="66" width="13" height="30" rx="6"/><rect x="87" y="66" width="13" height="30" rx="6"/>' },
      { id: "glutes", shapes: '<rect x="42" y="110" width="36" height="22" rx="10"/>' },
      { id: "hamstrings", shapes: '<rect x="42" y="136" width="16" height="40" rx="8"/><rect x="62" y="136" width="16" height="40" rx="8"/>' }
    ]
  }[view] || [];

  const body = `
    <ellipse class="muscle-body" cx="60" cy="24" rx="14" ry="16"/>
    <rect class="muscle-body" x="38" y="42" width="44" height="70" rx="14"/>
    <rect class="muscle-body" x="18" y="50" width="16" height="52" rx="8"/>
    <rect class="muscle-body" x="86" y="50" width="16" height="52" rx="8"/>
    <rect class="muscle-body" x="40" y="110" width="18" height="90" rx="9"/>
    <rect class="muscle-body" x="62" y="110" width="18" height="90" rx="9"/>`;

  const regionSvg = regions
    .map((region) => `<g class="muscle-region" data-muscle-region="${region.id}">${region.shapes}</g>`)
    .join("");

  return `<svg viewBox="0 0 120 210" role="presentation" focusable="false">${body}${regionSvg}</svg>`;
}

function renderMuscleChips() {
  const grid = document.querySelector("#muscleChipGrid");
  if (!grid) return;
  grid.innerHTML = FOCUS_MUSCLES.map((muscle) => `
    <button
      type="button"
      class="muscle-chip"
      data-muscle="${muscle.id}"
      aria-pressed="${muscleFocusState.selected.has(muscle.id) ? "true" : "false"}"
    >${escapeHtml(muscleLabel(muscle))}</button>`).join("");
}

function syncMuscleFocusUi() {
  const picker = document.querySelector("#muscleFocusPicker");
  if (picker) picker.hidden = muscleFocusState.mode === "balanced";

  document.querySelectorAll("#muscleChipGrid .muscle-chip").forEach((chip) => {
    const on = muscleFocusState.selected.has(chip.dataset.muscle);
    chip.setAttribute("aria-pressed", on ? "true" : "false");
    // Selection is never signalled by colour alone -- the chip also carries
    // a state class that adds a check glyph and a border weight change.
    chip.classList.toggle("is-selected", on);
  });

  const diagram = document.querySelector("#muscleDiagram");
  if (diagram) {
    diagram.innerHTML = muscleDiagramSvg(muscleFocusState.view);
    diagram.querySelectorAll("[data-muscle-region]").forEach((region) => {
      region.classList.toggle("is-selected", muscleFocusState.selected.has(region.dataset.muscleRegion));
    });
  }

  document.querySelectorAll("[data-body-view]").forEach((switchButton) => {
    const active = switchButton.dataset.bodyView === muscleFocusState.view;
    switchButton.classList.toggle("is-active", active);
    switchButton.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function toggleMuscle(id) {
  if (!FOCUS_MUSCLES.some((muscle) => muscle.id === id)) return;
  if (muscleFocusState.selected.has(id)) muscleFocusState.selected.delete(id);
  else muscleFocusState.selected.add(id);
  clearMuscleFocusError();
  syncMuscleFocusUi();
  clearStaleSignupPrompt();
  if (wizardStepIndex === wizardSteps.length - 1) renderWizardReview();
}

function clearMuscleFocusError() {
  document.querySelector("#muscleFocusError")?.classList.add("hidden");
}

// Canonical payload fragment. Selection is only meaningful when a focus mode
// is active, so balanced always sends an empty array.
function muscleFocusPayload() {
  const mode = MUSCLE_FOCUS_MODES.includes(muscleFocusState.mode)
    ? muscleFocusState.mode
    : MUSCLE_FOCUS_DEFAULT_MODE;
  const selectedMuscles = mode === "balanced"
    ? []
    : FOCUS_MUSCLES.filter((muscle) => muscleFocusState.selected.has(muscle.id)).map((muscle) => muscle.id);
  return { muscleFocusMode: mode, selectedMuscles };
}

// Restores state from a saved plan or older document. Anything missing or
// unrecognised falls back to balanced rather than throwing.
function applyMuscleFocus(source) {
  const mode = MUSCLE_FOCUS_MODES.includes(source?.muscleFocusMode)
    ? source.muscleFocusMode
    : MUSCLE_FOCUS_DEFAULT_MODE;
  const selected = Array.isArray(source?.selectedMuscles) ? source.selectedMuscles : [];
  muscleFocusState.mode = mode;
  muscleFocusState.selected = new Set(
    selected.filter((id) => FOCUS_MUSCLES.some((muscle) => muscle.id === id))
  );
  const radio = document.querySelector(`input[name="muscleFocusMode"][value="${mode}"]`);
  if (radio) radio.checked = true;
  syncMuscleFocusUi();
  return muscleFocusPayload();
}

function setupMuscleFocus() {
  if (!document.querySelector("#muscleFocusPicker")) return;
  renderMuscleChips();

  document.querySelectorAll('input[name="muscleFocusMode"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      muscleFocusState.mode = radio.value;
      clearMuscleFocusError();
      syncMuscleFocusUi();
    });
  });

  document.querySelector("#muscleChipGrid")?.addEventListener("click", (event) => {
    const chip = event.target.closest(".muscle-chip");
    if (chip) toggleMuscle(chip.dataset.muscle);
  });

  document.querySelector("#muscleDiagram")?.addEventListener("click", (event) => {
    const region = event.target.closest("[data-muscle-region]");
    if (region) toggleMuscle(region.dataset.muscleRegion);
  });

  document.querySelectorAll("[data-body-view]").forEach((switchButton) => {
    switchButton.addEventListener("click", () => {
      muscleFocusState.view = switchButton.dataset.bodyView === "back" ? "back" : "front";
      syncMuscleFocusUi();
    });
  });

  syncMuscleFocusUi();
}

function validateMuscleFocus() {
  const { muscleFocusMode, selectedMuscles } = muscleFocusPayload();
  if (muscleFocusMode === "balanced") return "";
  if (selectedMuscles.length > 0) return "";
  // Never silently downgrade the user's choice back to balanced -- say what
  // is missing and let them fix it.
  return muscleFocusMode === "prioritize"
    ? (isHebrew
        ? "בחרו לפחות שריר אחד לתעדוף, או חזרו למצב מאוזן."
        : "Select at least one muscle to prioritize, or switch back to Balanced.")
    : (isHebrew
        ? "בחרו לפחות שריר אחד לתוכנית ממוקדת, או חזרו למצב מאוזן."
        : "Select at least one muscle for a selected-muscle plan, or switch back to Balanced.");
}

function validateWizardStep(index) {
  const keys = (wizardSteps[index]?.dataset.wizardStep || '').split(',');
  for (const key of keys) {
  if (key === "goal" && !document.querySelector("#goal")?.value) return isHebrew ? "בחר מטרה עיקרית כדי להמשיך." : "Choose a primary goal to continue.";
  if (key === "experience" && !document.querySelector("#experience")?.value) return isHebrew ? "בחר את רמת הניסיון שלך." : "Choose your training experience.";
  if (key === "equipment" && !document.querySelector('input[name="equipment"]:checked')) return isHebrew ? "בחר לפחות אפשרות ציוד אחת." : "Choose at least one equipment option.";
  if (key === "schedule") {
    const duration = Number(document.querySelector("#sessionDuration")?.value);
    const days = Number(document.querySelector("#daysPerWeek")?.value);
    if (!Number.isInteger(duration) || duration < 20 || duration > 180) return isHebrew ? "הזן משך אימון בין 20 ל־180 דקות." : "Enter a session duration between 20 and 180 minutes.";
    if (!Number.isInteger(days) || days < 1 || days > 7) return isHebrew ? "בחר בין יום אחד לשבעה ימים בשבוע." : "Choose between 1 and 7 training days per week.";
    if (selectedAvailableDays().length !== days) return isHebrew ? `בחר בדיוק ${days} ימים זמינים.` : `Choose exactly ${days} available day${days === 1 ? "" : "s"}.`;
  }
  if (key === "muscleFocus") { const error = validateMuscleFocus(); if (error) return error; }
  if (key === "suitability") {
    const error = workoutSuitabilityError({ age: document.querySelector("#age")?.value, screeningStatus: form.querySelector('[name="screeningStatus"]')?.value }, currentLanguage);
    if (error) return error;
  }
  }
  return "";
}

function renderWizardReview() {
  const review = document.querySelector("#wizardReview");
  if (!review) return;
  const formData = new FormData(form);
  const readable = value => document.querySelector(`option[value="${CSS.escape(String(value || ""))}"]`)?.textContent || value || "—";
  // Equipment values are canonical ids — resolve display text through the
  // active locale (currentLanguage), never unconditionally through Hebrew.
  const equipment = buildEquipmentSummaryText(currentLanguage, formData.getAll("equipment"));
  const days = [...form.querySelectorAll('.weekday-grid input[name="availableDays"]:checked')]
    .map(input => input.closest('label')?.querySelector('span')?.textContent?.trim() || input.value)
    .join(', ');
  const focus = muscleFocusPayload();
  const muscleModeLabel = form.querySelector(`[name="muscleFocusMode"][value="${focus.muscleFocusMode}"]`)?.closest('label')?.querySelector('strong')?.textContent || '';
  const muscles = FOCUS_MUSCLES.filter(m => focus.selectedMuscles.includes(m.id)).map(muscleLabel).join(', ');
  const rows = [
    [isHebrew ? 'מטרה' : 'Goal', readable(formData.get('goal'))],
    [isHebrew ? 'ניסיון' : 'Experience', readable(formData.get('experience'))],
    [isHebrew ? 'ציוד' : 'Equipment', equipment],
    [isHebrew ? 'אימונים' : 'Schedule', `${formData.get('daysPerWeek')} ${isHebrew ? 'בשבוע' : 'days/week'}`],
    [isHebrew ? 'ימים' : 'Days', days],
    [isHebrew ? 'מיקוד' : 'Muscle focus', [muscleModeLabel, muscles].filter(Boolean).join(': ')]
  ];
  review.innerHTML = `<strong>${isHebrew ? 'סיכום התוכנית שלך' : 'Your plan at a glance'}</strong><dl>${rows.map(([label,value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value))}</dd></div>`).join('')}</dl>`;
}

function clearStaleSignupPrompt() {
  if (!statusElement.classList.contains('guest-signup-prompt')) return;
  statusElement.replaceChildren();
  statusElement.classList.remove('guest-signup-prompt');
}

function renderWizardStep(focus = false) {
  clearStaleSignupPrompt();
  wizardSteps.forEach((step, index) => { step.classList.toggle("is-active", index === wizardStepIndex); step.hidden = index !== wizardStepIndex; });
  const step = wizardSteps[wizardStepIndex];
  const total = wizardSteps.length;
  if (wizardProgressBar) wizardProgressBar.style.width = `${((wizardStepIndex + 1) / total) * 100}%`;
  if (wizardStepLabel) wizardStepLabel.textContent = isHebrew ? `שלב ${wizardStepIndex + 1} מתוך ${total}` : `Step ${wizardStepIndex + 1} of ${total}`;
  if (wizardStepTitle) wizardStepTitle.textContent = window.FuelSimpleUI?.copy(step.dataset.simpleTitle) || (isHebrew ? step.dataset.stepTitleHe : step.dataset.stepTitleEn);
  if (wizardBackButton) wizardBackButton.disabled = wizardStepIndex === 0;
  const isLast = wizardStepIndex === total - 1;
  wizardNextButton?.classList.toggle("hidden", isLast);
  button?.classList.toggle("hidden", !isLast);
  if (isLast) renderWizardReview();
  form.querySelectorAll('[data-journey-stage]').forEach(control => {
    const index = Number(control.dataset.journeyStage);
    control.disabled = generationInFlight || index > wizardStepIndex;
    if (index === wizardStepIndex) control.setAttribute("aria-current", "step");
    else control.removeAttribute("aria-current");
    control.classList.toggle("is-complete", index < wizardStepIndex);
  });
  clearWizardError();
  if (focus) {
    step.querySelector('.simple-step-title')?.focus({ preventScroll: true });
    form.querySelector('.wizard-progress')?.scrollIntoView({ behavior: "auto", block: "start" });
  }
}

wizardNextButton?.addEventListener("click", () => {
  const error = validateWizardStep(wizardStepIndex);
  if (error) return showWizardError(error);
  wizardStepIndex = Math.min(wizardSteps.length - 1, wizardStepIndex + 1);
  renderWizardStep(true);
});

wizardBackButton?.addEventListener("click", () => {
  wizardStepIndex = Math.max(0, wizardStepIndex - 1);
  renderWizardStep(true);
});

form.querySelectorAll('[data-journey-stage]').forEach(control => control.addEventListener('click', () => {
  const index = Number(control.dataset.journeyStage);
  if (generationInFlight || index > wizardStepIndex) return;
  wizardStepIndex = index;
  renderWizardStep(true);
}));
form.addEventListener('keydown', event => {
  // Enter in a field advances a stage, never accidentally generates a plan.
  if (event.key !== 'Enter' || event.target.closest('button, textarea, summary')) return;
  event.preventDefault();
  if (!generationInFlight && wizardStepIndex < wizardSteps.length - 1) wizardNextButton.click();
});
form.addEventListener('change', () => {
  clearStaleSignupPrompt();
  if (wizardStepIndex === wizardSteps.length - 1) renderWizardReview();
});
form.addEventListener('input', clearStaleSignupPrompt);

document.querySelector("#daysPerWeek")?.addEventListener("change", updateAvailableDayLimit);
document.querySelectorAll('input[name="availableDays"]').forEach(input => input.addEventListener("change", updateAvailableDayLimit));

applyBuilderLanguage();
if (wizardNextButton) wizardNextButton.textContent = window.FuelSimpleUI?.copy('next') || wizardNextButton.textContent;
if (wizardBackButton) wizardBackButton.textContent = window.FuelSimpleUI?.copy('back') || wizardBackButton.textContent;
setupVisualSelections();
setupMuscleFocus();
updateAvailableDayLimit();
renderWizardStep();


const goalCardCopy = isHebrew ? {
  buildMuscle: ["בניית שריר", "הגדלת מסת השריר ופיתוח מראה שרירי"],
  loseFat: ["ירידה באחוזי שומן", "שיפור החיטוב והרכב הגוף"],
  increaseStrength: ["שיפור כוח", "הרמת משקלים גבוהים יותר ושיפור ביצועים"],
  improveSkills: ["שיפור מיומנויות קליסטניקס", "פיתוח שליטה לתרגילים כמו פלאנץ'"],
  maintainPerformance: ["שמירה על מסת שריר", "שמירה על שריר באמצעות אימון עקבי"]
} : {
  buildMuscle: ["Build muscle", "Add size and muscular development"],
  loseFat: ["Lose fat", "Improve definition and body composition"],
  increaseStrength: ["Increase strength", "Lift more and improve performance"],
  improveSkills: ["Improve calisthenics skills", "Build control for skills such as planche"],
  maintainPerformance: ["Maintain muscle", "Maintain muscle with consistent training"]
};

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (generationInFlight) return;

  const invalid = wizardSteps.findIndex((_,index) => validateWizardStep(index));
  const currentError = invalid < 0 ? '' : validateWizardStep(invalid);
  if (currentError) {
    wizardStepIndex = invalid;
    renderWizardStep();
    showWizardError(currentError);
    return;
  }

  const goalSelect = document.querySelector("#goal");
  const goalError = document.querySelector("#goalChoiceError");
  if (!goalSelect?.value) {
    trackEvent("builder_validation_error", { builder: "workout" });
    if (goalError) {
      goalError.textContent = isHebrew ? "בחר מטרה עיקרית כדי להמשיך." : "Choose a primary goal to continue.";
      goalError.classList.remove("hidden");
    }
    document.querySelector("#goalChoices")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  measureFormStage('builder_form_completed');

  if (!auth.currentUser) {
    const nextPath = "/workout-builder.html?resumeGuest=workout";
    try { sessionStorage.setItem("fp-guest-trial-v1:workout", JSON.stringify({ savedAt: Date.now(), payload: workoutDraftFields(serializeForm(form), muscleFocusPayload()) })); } catch {
      setStatus(isHebrew ? "לא ניתן לשמור את התשובות בדפדפן הזה. אפשר אחסון בדפדפן לפני המעבר להתחברות כדי לא לאבד את התשובות." : "This browser could not save your answers. Enable browser storage before continuing to sign in so your answers are not lost.", true);
      revealWorkoutControl(statusElement);
      return;
    }
    measureFormStage('builder_auth_required');
    showSignupPrompt(statusElement, "workout", nextPath, isHebrew, (method) => trackEvent("signup_handoff", { builder: "workout", method }));
    revealWorkoutControl(statusElement);
    return;
  }

  setStatus(
    isHebrew
      ? "יוצר את תוכנית האימונים שלך..."
      : "Generating your workout program..."
  );

  hideResult();

  const formData = new FormData(form);

  const payload = {
    ...healthScreeningPayload(form),
    goal: formData.get("goal"),
    priority: derivePriorityFromGoal(formData.get("goal")),
    experience: formData.get("experience"),
    // Optional plan context. It is stored with the generated plan but does
    // not alter exercise selection, volume policy or dosage.
    gender: formData.get("gender") || "",
    age: Number(formData.get("age")),
    daysPerWeek: Number(formData.get("daysPerWeek")),
    sessionDuration: Number(
      formData.get("sessionDuration")
    ),
    trainingStyle: formData.get("trainingStyle"),
    equipment: formData.getAll("equipment"),
    availableDays: formData.getAll("availableDays"),
    limitations:
      formData.get("limitations")?.trim() ||
      (isHebrew ? "ללא מגבלות" : "None"),
    language: currentLanguage,
    // Canonical contract shared with the solver. Defaults to
    // { muscleFocusMode: "balanced", selectedMuscles: [] }, which is
    // behaviourally identical to the previous request that omitted them.
    ...muscleFocusPayload()
  };

  setLoading(true);
  let failureReason = "network_or_timeout";
  try {
    const response = await builderFetch("/api/workout-builder", {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(payload)
    });

    failureReason = response.ok ? "empty_result" : generationFailureCategory(response.status);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const mappedMessage = builderErrorMessage({
        status: response.status,
        data,
        language: currentLanguage,
        fallback: isHebrew ? "לא ניתן היה ליצור את תוכנית האימון" : "Could not generate the workout program"
      });
      const error = new Error(
        mappedMessage || data.error ||
          (
            isHebrew
              ? "לא ניתן היה ליצור את תוכנית האימונים"
              : "Could not generate the workout program"
          )
      );
      // The API already returns validation "details" in the active
      // language (server.js translates them for language:"he" requests)
      // — surface them instead of only the generic top-level message.
      error.reviewStep = data.code === "CHECK_EQUIPMENT" ? "equipment" : data.code === "CHECK_SCHEDULE" ? "schedule" : null;
      error.details = Array.isArray(data.details) ? data.details : [];
      throw error;
    }

    setStatus("");

if (data?.program && Array.isArray(data.program.sessions) && data.program.sessions.length) {
  data.program.recipientGender = document.querySelector('#gender')?.value || 'default';
  data.program.demonstrationModel = demonstrationModel(document.querySelector('#gender')?.value || 'default');
  const sessionCount = Array.isArray(data.program.sessions)
    ? data.program.sessions.length
    : Number(data.program.daysPerWeek) || 0;
  // Carry the focus choice on the plan object itself. saveWorkoutPlan spreads
  // the whole plan into the saved document and Social snapshots are built
  // from the same object, so the preference survives save, reopen, copy and
  // sharing without a schema migration. The server's own value wins if it
  // echoes one back; otherwise the request's choice is recorded.
  const requestedFocus = muscleFocusPayload();
  window.currentWorkoutProgram = {
    ...data.program,
    replacementPreferences: {equipment: payload.equipment, trainingStyle: payload.trainingStyle, goal: payload.goal, experience: payload.experience},
    muscleFocusMode: data.program.muscleFocusMode || requestedFocus.muscleFocusMode,
    selectedMuscles: Array.isArray(data.program.selectedMuscles)
      ? data.program.selectedMuscles
      : requestedFocus.selectedMuscles,
    weeklyScheduleDays:
      Array.isArray(data.program.weeklyScheduleDays) &&
      data.program.weeklyScheduleDays.length === sessionCount
        ? data.program.weeklyScheduleDays
        : createWeeklyScheduleDays(sessionCount)
  };

  window.currentWeeklyVolume = data.weeklyVolume || null;

  failureReason = "display_error";
  renderProgram(data.program, data.weeklyVolume);
  trackEvent("workout_generated", {
    source: "ai_workout_builder"
  });
  window.fpFeedback?.revealResult(resultElement);
  if (resumedGuestDraft) { clearGuestDraft("workout"); resumedGuestDraft = false; }
  return;
}
    trackEvent("generation_failed", { builder: "workout", reason: "empty_result" });
    setStatus(isHebrew ? "לא התקבלה תוכנית. התשובות שלך נשמרו בטופס; אפשר לנסות שוב." : "No plan was returned. Your answers are still here; please try again.", true);
  } catch (error) {
    trackEvent("generation_failed", { builder: "workout", reason: failureReason });
    console.error("Workout builder request failed:", failureReason);
    if (failureReason === "network_or_timeout" || failureReason === "display_error" || failureReason === "empty_result") {
      const message = failureReason === "network_or_timeout"
        ? (isHebrew ? "לא הצלחנו להתחבר. בדקו את החיבור ונסו שוב." : "Could not connect. Check your connection and try again.")
        : (isHebrew ? "לא הצלחנו להציג את התוכנית. נסו שוב." : "Could not display your plan. Please try again.");
      setStatus(message + (isHebrew ? " התשובות עדיין בטופס." : " Your answers are still in the form."), true);
      return;
    }

    const detailLines = Array.isArray(error.details) && error.details.length > 0
      ? error.details.map((detail) => `• ${detail}`).join("\n")
      : "";
    setStatus(detailLines ? `${error.message}\n${detailLines}` : error.message, true);
    const reviewIndex = wizardSteps.findIndex(step => step.dataset.wizardStep.split(",").includes(error.reviewStep));
    if (reviewIndex >= 0) {
      const review = document.createElement("button");
      review.type = "button";
      review.className = "guest-signup-button";
      review.textContent = error.reviewStep === "equipment"
        ? (isHebrew ? "בדיקת הציוד" : "Review equipment")
        : (isHebrew ? "בדיקת לוח האימונים" : "Review schedule");
      review.addEventListener("click", () => {
        setStatus("");
        wizardStepIndex = reviewIndex;
        renderWizardStep(true);
      });
      statusElement.append(document.createElement("br"), review);
    }
  } finally {
    setLoading(false);
    if (statusElement.classList.contains("error")) revealWorkoutControl(statusElement);
  }
});
function setLoading(isLoading) {
  generationInFlight = isLoading;
  form.setAttribute("aria-busy", String(isLoading));
  // Keep the request and the displayed answers consistent while generating.
  if (isLoading) {
    wizardSteps.forEach(step => step.setAttribute('inert', ''));
    form.querySelectorAll('button').forEach(control => {
      control.dataset.wasDisabled = String(control.disabled);
      control.disabled = true;
    });
  } else {
    wizardSteps.forEach(step => step.removeAttribute('inert'));
    form.querySelectorAll('[data-was-disabled]').forEach(control => {
      control.disabled = control.dataset.wasDisabled === 'true';
      delete control.dataset.wasDisabled;
    });
  }
  button.disabled = isLoading;
  button.textContent = isLoading
    ? ui.generating
    : ui.generate;
  window.fpFeedback?.setGenerating({anchor:statusElement,kind:'workout',language:currentLanguage,loading:isLoading});
}
async function saveWorkoutPlan(plan) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("User is not signed in.");
  }

  const workoutPlansRef = collection(
    db,
    "users",
    user.uid,
    "workoutPlans"
  );

  return addDoc(workoutPlansRef, {
    name: plan.programName || "Workout Plan",
    active: false,
    plan: {
      ...plan,
      weeklyScheduleDays:
        Array.isArray(plan.weeklyScheduleDays) &&
        plan.weeklyScheduleDays.length ===
          (Array.isArray(plan.sessions) ? plan.sessions.length : 0)
          ? plan.weeklyScheduleDays
          : createWeeklyScheduleDays(
              Array.isArray(plan.sessions) ? plan.sessions.length : 0
            )
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}
function setStatus(message, isError = false) {
  statusElement.classList.remove("guest-signup-prompt");
  statusElement.textContent = message;
  statusElement.classList.toggle("error", isError);
}

function hideResult() {
  resultElement.classList.add("hidden");
  resultElement.innerHTML = "";
}
const hebrewWorkoutTerms = {
  "Hypertrophy Bulk Program": "תוכנית אימונים לבניית מסת שריר",
  "Upper Body Push": "פלג גוף עליון – דחיפה",
  "Upper Body Pull": "פלג גוף עליון – משיכה",
  "Upper Body Hypertrophy": "היפרטרופיה – פלג גוף עליון",
  "Lower Body Hypertrophy": "היפרטרופיה – פלג גוף תחתון",
  "Full Body Hypertrophy": "היפרטרופיה – פול באדי",
  "Full Body": "אימון פול באדי",
  "Upper / Lower": "פלג גוף עליון / תחתון",
  "Push / Pull / Legs": "פוש / פול / רגליים",
  "Full Body + Upper / Lower": "פול באדי + פלג גוף עליון / תחתון",
  "Push / Pull / Legs + Upper / Lower": "פוש / פול / רגליים + פלג גוף עליון / תחתון",
  "Upper Body": "פלג גוף עליון",
  "Lower Body": "פלג גוף תחתון",
  Push: "פוש",
  Pull: "פול",
  Legs: "רגליים",
  "Push Day": "אימון פוש",
  "Pull Day": "אימון פול",
  "Leg Day": "אימון רגליים",

  "Dumbbell Bench Press": "לחיצת חזה עם משקולות יד",
  "Dumbbell Shoulder Press": "לחיצת כתפיים עם משקולות יד",
  "Cable Lateral Raise": "הרחקת כתפיים בכבל",
  "Tricep Dips": "מקבילים ליד אחורית",
  "Pull-up": "מתח",
  "Pull-ups": "מתח",
  "Bodyweight Row": "חתירה במשקל גוף",
  "Bodyweight Rows": "חתירה במשקל גוף",
  "Lat Pulldown": "משיכת פולי עליון",
  "Seated Row": "חתירה בישיבה",
  "Chest Press": "לחיצת חזה",
  "Incline Chest Press": "לחיצת חזה בשיפוע",
  "Shoulder Press": "לחיצת כתפיים",
  "Lateral Raise": "הרחקת כתפיים",
  "Biceps Curl": "כפיפת מרפק",
  "Triceps Pushdown": "פשיטת מרפק בפולי",
  "Leg Press": "לחיצת רגליים",
  "Leg Extension": "פשיטת ברך",
  "Leg Curl": "כפיפת ברך",
  "Calf Raise": "עליות תאומים",
  "Push-up": "שכיבות סמיכה",
  "Dips": "מקבילים",
  "Plank": "פלאנק",

  Chest: "חזה",
  Back: "גב",
  Shoulders: "כתפיים",
  "Rear Delts": "כתפיים אחוריות",
  Traps: "טרפז",
  Biceps: "יד קדמית",
  Triceps: "יד אחורית",
  Quads: "ארבע ראשי",
  Hamstrings: "המסטרינג",
  Glutes: "ישבן",
  Calves: "תאומים",
  Core: "שרירי ליבה",

  Dumbbell: "משקולות יד",
  Dumbbells: "משקולות יד",
  Machine: "מכונה",
  Machines: "מכונות",
  Cable: "כבלים",
  Barbell: "מוט ומשקולות",
  Bodyweight: "משקל גוף",
  "Pull-up Bar": "מתח",
  "Gymnastic Rings": "טבעות",

  buildMuscle: "בניית שריר",
  loseFat: "ירידה באחוזי שומן",
  increaseStrength: "שיפור כוח",
  improveSkills: "שיפור מיומנויות",
  maintainPerformance: "שמירה על מסת שריר"
};

// A saved program can predate the language sanitizer or arrive from a shared
// plan. Keep structural display values readable in English rather than
// showing a Hebrew muscle name or a raw goal key.
const englishWorkoutDisplayTerms = Object.freeze({
  "חזה": "Chest",
  "גב": "Back",
  "כתפיים": "Shoulders",
  "כתפיים אחוריות": "Rear Delts",
  "טרפז": "Traps",
  "יד קדמית": "Biceps",
  "יד אחורית": "Triceps",
  "ארבע ראשי": "Quads",
  "המסטרינג": "Hamstrings",
  "ישבן": "Glutes",
  "תאומים": "Calves",
  "שרירי ליבה": "Core",
  buildMuscle: "Build Muscle",
  loseFat: "Fat Loss",
  increaseStrength: "Increase Strength",
  improveSkills: "Improve Skills",
  maintainPerformance: "Maintain Muscle"
});

function translateWorkoutValue(value = "") {
  const original = String(value).trim();
  const text = MUSCLE_DISPLAY_NAMES[original.toLowerCase()] || original;

  if (!text) return text;
  if (!isHebrew) return englishWorkoutDisplayTerms[text] || text;

  if (hebrewWorkoutTerms[text]) {
    return hebrewWorkoutTerms[text];
  }

  let translated = text;

  Object.entries(hebrewWorkoutTerms)
    .sort(([first], [second]) => second.length - first.length)
    .forEach(([english, hebrew]) => {
      translated = translated.replaceAll(english, hebrew);
    });

  return translated;
}
// Maps the canonical setCredits muscle keys (lib/workout-setcredits-map.js)
// to the English display label translateWorkoutValue()/hebrewWorkoutTerms
// already know how to localize. Display-only: the muscle KEY used for
// calculation always stays the canonical lowercase key from the server.
const MUSCLE_DISPLAY_NAMES = {
  chest: "Chest",
  back: "Back",
  delts: "Shoulders",
  rear_delts: "Rear Delts",
  biceps: "Biceps",
  triceps: "Triceps",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
  core: "Core",
  traps: "Traps"
};

// Weekly volume needs to answer "which body part?", not show a tiny
// exercise screenshot. These small, original SVG anatomy figures use the
// same abstract front/back silhouette as the muscle-focus picker and mark
// the relevant region in a high-contrast coral tone.
const MUSCLE_ANATOMY_VIEW = {
  chest: "front", delts: "front", biceps: "front", core: "front", quads: "front", calves: "front",
  back: "back", rear_delts: "back", triceps: "back", traps: "back", glutes: "back", hamstrings: "back"
};

function muscleAnatomySvg(targetMuscle) {
  const view = MUSCLE_ANATOMY_VIEW[targetMuscle] || "front";
  const regions = {
    front: [
      ["delts", '<ellipse cx="34" cy="52" rx="12" ry="9"/><ellipse cx="86" cy="52" rx="12" ry="9"/>'],
      ["chest", '<rect x="42" y="46" width="36" height="24" rx="8"/>'],
      ["biceps", '<rect x="20" y="64" width="13" height="30" rx="6"/><rect x="87" y="64" width="13" height="30" rx="6"/>'],
      ["core", '<rect x="47" y="74" width="26" height="34" rx="7"/>'],
      ["quads", '<rect x="42" y="118" width="16" height="44" rx="8"/><rect x="62" y="118" width="16" height="44" rx="8"/>'],
      ["calves", '<rect x="44" y="168" width="13" height="30" rx="6"/><rect x="63" y="168" width="13" height="30" rx="6"/>']
    ],
    back: [
      ["traps", '<path d="M44 40 L76 40 L68 60 L52 60 Z"/>'],
      ["rear_delts", '<ellipse cx="34" cy="54" rx="12" ry="9"/><ellipse cx="86" cy="54" rx="12" ry="9"/>'],
      ["back", '<rect x="42" y="62" width="36" height="42" rx="8"/>'],
      ["triceps", '<rect x="20" y="66" width="13" height="30" rx="6"/><rect x="87" y="66" width="13" height="30" rx="6"/>'],
      ["glutes", '<rect x="42" y="110" width="36" height="22" rx="10"/>'],
      ["hamstrings", '<rect x="42" y="136" width="16" height="40" rx="8"/><rect x="62" y="136" width="16" height="40" rx="8"/>'],
      ["calves", '<rect x="44" y="178" width="13" height="22" rx="6"/><rect x="63" y="178" width="13" height="22" rx="6"/>']
    ]
  }[view];
  const body = '<ellipse class="anatomy-body" cx="60" cy="24" rx="14" ry="16"/><rect class="anatomy-body" x="38" y="42" width="44" height="70" rx="14"/><rect class="anatomy-body" x="18" y="50" width="16" height="52" rx="8"/><rect class="anatomy-body" x="86" y="50" width="16" height="52" rx="8"/><rect class="anatomy-body" x="40" y="110" width="18" height="90" rx="9"/><rect class="anatomy-body" x="62" y="110" width="18" height="90" rx="9"/>';
  const overlays = regions.map(([id, shape]) => `<g class="anatomy-region${id === targetMuscle ? " is-targeted" : ""}">${shape}</g>`).join("");
  return `<svg class="muscle-anatomy-svg" viewBox="0 0 120 210" role="presentation" focusable="false" data-anatomy-view="${view}">${body}${overlays}</svg>`;
}

// Whole numbers render without a decimal; a value only carrying fractional
// (indirect) credit renders with exactly one decimal place, never more.
function formatVolumeNumber(value) {
  const rounded = Math.round((Number(value) || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function renderWeeklyVolumeSummary(weeklyVolume) {
  const perMuscle = weeklyVolume?.perMuscle || {};
  // Hide unused muscle cards only; keep the full volume data for validation.
  const muscles = Object.keys(perMuscle).filter((key) => MUSCLE_DISPLAY_NAMES[key] && Number(perMuscle[key]?.total) > 0);

  if (!muscles.length && !Number(weeklyVolume?.unknownExercises)) return "";

  const rows = muscles
    .map((muscleKey) => {
      const entry = perMuscle[muscleKey];
      const range = entry.targetRange;
      const total = Number(entry.total) || 0;
      const direct = Number(entry.direct) || 0;
      const fractional = Number(entry.fractional) || 0;

      // "secondary" and "not-targeted" are never below/above/preferred --
      // they're a distinct, deliberately non-alarming status: a muscle the
      // server classified as never able to gate a successful plan (see
      // lib/workout-volume-targets.js's classifyMuscleRequirement) still
      // shows its real numbers, but must not display a red/amber "Below
      // minimum" verdict implying it's mandatory when it isn't. "incomplete"
      // means the server's mapping coverage wasn't 100% for this response
      // (should only appear on stale/legacy data -- a fresh generation is
      // gated on 100% coverage before it's ever returned as successful).
      //
      // For a REQUIRED muscle, "below"/"above" mean the hard gate actually
      // failed (should never reach a successful response) -- the two
      // statuses that matter day-to-day are "valid-below-preferred" and
      // "in-preferred-zone": both are fully valid plans, but sitting at the
      // bare minimum is NOT the same quality outcome as landing in the
      // preferred zone, and must never carry the same reassuring label (see
      // the engine-quality fix this UI implements).
      const statusLabel = {
        below: ui.weeklyVolumeBelow,
        "valid-below-preferred": ui.weeklyVolumeValidBelowPreferred,
        "in-preferred-zone": ui.weeklyVolumeInPreferredZone,
        "valid-above-preferred": ui.weeklyVolumeValidAbovePreferred,
        above: ui.weeklyVolumeAbove,
        secondary: ui.weeklyVolumeSecondary,
        "not-targeted": ui.weeklyVolumeNotTargeted,
        incomplete: ui.weeklyVolumeIncomplete
      }[entry.status] || "";
      const statusClass = entry.status || "unknown";
      const secondaryNote = entry.status === "secondary" ? ui.weeklyVolumeSecondaryNote : "";

      const hasPolicy = Number.isFinite(entry.minimumEffective) && Number.isFinite(entry.hardMaximum);
      // The range bar fills to `total`'s position between 0 and
      // max(hardMaximum, total) * 1.15 -- so an above-maximum value still
      // visibly overflows the marked band instead of clipping at 100%. The
      // shaded band itself now marks the PREFERRED zone, not the whole
      // valid min/max span -- the valid span is wider than what's actually
      // being called "well-targeted".
      const barCeiling = hasPolicy ? entry.hardMaximum : (range ? range.max : Math.max(total, 1));
      const barMax = Math.max(barCeiling, total) * 1.15;
      const fillPercent = Math.min(100, Math.round((total / barMax) * 100));
      const preferredStartPercent = hasPolicy ? Math.round((entry.preferredMin / barMax) * 100) : (range ? Math.round((range.min / barMax) * 100) : 0);
      const preferredEndPercent = hasPolicy ? Math.round((entry.preferredMax / barMax) * 100) : (range ? Math.round((range.max / barMax) * 100) : 100);

      // Presented as two plain ranges instead of "Minimum effective: N".
      // "Minimum effective" reads as a biological threshold -- below it, no
      // growth -- which is not what the number means: it is the bottom of the
      // range this planner programs within. The numbers themselves are
      // unchanged, only how they are described.
      const rangeText = hasPolicy
        ? `${ui.weeklyVolumeProgrammingRange(entry.minimumEffective, entry.hardMaximum)} · ${ui.weeklyVolumeTargetRange(entry.preferredMin, entry.preferredMax)}`
        : (range ? ui.weeklyVolumeRecommendedRange(range.min, range.max) : "");

      return `
        <div class="muscle-volume-row" data-muscle="${escapeHtml(muscleKey)}" data-status="${statusClass}">
          <div class="muscle-volume-row-header">
            <div class="muscle-volume-heading">
              <span class="muscle-volume-visual" aria-hidden="true">${muscleAnatomySvg(muscleKey)}</span>
              <span class="muscle-volume-name">${escapeHtml(translateWorkoutValue(MUSCLE_DISPLAY_NAMES[muscleKey]))}</span>
            </div>
            <span class="muscle-volume-status muscle-volume-status--${statusClass}"${secondaryNote ? ` title="${escapeHtml(secondaryNote)}"` : ""}>${escapeHtml(statusLabel)}</span>
          </div>
          <div class="muscle-volume-numbers">
            <strong>${escapeHtml(ui.weeklyVolumeSets(formatVolumeNumber(total)))}</strong>
            ${rangeText ? `<span class="muscle-volume-range">${escapeHtml(rangeText)}</span>` : ""}
          </div>
          <div class="muscle-volume-bar" title="${escapeHtml(ui.weeklyVolumeDetails(formatVolumeNumber(direct), formatVolumeNumber(fractional)))}">
            ${(hasPolicy || range) ? `<span class="muscle-volume-bar-target" style="left:${preferredStartPercent}%;width:${Math.max(0, preferredEndPercent - preferredStartPercent)}%"></span>` : ""}
            <span class="muscle-volume-bar-fill" style="width:${fillPercent}%"></span>
          </div>
          <details class="muscle-volume-detail">
            <summary>${escapeHtml(ui.weeklyVolumeDetails(formatVolumeNumber(direct), formatVolumeNumber(fractional)))}</summary>
          </details>
          <div class="muscle-volume-actions">
            <button type="button" class="muscle-volume-adjust" data-volume-adjust="${escapeHtml(muscleKey)}" data-volume-delta="1" title="${escapeHtml(ui.weeklyVolumeAdjustHint)}">+ ${escapeHtml(ui.weeklyVolumeAdd)}</button>
            <button type="button" class="muscle-volume-adjust muscle-volume-adjust--lower" data-volume-adjust="${escapeHtml(muscleKey)}" data-volume-delta="-1" title="${escapeHtml(ui.weeklyVolumeAdjustHint)}">− ${escapeHtml(ui.weeklyVolumeLower)}</button>
          </div>
        </div>
      `;
    })
    .join("");

  const unmappedNotice = Number(weeklyVolume?.unknownExercises) > 0
    ? `<p class="muscle-volume-unmapped-notice">${escapeHtml(ui.weeklyVolumeUnmapped)}</p>`
    : "";

  // qualityScore stays a non-gating internal observability signal and is
  // still read from the response, still calculated server-side and still
  // asserted by the engine tests -- it is simply no longer RENDERED.
  // "Program quality score: 93/100" reads as a precise measurement of how
  // good someone's training will be, which the number cannot support: it is
  // an average of per-muscle distance from a programming band. A saved plan
  // that carries the field keeps loading exactly as before; the field is
  // read here and deliberately not shown.
  const qualityScore = Number.isFinite(weeklyVolume?.qualityScore) ? weeklyVolume.qualityScore : null;
  const qualityScoreLine = "";
  void qualityScore;
  const startingWeekNote = `<p class="muscle-volume-starting-week-note">${escapeHtml(ui.weeklyVolumeStartingWeek)}</p>`;

  return `
    <section class="weekly-volume-summary">
      <header class="weekly-volume-header">
        <h3>${escapeHtml(ui.weeklyVolumeTitle)}</h3>
        <p>${escapeHtml(ui.weeklyVolumeSubtitle)}</p>
        <p>${isHebrew ? "הקרדיטים וטווחי הסטים הם אומדני תכנון, לא מדידת התאוששות או אישור בטיחות אישי." : "Set credits and ranges are planning estimates, not measured recovery or individual medical clearance."}</p>
        ${qualityScoreLine}
        ${startingWeekNote}
      </header>
      <div class="muscle-volume-grid">
        ${rows}
      </div>
      ${unmappedNotice}
    </section>
  `;
}

function volumeStatusForAdjustment(entry) {
  const total = Number(entry?.total) || 0;
  const min = Number(entry?.minimumEffective);
  const max = Number(entry?.hardMaximum);
  const preferredMin = Number(entry?.preferredMin);
  const preferredMax = Number(entry?.preferredMax);
  if (Number.isFinite(min) && total < min) return "below";
  if (Number.isFinite(max) && total > max) return "above";
  if (Number.isFinite(preferredMin) && total < preferredMin) return "valid-below-preferred";
  if (Number.isFinite(preferredMax) && total > preferredMax) return "valid-above-preferred";
  return "in-preferred-zone";
}

function bindVolumeAdjusters(root) {
  root?.querySelectorAll("[data-volume-adjust]").forEach((button) => {
    if (button.dataset.volumeBound === "true") return;
    button.dataset.volumeBound = "true";
    button.addEventListener("click", () => {
      adjustWeeklyVolume(
        root,
        button.dataset.volumeAdjust,
        Number(button.dataset.volumeDelta) || 0
      );
    });
  });
}

async function adjustWeeklyVolume(root, muscle, delta) {
  const program = window.currentWorkoutProgram;
  if (!program || !window.currentWeeklyVolume?.perMuscle?.[muscle] || !delta) return;
  const controls = [...root.querySelectorAll("[data-volume-adjust]")];
  controls.forEach((control) => { control.disabled = true; control.setAttribute("aria-busy", "true"); });
  try {
    const formData = new FormData(form);
    const response = await builderFetch("/api/workout-builder/adjust-volume", {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({
        program,
        muscle,
        delta,
        ...healthScreeningPayload(form),
        age: Number(formData.get("age")),
        goal: formData.get("goal"),
        priority: derivePriorityFromGoal(formData.get("goal")),
        experience: formData.get("experience"),
        trainingStyle: formData.get("trainingStyle"),
        equipment: formData.getAll("equipment"),
        limitations: formData.get("limitations"),
        sessionDuration: Number(formData.get("sessionDuration")),
        language: currentLanguage,
        muscleFocusMode: program.muscleFocusMode,
        selectedMuscles: program.selectedMuscles
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.program) throw new Error(data.error || (isHebrew ? "לא ניתן לעדכן את נפח האימון." : "Could not update training volume."));
    data.program.demonstrationModel = demonstrationModel(program.demonstrationModel);
    if (program.recipientGender) data.program.recipientGender = program.recipientGender;
    window.currentWorkoutProgram = data.program;
    window.currentWeeklyVolume = data.weeklyVolume;
    const url = new URL(window.location.href);
    url.searchParams.set("day", String((Number(data.change?.sessionIndex) || 0) + 1));
    history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
    renderProgram(data.program, data.weeklyVolume, { scrollToTop: false });
    setStatus(data.message || (isHebrew ? "התוכנית עודכנה." : "Program updated."));
    const dayIndex = Number(data.change?.sessionIndex) || 0;
    const exerciseIndex = Number(data.change?.exerciseIndex);
    const changedDay = resultElement.querySelector(`[data-program-day="${dayIndex}"]`);
    const changedCard = Number.isInteger(exerciseIndex)
      ? changedDay?.querySelector(`.exercise-card[data-exercise="${exerciseIndex}"]`)
      : null;
    const target = data.change?.action === "removed-exercise"
      ? changedDay?.querySelector(".workout-day-header")
      : changedCard || changedDay?.querySelector(".workout-day-header");
    if (target) {
      const cue = document.createElement("span");
      cue.className = "volume-change-cue";
      cue.setAttribute("role", "status");
      cue.textContent = data.message || (isHebrew ? "השינוי בוצע כאן" : "Changed here");
      target.classList.add("is-volume-updated");
      (target.querySelector(".exercise-card-body") || target).prepend(cue);
      requestAnimationFrame(() => target.scrollIntoView({ behavior: "smooth", block: "center" }));
      window.setTimeout(() => { cue.remove(); target.classList.remove("is-volume-updated"); }, 5000);
    }
  } catch (error) {
    setStatus(error instanceof Error && error.message ? error.message : (isHebrew ? "לא ניתן לעדכן את נפח האימון." : "Could not update training volume."), true);
  } finally {
    controls.forEach((control) => { control.disabled = false; control.removeAttribute("aria-busy"); });
  }
}

// Shown only when a focus mode is active. Balanced plans render nothing, so
// the existing result layout is untouched for everyone who skipped the step.
// The wording never claims other muscles receive no stimulus.
function renderMuscleFocusSummary(source) {
  const mode = source?.muscleFocusMode;
  if (!mode || mode === "balanced" || !MUSCLE_FOCUS_MODES.includes(mode)) return "";

  const ids = Array.isArray(source.selectedMuscles) ? source.selectedMuscles : [];
  const names = FOCUS_MUSCLES.filter((muscle) => ids.includes(muscle.id)).map(muscleLabel);
  if (!names.length) return "";

  const heading = mode === "prioritize"
    ? (isHebrew ? "עדיפות מיקוד:" : "Focus priority:")
    : (isHebrew ? "תוכנית ממוקדת שרירים:" : "Selected-muscle plan:");

  const note = mode === "prioritize"
    ? (isHebrew
        ? "השרירים האלה קיבלו עדיפות בעת חלוקת התוכנית."
        : "These muscles were prioritized when the plan was allocated.")
    : (isHebrew
        ? "התרגילים מרוכזים סביב השרירים שבחרתם. תרגילים מורכבים עדיין עשויים לאמן שרירים אחרים באופן עקיף."
        : "Exercises are centered on your selected muscles. Compound movements may still train other muscles indirectly.");

  return `
      <div class="muscle-focus-summary" data-focus-mode="${escapeHtml(mode)}">
        <p class="muscle-focus-summary-heading">${escapeHtml(heading)}</p>
        <p class="muscle-focus-summary-muscles">${names.map(escapeHtml).join(" · ")}</p>
        <p class="muscle-focus-summary-note">${escapeHtml(note)}</p>
      </div>`;
}

function renderTrainingEffortGuidance() {
  return `
    <aside class="training-effort-panel" aria-labelledby="trainingEffortTitle">
      <span class="training-effort-mark" aria-hidden="true">RIR</span>
      <div class="training-effort-copy">
        <h3 id="trainingEffortTitle">${escapeHtml(ui.rirGuidanceTitle)}</h3>
        <p>${escapeHtml(ui.rirGuidance)}</p>
      </div>
      <button
        type="button"
        class="rir-help-trigger training-effort-help"
        data-rir-help
        aria-label="${escapeHtml(ui.rirHelpLabel)}"
        aria-expanded="false"
        aria-haspopup="dialog"
      >i</button>
    </aside>
  `;
}

function renderProgram(program, weeklyVolume, { scrollToTop = true } = {}) {
  const sessions = Array.isArray(program.sessions)
    ? program.sessions
    : [];
  const requestedDay = Number(new URLSearchParams(window.location.search).get("day"));
  const initialDayIndex = Number.isInteger(requestedDay) && requestedDay >= 1 && requestedDay <= sessions.length
    ? requestedDay - 1
    : 0;
  let activeDayIndex = initialDayIndex;

  const sessionsHtml = sessions
    .map((session, sessionIndex) => {
      const exercises = Array.isArray(session.exercises)
        ? session.exercises
        : [];
      const isActiveSession = sessionIndex === initialDayIndex;

      const exerciseGroups = new Map();

      exercises.forEach((exercise, exerciseIndex) => {
          const exerciseName = translateWorkoutValue(exercise.name);
          const muscleName = translateWorkoutValue(exercise.muscleGroup || ui.general);
          const imageSource = escapeHtml(resolveExerciseMedia(exercise,
            demonstrationModel(program.demonstrationModel || document.querySelector('#gender')?.value)).url);
          // The old title="" tooltip was hover-only: unreachable by keyboard,
          // by touch, and by screen readers. Replaced by the focusable
          // .rir-help-trigger button and the shared #rirHelpPopover dialog.

          const cardHtml = `
            <article class="exercise-card" data-session="${sessionIndex}" data-exercise="${exerciseIndex}">
              <div class="exercise-card-media">
                <img
                  class="exercise-card-image"
                  ${isActiveSession ? `src="${imageSource}"` : ""}
                  data-src="${imageSource}"
                  data-fallback-src="${escapeHtml(fallbackExerciseImageUrl())}"
                  alt="${escapeHtml(exerciseName)}"
                  loading="${isActiveSession ? "eager" : "lazy"}"
                  decoding="async"
                >
                <span class="exercise-card-number">${exerciseIndex + 1}</span>
                <button
                  type="button"
                  class="reroll-button"
                  title="${isHebrew ? "החלף תרגיל" : "Replace exercise"}"
                  aria-label="${isHebrew ? "החלף תרגיל" : "Replace exercise"}"
                  data-session="${sessionIndex}"
                  data-exercise="${exerciseIndex}"
                >${isHebrew ? "החלפה" : "Replace"}</button>
                <button type="button" class="exercise-demo-button" data-exercise-id="${escapeHtml(exercise.exerciseId || '')}" data-exercise-demo="${escapeHtml(exercise.demoName || exercise.name)}">${isHebrew ? "הדגמה" : "Demo"}</button>
              </div>

              <div class="exercise-card-body">
                <h4 class="exercise-card-name">${escapeHtml(exerciseName)}</h4>

                <div class="exercise-card-badges">
                  <span class="muscle-badge">${escapeHtml(muscleName)}</span>
                  <span class="equipment-badge">${escapeHtml(translateWorkoutValue(exercise.equipment || ui.equipmentFallback))}</span>
                </div>

                <div class="exercise-card-stats">
                  <div class="exercise-stat">
                    <span class="exercise-stat-label">${ui.sets}</span>
                    <span class="exercise-stat-value">${escapeHtml(String(exercise.sets))}</span>
                  </div>
                  <div class="exercise-stat">
                    <span class="exercise-stat-label">${ui.rest}</span>
                    <span class="exercise-stat-value">${escapeHtml(String(exercise.restSeconds))}${isHebrew?' שניות':'s'}</span>
                  </div>
                  <div class="exercise-stat exercise-stat--effort">
                    <span class="exercise-stat-label">
                      ${escapeHtml(ui.effort)}
                      <button
                        type="button"
                        class="rir-help-trigger"
                        data-rir-help
                        aria-label="${escapeHtml(ui.rirHelpLabel)}"
                        aria-expanded="false"
                        aria-haspopup="dialog"
                      >i</button>
                    </span>
                    <span class="exercise-stat-value">${
                      escapeHtml(ui.rirUnit(String(exercise.rir ?? "1–3")))
                    }</span>
                  </div>
                </div>

                ${
                  exercise.notes
                    ? `<p class="exercise-note">${escapeHtml(exercise.notes)}</p>`
                    : ""
                }
              </div>
            </article>
          `;

          const groupKey = muscleName || ui.general;
          if (!exerciseGroups.has(groupKey)) {
            exerciseGroups.set(groupKey, []);
          }
          exerciseGroups.get(groupKey).push(cardHtml);
        });

      const exerciseCards = Array.from(exerciseGroups.entries())
        .map(([muscleName, cards]) => `
          <section class="muscle-exercise-group">
            <div class="muscle-exercise-group-header">
              <span>${escapeHtml(muscleName)}</span>
              <strong>${cards.length} ${!isHebrew && cards.length === 1 ? "exercise" : ui.exercises}</strong>
            </div>
            <div class="muscle-exercise-group-grid">
              ${cards.join("")}
            </div>
          </section>
        `)
        .join("");

      return `
        <section
          class="workout-day workout-day-${(sessionIndex % 4) + 1}"
          data-program-day="${sessionIndex}"
          ${sessionIndex === initialDayIndex ? "" : "hidden"}
        >
          <div class="workout-day-header">
            <div>
              <span class="day-label">
                ${ui.day} ${escapeHtml(String(session.day))}
              </span>

              <h3>
  ${escapeHtml(translateWorkoutValue(session.name))}
</h3>
            </div>

            <span class="exercise-count">
              ${exercises.length} ${!isHebrew && exercises.length === 1 ? "exercise" : ui.exercises}
            </span>
          </div>

          <div class="exercise-cards">
            ${exerciseCards}
          </div>
        </section>
      `;
    })
    .join("");

  const dayNavigation = sessions.map((session, sessionIndex) => {
    const dayNumber = session.day || sessionIndex + 1;
    const sessionName = translateWorkoutValue(session.name);
    return `
      <button class="plan-day-button${sessionIndex === initialDayIndex ? " is-active" : ""}" type="button" data-program-day-target="${sessionIndex}" aria-current="${sessionIndex === initialDayIndex ? "step" : "false"}">
        <span>${ui.day} ${escapeHtml(String(dayNumber))}</span>
        <strong>${escapeHtml(sessionName)}</strong>
      </button>
    `;
  }).join("");

  const dayOptions = sessions.map((session, sessionIndex) => `
    <option value="${sessionIndex}" ${sessionIndex === initialDayIndex ? "selected" : ""}>${ui.day} ${escapeHtml(String(session.day || sessionIndex + 1))} — ${escapeHtml(translateWorkoutValue(session.name))}</option>
  `).join("");

  resultElement.innerHTML = `
    <section class="program-card">
      <header class="program-header">
        <div>
          <!--
            ui.personalizedPlan already contains the brand name in both
            locales ("FuelPhysique Personalized Plan" / "תוכנית אישית של
            FuelPhysique"), so prefixing it printed the brand twice -- the
            uppercase style rendered it as "FUELPHYSIQUE FUELPHYSIQUE
            PERSONALIZED PLAN".
          -->
          <span class="program-eyebrow">
            ${ui.personalizedPlan}
          </span>

          <h2>
  ${escapeHtml(
    translateWorkoutValue(program.programName)
  )}
</h2>

          <!--
            ui.programDescription is already a complete sentence in both
            locales. The trailing literal repeated the end of the English
            sentence ("... available equipment. around your goal, experience
            and available equipment.") and, in Hebrew mode, appended untranslated
            English to a Hebrew paragraph.
          -->
          <p class="program-description">
            ${ui.programDescription}
          </p>
        </div>

<div class="program-actions">
  <button type="button" class="share-program-button" id="share-workout-button">${isHebrew ? "שיתוף" : "Share"}</button>

  <button
    type="button"
    class="save-program-button"
    id="save-workout-button"
  >
    ${isHebrew ? "שמירת תוכנית" : "Save Workout"}
  </button>
</div>
      </header>

      ${renderMuscleFocusSummary(window.currentWorkoutProgram || program)}

      <div class="program-summary">
        <div class="summary-item">
          <span>${ui.frequency}</span>
          <strong>
            ${escapeHtml(String(program.daysPerWeek))} ${ui.daysPerWeek}
          </strong>
        </div>

        <div class="summary-item">
          <span>${ui.duration}</span>
          <strong>
            ${escapeHtml(String(program.durationWeeks))} ${ui.weeks}
          </strong>
        </div>

        <div class="summary-item">
          <span>${ui.goal}</span>
          <strong>
  ${escapeHtml(translateWorkoutValue(program.goal))}
</strong>
        </div>
      </div>

      ${renderTrainingEffortGuidance()}

      <div class="program-experience-grid">
        <aside class="plan-day-rail" aria-label="${isHebrew ? "ימי האימון" : "Workout days"}">
          <div class="plan-day-rail-heading">
            <span>${isHebrew ? "מפת התוכנית" : "PROGRAM MAP"}</span>
            <strong>${sessions.length} ${ui.daysPerWeek}</strong>
          </div>
          <div class="plan-day-buttons">${dayNavigation}</div>
          <label class="plan-day-select-label" for="planDaySelect">${isHebrew ? "בחירת יום" : "Choose a day"}</label>
          <select class="plan-day-select" id="planDaySelect">${dayOptions}</select>
          <details class="plan-volume-disclosure" id="weekly-volume-container">
            <summary aria-controls="weekly-volume-focus-panel"><span>${isHebrew ? "סטים שבועיים" : "Weekly Sets"}</span><span class="weekly-volume-open-hint">${isHebrew ? "לחצו כאן להצגה" : "Tap to view"}</span></summary>
          </details>
        </aside>
        <div class="program-days" aria-live="polite">
          <section class="weekly-volume-focus-panel" id="weekly-volume-focus-panel" hidden aria-live="polite">
            ${renderWeeklyVolumeSummary(weeklyVolume)}
          </section>
          ${sessionsHtml}
        </div>
      </div>
    </section>
  `;

  // Bind the same bounded fallback as replacements without loading hidden days.
  const model = demonstrationModel(program.demonstrationModel || document.querySelector('#gender')?.value);
  resultElement.querySelectorAll(".exercise-card[data-session][data-exercise]").forEach(card => {
    const exercise = sessions[Number(card.dataset.session)]?.exercises?.[Number(card.dataset.exercise)];
    if (exercise) setExerciseMedia(card.querySelector('.exercise-card-image'), exercise, model, undefined, { load: false });
  });

  const activateDay = (dayIndex, { updateUrl = true, focus = false } = {}) => {
    const safeIndex = Math.max(0, Math.min(sessions.length - 1, Number(dayIndex) || 0));
    activeDayIndex = safeIndex;
    if (volumeDisclosure?.open) volumeDisclosure.open = false;
    resultElement.querySelectorAll("[data-program-day]").forEach((day) => {
      day.hidden = Number(day.dataset.programDay) !== safeIndex;
    });
    syncExerciseImageLoading(safeIndex);
    resultElement.querySelectorAll("[data-program-day-target]").forEach((button) => {
      const active = Number(button.dataset.programDayTarget) === safeIndex;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-current", active ? "step" : "false");
    });
    const select = resultElement.querySelector("#planDaySelect");
    if (select) select.value = String(safeIndex);
    if (updateUrl) {
      const url = new URL(window.location.href);
      url.searchParams.set("day", String(safeIndex + 1));
      history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
    if (focus) resultElement.querySelector(`[data-program-day="${safeIndex}"] h3`)?.focus?.({ preventScroll: true });
  };

  const volumeDisclosure = resultElement.querySelector("#weekly-volume-container");
  const volumeFocusPanel = resultElement.querySelector("#weekly-volume-focus-panel");
  const syncVolumeFocusPanel = () => {
    if (!volumeDisclosure || !volumeFocusPanel) return;
    volumeFocusPanel.hidden = !volumeDisclosure.open;
    resultElement.querySelectorAll("[data-program-day]").forEach((day) => {
      day.hidden = volumeDisclosure.open || Number(day.dataset.programDay) !== activeDayIndex;
    });
    volumeFocusPanel.innerHTML = volumeDisclosure.open
      ? renderWeeklyVolumeSummary(window.currentWeeklyVolume)
      : volumeFocusPanel.innerHTML;
    bindVolumeAdjusters(resultElement);
  };
  volumeDisclosure?.addEventListener("toggle", syncVolumeFocusPanel);

  resultElement.querySelectorAll("[data-program-day-target]").forEach((button) => {
    button.addEventListener("click", () => activateDay(button.dataset.programDayTarget));
  });
  resultElement.querySelector("#planDaySelect")?.addEventListener("change", (event) => activateDay(event.currentTarget.value));
  bindVolumeAdjusters(resultElement);

  const saveWorkoutButton = resultElement.querySelector(
    "#save-workout-button"
  );
  setupPlanSharing(resultElement.querySelector("#share-workout-button"), { type: "workout", getPlan: () => window.currentWorkoutProgram });

  saveWorkoutButton?.addEventListener("click", async () => {
    if (!window.currentWorkoutProgram) {
      setStatus(
        isHebrew
          ? "אין תוכנית אימון לשמירה."
          : "There is no workout plan to save.",
        true
      );
      return;
    }

    saveWorkoutButton.disabled = true;
    saveWorkoutButton.textContent = isHebrew ? "שומר..." : "Saving...";

    try {
      await saveWorkoutPlan(window.currentWorkoutProgram);
      trackEvent("plan_saved", { type: "workout" });
      trackEvent("workout_saved", { source: "workout_builder" });

      saveWorkoutButton.textContent = isHebrew
        ? "✓ התוכנית נשמרה"
        : "✓ Workout Saved";
      setStatus(
        isHebrew
          ? "תוכנית האימון נשמרה בהצלחה."
          : "Workout plan saved successfully."
      );
      saveWorkoutButton.dataset.saved = "true";
      const savedPlans = document.createElement("a");
      savedPlans.href = "/my-workout-plans.html";
      savedPlans.textContent = isHebrew ? "לתוכניות שלי" : "View my workouts";
      savedPlans.className = "saved-plans-link";
      saveWorkoutButton.after(savedPlans);
      window.fpV47Success?.(saveWorkoutButton);
    } catch (error) {
      console.error("Could not save workout plan:", error);

      saveWorkoutButton.disabled = false;
      saveWorkoutButton.textContent = isHebrew
        ? "שמירת תוכנית"
        : "Save Workout";
      setStatus(
        isHebrew
          ? "לא ניתן היה לשמור את התוכנית. ודא שאתה מחובר."
          : "Could not save the plan. Make sure you are signed in.",
        true
      );
    }
  });

  resultElement.classList.remove("hidden");

resultElement
  .querySelectorAll(".reroll-button")
  .forEach((rerollButton) => {
    rerollButton.addEventListener("click", async () => {
      const sessionIndex = Number(
        rerollButton.dataset.session
      );

      const exerciseIndex = Number(
        rerollButton.dataset.exercise
      );

const idleLabel = isHebrew ? "החלפה" : "Replace";
rerollButton.classList.add("is-loading");
rerollButton.disabled = true;
rerollButton.setAttribute("aria-busy", "true");
rerollButton.textContent = isHebrew ? "מחליף..." : "Replacing...";

try {
  // Capture current form state so the reroll respects the same
  // equipment/goal/experience constraints the program was generated with.
  const formData = new FormData(form);
  const rerollPayload = {
    ...healthScreeningPayload(form),
    sessionIndex,
    exerciseIndex,
    age: Number(formData.get("age")),
    program: window.currentWorkoutProgram,
    goal: formData.get("goal"),
    priority: derivePriorityFromGoal(formData.get("goal")),
    experience: formData.get("experience"),
    gender: formData.get("gender") || "",
    trainingStyle: formData.get("trainingStyle"),
    equipment: formData.getAll("equipment"),
    limitations: formData.get("limitations"),
    language: currentLanguage
  };

  const response = await builderFetch(
    "/api/workout-builder/reroll-exercise",
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify(rerollPayload)
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.exercise) {
    throw new Error(builderErrorMessage({
      status: response.status,
      data,
      language: currentLanguage,
      fallback: isHebrew
        ? "לא ניתן היה להחליף את התרגיל."
        : "Could not replace this exercise."
    }) || data.error || (
      isHebrew
        ? "לא ניתן היה להחליף את התרגיל."
        : "Could not replace this exercise."
    ));
  }

  if (data.exercise) {
    const previousExercise = window.currentWorkoutProgram.sessions[sessionIndex].exercises[exerciseIndex];
    const previousId = String(previousExercise?.exerciseId || previousExercise?.demoName || previousExercise?.name || "").trim().toLowerCase();
    const nextId = String(data.exercise.exerciseId || data.exercise.demoName || data.exercise.name || "").trim().toLowerCase();
    if (!nextId || previousId === nextId) throw new Error(isHebrew
      ? "לא נמצא תרגיל חלופי שונה. נסו שוב."
      : "No different replacement was found. Please try again.");

    window.currentWorkoutProgram.sessions[sessionIndex].exercises[exerciseIndex] =
  data.exercise;

  const card = resultElement.querySelector(
    `.exercise-card[data-session="${sessionIndex}"][data-exercise="${exerciseIndex}"]`
  );

  if (card) {
    const exerciseName = translateWorkoutValue(data.exercise.name);

    card.querySelector(".exercise-card-name").textContent = exerciseName;

    const image = card.querySelector(".exercise-card-image");
    if (image) {
      setExerciseMedia(image, data.exercise, demonstrationModel(window.currentWorkoutProgram?.demonstrationModel));
      image.alt = exerciseName;
    }

    const demoButton = card.querySelector("[data-exercise-demo]");
    if (demoButton) {
      demoButton.dataset.exerciseId = data.exercise.exerciseId || '';
      demoButton.dataset.exerciseDemo = data.exercise.demoName || data.exercise.name;
    }

    const badges = card.querySelectorAll(".exercise-card-badges span");
    if (badges[0]) {
      badges[0].textContent = translateWorkoutValue(data.exercise.muscleGroup || ui.general);
    }
    if (badges[1]) {
      badges[1].textContent = translateWorkoutValue(data.exercise.equipment || ui.equipmentFallback);
    }

    const stats = card.querySelectorAll(".exercise-stat-value");
    if (stats[0]) stats[0].textContent = String(data.exercise.sets);
    if (stats[1]) stats[1].textContent = `${data.exercise.restSeconds}${isHebrew?' שניות':'s'}`;
    if (stats[2]) stats[2].textContent = ui.rirUnit(String(data.exercise.rir ?? "1–3"));

    let note = card.querySelector(".exercise-note");
    if (data.exercise.notes) {
      if (!note) {
        note = document.createElement("p");
        note.className = "exercise-note";
        card.querySelector(".exercise-card-body").appendChild(note);
      }
      note.textContent = data.exercise.notes;
    } else if (note) {
      note.remove();
    }
  }

  // The reroll changed the program's exercise mix, so the previous Weekly
  // Muscle Volume numbers are now stale — never leave the pre-reroll
  // summary displayed next to a program that no longer matches it.
  window.currentWeeklyVolume = data.weeklyVolume || null;
  const volumeContainer = resultElement.querySelector("#weekly-volume-focus-panel");
  if (volumeContainer) {
    volumeContainer.innerHTML = renderWeeklyVolumeSummary(data.weeklyVolume);
    bindVolumeAdjusters(volumeContainer);
  }
  }

  if (saveWorkoutButton?.dataset.saved === "true") {
    delete saveWorkoutButton.dataset.saved;
    saveWorkoutButton.disabled = false;
    saveWorkoutButton.textContent = isHebrew ? "שמירת עותק מעודכן" : "Save updated copy";
    resultElement.querySelector(".saved-plans-link")?.remove();
  }
  setStatus(isHebrew ? "התרגיל הוחלף." : "Exercise replaced.");
} catch (error) {
  console.error("Could not replace exercise:", error);
  const message = error instanceof Error && error.message
    ? error.message
    : isHebrew ? "לא ניתן היה להחליף את התרגיל." : "Could not replace this exercise.";
  setStatus(message, true);
  const card = rerollButton.closest(".exercise-card");
  const feedback = card?.querySelector(".reroll-feedback") || document.createElement("p");
  feedback.className = "reroll-feedback";
  feedback.setAttribute("role", "alert");
  feedback.textContent = message;
  card?.querySelector(".exercise-card-body")?.prepend(feedback);
  window.setTimeout(() => feedback.remove(), 5000);
} finally {
  rerollButton.classList.remove("is-loading");
  rerollButton.disabled = false;
  rerollButton.removeAttribute("aria-busy");
  rerollButton.textContent = idleLabel;
}
    });
  });
  if (scrollToTop) resultElement.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

// `loading="lazy"` is only a hint: Chromium can still fetch images in
// hidden program days. Keep non-active days genuinely source-less so a
// four-day plan paints and decodes only the day the athlete is viewing.
function syncExerciseImageLoading(activeDayIndex) {
  resultElement.querySelectorAll("[data-program-day]").forEach((day) => {
    const isActiveDay = Number(day.dataset.programDay) === Number(activeDayIndex);
    day.querySelectorAll(".exercise-card-image").forEach((image) => {
      const source = image.dataset.src;
      if (!source) return;
      if (isActiveDay) {
        if (!image.getAttribute("src")) image.src = source;
        image.loading = "eager";
      } else {
        image.removeAttribute("src");
        image.loading = "lazy";
      }
    });
  });
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// --- RIR help dialog ---------------------------------------------------
//
// One shared dialog for every exercise card. The trigger is a real <button>,
// so it is reachable by keyboard and touch -- the previous title="" tooltip
// was hover-only and therefore invisible on mobile and to screen readers.
// Escape closes it, focus returns to the trigger that opened it, and the
// content is in the DOM (not a title attribute) so assistive technology can
// read it.
let rirHelpDialog = null;
let rirHelpLastTrigger = null;

function ensureRirHelpDialog() {
  if (rirHelpDialog) return rirHelpDialog;

  rirHelpDialog = document.createElement("div");
  rirHelpDialog.id = "rirHelpPopover";
  rirHelpDialog.className = "rir-help-popover";
  rirHelpDialog.setAttribute("role", "dialog");
  rirHelpDialog.setAttribute("aria-modal", "false");
  rirHelpDialog.setAttribute("aria-labelledby", "rirHelpPopoverTitle");
  rirHelpDialog.hidden = true;
  rirHelpDialog.innerHTML = `
    <h4 id="rirHelpPopoverTitle" class="rir-help-title">${escapeHtml(ui.rirHelpTitle)}</h4>
    ${ui.rirHelpBody.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}
    <button type="button" class="rir-help-close" data-rir-help-close>${escapeHtml(ui.rirHelpClose)}</button>
  `;
  document.body.appendChild(rirHelpDialog);

  rirHelpDialog.querySelector("[data-rir-help-close]")?.addEventListener("click", () => closeRirHelp());
  return rirHelpDialog;
}

function closeRirHelp({ restoreFocus = true } = {}) {
  if (!rirHelpDialog || rirHelpDialog.hidden) return;
  rirHelpDialog.hidden = true;
  rirHelpLastTrigger?.setAttribute("aria-expanded", "false");
  if (restoreFocus) rirHelpLastTrigger?.focus();
  rirHelpLastTrigger = null;
}

function openRirHelp(trigger) {
  const dialog = ensureRirHelpDialog();
  if (rirHelpLastTrigger === trigger && !dialog.hidden) {
    closeRirHelp();
    return;
  }

  rirHelpLastTrigger?.setAttribute("aria-expanded", "false");
  rirHelpLastTrigger = trigger;
  trigger.setAttribute("aria-expanded", "true");
  trigger.setAttribute("aria-controls", "rirHelpPopover");
  dialog.hidden = false;

  // Anchor under the trigger, then clamp inside the viewport so the panel
  // can never hang off-screen on a narrow phone or in RTL.
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(320, document.documentElement.clientWidth - 24);
  dialog.style.width = `${width}px`;
  const left = Math.min(
    Math.max(12, rect.left + window.scrollX - width / 2 + rect.width / 2),
    document.documentElement.clientWidth - width - 12 + window.scrollX
  );
  dialog.style.top = `${rect.bottom + window.scrollY + 8}px`;
  dialog.style.left = `${left}px`;

  dialog.querySelector("[data-rir-help-close]")?.focus();
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest?.("[data-rir-help]");
  if (trigger) {
    event.preventDefault();
    openRirHelp(trigger);
    return;
  }
  if (rirHelpDialog && !rirHelpDialog.hidden && !event.target.closest?.("#rirHelpPopover")) {
    closeRirHelp({ restoreFocus: false });
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeRirHelp();
});

async function initializeExerciseDemosSafely() {
  try {
    const { setupExerciseDemos } = await import("./exercise-demos.js");
    setupExerciseDemos(document);
  } catch (error) {
    console.warn(
      "Exercise demos are unavailable; the workout builder remains usable.",
      error
    );
  }
}

initializeExerciseDemosSafely();
