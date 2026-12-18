import { localizeGramAmount } from './nutrition-units.mjs';
import './product-feedback.mjs?v=20261106-1';
import { openShoppingList } from "./shopping-list.mjs";
import { auth, db } from "./firebase-config.js";
import { trackEvent, trackPageView, generationFailureCategory } from "./analytics.js";
import { setupPlanSharing } from "./plan-sharing.js?v=20261014-rir-1";
import { addDoc, collection, getDocs, limit, query, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";
import { guardProtectedPage } from "./verification-gate.js";
import { builderErrorMessage } from "./builder-errors.mjs";
import { fetchWithDeadline } from "./request-deadline.mjs";
import { prepareNutritionPlanForSave } from "./nutrition-selection.mjs";
import { mountHealthScreening, healthScreeningPayload } from "./health-screening.mjs";
import { mealPhotoFor } from "./meal-photo.mjs";
import { clearGuestDraft, readGuestDraft, restoreForm, serializeForm, showSignupPrompt } from "./guest-trial.mjs?v=20261020-guest-dashboard-1";
const builderFetch = (url, options) => fetchWithDeadline(url, options, { language: currentLanguage });

const form = document.querySelector("#nutrition-builder-form");
const measuredFormStages = new Set();
function measureFormStage(stage) {
  if (window.fpAnalyticsConsent !== 'granted' || measuredFormStages.has(stage)) return;
  measuredFormStages.add(stage);
  try { trackEvent(stage, { builder: 'nutrition' }); } catch { /* Analytics cannot block the form. */ }
}
form?.addEventListener('change', event => { if (event.isTrusted) measureFormStage('builder_form_started'); });
form?.addEventListener('input', event => { if (event.isTrusted) measureFormStage('builder_form_started'); });
const button = document.querySelector("#generate-button");
button?.addEventListener("click", () => trackEvent("generate_clicked", { builder: "nutrition" }));
const statusElement = document.querySelector("#builder-status");
const resultElement = document.querySelector("#nutrition-result");
const currentLanguage =
  ["en", "he", "es", "fr", "de", "ar", "zh"].includes(localStorage.getItem("ofek-ai-language"))
    ? localStorage.getItem("ofek-ai-language")
    : "en";
let resumedGuestDraft = false;

function resumeGuestNutrition(user) {
  if (!user || new URLSearchParams(location.search).get("resumeGuest") !== "nutrition") return;
  const fields = readGuestDraft("nutrition");
  if (!fields) return;
  if (!restoreForm(form, fields)) return;
  form.dispatchEvent(new Event("nutrition-draft-restored"));
  measuredFormStages.add('builder_form_completed');
  resumedGuestDraft = true;
  const cleanUrl = new URL(location.href);
  cleanUrl.searchParams.delete("resumeGuest");
  history.replaceState(null, "", cleanUrl);
  setTimeout(() => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })), 0);
}

guardProtectedPage({ onAuthenticated: resumeGuestNutrition, onSignedOut: () => {
  document.body.style.visibility = "visible";
  const fields = readGuestDraft("nutrition");
  if (fields && restoreForm(form, fields)) form.dispatchEvent(new Event("nutrition-draft-restored"));
} });
async function authHeaders(contentType = "application/json") {
  const user = auth.currentUser;
  if (!user) throw new Error("Authentication required.");
  return {
    Authorization: `Bearer ${await user.getIdToken()}`,
    "Content-Type": contentType
  };
}
const ageInput = document.querySelector("#age");
const youthConsentField = document.querySelector("#youth-consent-field");
const youthGuardianConsent = document.querySelector("#youthGuardianConsent");

function updateYouthMode() {
  const isYouth = Number(ageInput?.value) >= 15 && Number(ageInput?.value) < 18;
  youthConsentField?.classList.toggle("hidden", !isYouth);
  if (youthGuardianConsent) {
    youthGuardianConsent.required = isYouth;
    if (!isYouth) youthGuardianConsent.checked = false;
  }
}

ageInput?.addEventListener("input", updateYouthMode);
updateYouthMode();

const isHebrew = currentLanguage === "he";
const ui = isHebrew
  ? {
      pageTitle: "בונה תוכניות תזונה",
      pageDescription:
        "בנה תוכנית תזונה אישית לפי המטרה, הנתונים שלך, רמת הפעילות והעדפות האכילה.",

      goal: "מטרה עיקרית",
      age: "גיל",
      gender: "מקדם פיזיולוגי במשוואה",
      height: "גובה בסנטימטרים",
      weight: "משקל בקילוגרמים",
      activity: "רמת פעילות יומית",
      trainingDays: "מספר אימונים בשבוע",
      meals: "מספר ארוחות ביום",
      diet: "העדפה תזונתית",
      prepTime: "זמן הכנה",
      foodStyle: "סגנון אוכל",
      favorites: "מזונות מועדפים",
      avoid: "מזונות להימנע מהם",
      allergies: "אלרגיות או מגבלות תזונתיות",
      notes: "הערות נוספות",

      favoritesPlaceholder:
        "רשום מזונות שאתה אוהב ותרצה לכלול בתפריט.",
      avoidPlaceholder:
        "רשום מזונות שאינך אוהב או שאינך רוצה בתפריט.",
      allergiesPlaceholder:
        "תאר אלרגיות, רגישויות או מגבלות תזונתיות.",
      notesPlaceholder:
        "הוסף העדפות לזמני ארוחות, תקציב, בישול או מידע רלוונטי נוסף.",

      generate: "צור את תוכנית התזונה שלי",
      generating: "יוצר תוכנית...",
      generatingStatus: "יוצר את תוכנית התזונה שלך...",

      calories: "קלוריות",
      protein: "חלבון",
      carbs: "פחמימות",
      fat: "שומן",
      water: "מים",
      meal: "ארוחה",
      foods: "מזונות",
      amount: "כמות",
      print: "הדפס / שמור"
    }
  : {
      pageTitle: "Nutrition Builder",
      pageDescription:
        "Build a personalized nutrition plan based on your goal, body measurements, activity level, food preferences, and dietary limitations.",

      goal: "Primary goal",
      age: "Age",
      gender: "Physiological equation coefficient",
      height: "Height in centimeters",
      weight: "Weight in kilograms",
      activity: "Daily activity level",
      trainingDays: "Training days per week",
      meals: "Meals per day",
      diet: "Dietary preference",
      prepTime: "Preparation time",
      foodStyle: "Food style",
      favorites: "Preferred foods",
      avoid: "Foods to avoid",
      allergies: "Allergies or dietary restrictions",
      notes: "Additional notes",

      favoritesPlaceholder:
        "List foods you enjoy and would like included.",
      avoidPlaceholder:
        "List foods you dislike or do not want included.",
      allergiesPlaceholder:
        "Describe allergies, intolerances, or dietary restrictions.",
      notesPlaceholder:
        "Add meal timing, budget, cooking preferences, or other relevant details.",

      generate: "Generate My Nutrition Plan",
      generating: "Generating...",
      generatingStatus:
        "Generating your nutrition plan...",

      calories: "Calories",
      protein: "Protein",
      carbs: "Carbs",
      fat: "Fat",
      water: "Water",
      meal: "Meal",
      foods: "Foods",
      amount: "Amount",
      print: "Print / Save"
    };
ui.pageTitle = window.FuelSimpleUI?.copy('nutrition') || ui.pageTitle;
ui.generate = window.FuelSimpleUI?.copy('createNutrition') || ui.generate;
        function setText(selector, text) {
  const element = document.querySelector(selector);

  if (element) {
    element.textContent = text;
  }
}

function translateBuilderInterface() {
  document.title = isHebrew
    ? "FuelPhysique בונה תוכניות תזונה"
    : "FuelPhysique Nutrition Builder";

  // The builder uses small, self-contained data attributes for the wizard
  // copy so a newly added preference cannot quietly fall back to English in
  // RTL. Select options continue through translateFormOptions() below.
  if (isHebrew) {
    document.querySelectorAll("[data-en][data-he]").forEach((element) => {
      if (element.tagName !== "OPTION") element.textContent = element.dataset.he;
    });
  }

  setText("h1", ui.pageTitle);
  setText(".builder-description", ui.pageDescription);

  setText('label[for="goal"]', ui.goal);
  setText('label[for="age"]', ui.age);
  setText('label[for="gender"]', ui.gender);
  setText('label[for="height"]', ui.height);
  setText('label[for="weight"]', ui.weight);
  setText('label[for="activityLevel"]', ui.activity);
  setText('label[for="trainingDays"]', ui.trainingDays);
  setText('label[for="mealsPerDay"]', ui.meals);
  setText(
    'label[for="dietaryPreference"]',
    ui.diet
  );
  setText(
    'label[for="favoriteFoods"]',
    ui.favorites
  );
  setText(
    'label[for="foodsToAvoid"]',
    ui.avoid
  );
  setText('label[for="allergies"]', ui.allergies);
  setText(
    'label[for="additionalNotes"]',
    ui.notes
  );

  const favoriteFoodsInput =
    document.querySelector("#favoriteFoods");

  const foodsToAvoidInput =
    document.querySelector("#foodsToAvoid");

  const allergiesInput =
    document.querySelector("#allergies");

  const notesInput =
    document.querySelector("#additionalNotes");

  if (favoriteFoodsInput) {
    favoriteFoodsInput.placeholder =
      ui.favoritesPlaceholder;
  }

  if (foodsToAvoidInput) {
    foodsToAvoidInput.placeholder =
      ui.avoidPlaceholder;
  }

  if (allergiesInput) {
    allergiesInput.placeholder =
      ui.allergiesPlaceholder;
  }

  if (notesInput) {
    notesInput.placeholder =
      ui.notesPlaceholder;
  }

  button.textContent = ui.generate;
}

translateBuilderInterface();
const hebrewOptionLabels = {
  loseFat: "ירידה באחוזי שומן",
  buildMuscle: "בניית שריר",
  maintainWeight: "שמירה על המשקל",
  improvePerformance: "שיפור ביצועים",

  male: "זכר",
  female: "נקבה",

  sedentary: "יושבני",
  lightlyActive: "פעילות קלה",
  moderatelyActive: "פעילות בינונית",
  veryActive: "פעילות גבוהה",
  extremelyActive: "פעילות גבוהה מאוד",

  balanced: "תזונה מאוזנת",
  highProtein: "תזונה עשירה בחלבון",
  vegetarian: "צמחוני",
  vegan: "טבעוני",
  pescatarian: "פסקטריאני",
  lowCarb: "דל פחמימות",
  mediterranean: "תזונה ים־תיכונית",
  zero: "0 דקות",
  five: "עד 5 דקות",
  fifteen: "עד 15 דקות",
  any: "30+ דקות / ללא העדפה",
  mix: "שילוב של הכול",
  ready: "מוכן לאכילה",
  quick: "הרכבה מהירה",
  cook: "מוכנ/ה לבשל"
};

function translateFormOptions() {
  if (!isHebrew) {
    return;
  }

  document.querySelectorAll("select option").forEach((option) => {
    const translation = option.dataset.he || hebrewOptionLabels[option.value];

    if (translation) {
      option.textContent = translation;
    }
  });

  const placeholderTranslations = {
    goal: "בחר מטרה",
    gender: "יש לבחור מקדם פיזיולוגי",
    activityLevel: "בחר רמת פעילות"
  };

  Object.entries(placeholderTranslations).forEach(
    ([selectId, translation]) => {
      const select = document.querySelector(`#${selectId}`);
      const emptyOption = select?.querySelector('option[value=""]');

      if (emptyOption) {
        emptyOption.textContent = translation;
      }
    }
  );
}

translateFormOptions();
trackPageView({ page: "nutrition-builder" });
trackEvent("builder_open", { builder: "nutrition" });

document.documentElement.lang = currentLanguage;
mountHealthScreening(form, currentLanguage);
document.documentElement.dir = ["he", "ar"].includes(currentLanguage) ? "rtl" : "ltr";
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (button.disabled) return;

  const screening = form.querySelector('[name="screeningStatus"]');
  if (screening?.value !== "none") {
    const review = screening?.value === "review";
    setStatus(review
      ? (isHebrew ? "במצב הזה נדרשת התאמה אישית עם איש מקצוע." : "These circumstances require individual professional guidance.")
      : (isHebrew ? "יש לענות על שאלת ההתאמה לפני ההמשך." : "Answer the suitability question before continuing."), true);
    if (screening) {
      screening.setAttribute("aria-describedby", "builder-status " + form.id + "-health-screening-help");
      screening.focus();
    }
    trackEvent("builder_validation_error", {builder:"nutrition"});
    return;
  }
  screening.setAttribute("aria-describedby", form.id + "-health-screening-help");
  measureFormStage('builder_form_completed');

  if (!auth.currentUser) {
    const nextPath = "/nutrition-builder.html?resumeGuest=nutrition";
    try {
      sessionStorage.setItem("fp-guest-trial-v1:nutrition", JSON.stringify({ savedAt: Date.now(), payload: serializeForm(form) }));
    } catch {
      setStatus(isHebrew ? "אי אפשר לשמור את התשובות בדפדפן הזה. כדי להמשיך בלי לאבד אותן, יש לאפשר אחסון בדפדפן." : "Could not save this draft. Enable browser storage to continue without losing your answers.", true);
      statusElement.focus();
      return;
    }
    measureFormStage('builder_auth_required');
    showSignupPrompt(document.querySelector("#builder-status"), "nutrition", nextPath, isHebrew, (method) => trackEvent("signup_handoff", { builder: "nutrition", method }));
    statusElement.focus();
    statusElement.scrollIntoView({block:"center"});
    return;
  }

  setLoading(true);
  setStatus(ui.generatingStatus);
  hideResult();

  const formData = new FormData(form);

  const payload = {
    ...healthScreeningPayload(form),
    goal: formData.get("goal"),
    age: Number(formData.get("age")),
    gender: formData.get("gender"),
    height: Number(formData.get("height")),
    weight: Number(formData.get("weight")),
    activityLevel: formData.get("activityLevel"),
    trainingDays: Number(formData.get("trainingDays")),
    mealsPerDay: Number(formData.get("mealsPerDay")),
    dietaryPreference: formData.get("dietaryPreference"),
    mealFormatPreference: formData.get("mealFormatPreference") || "quick",
    // One preparation answer is enough. Keep the legacy server contract so
    // saved plans/rerolls remain compatible, but derive it from the single
    // visible question rather than presenting duplicate time controls.
    prepTimePreference: ({ ready: "zero", quick: "five", cook: "fifteen", mix: "any" })[formData.get("mealFormatPreference")] || "any",
    // Food style is intentionally not inferred from location/language. The
    // catalog remains broad; favorites and dietary preference are the user's
    // explicit controls over meal selection.
    foodStylePreference: formData.get("mealFormatPreference") === "mix" ? "mix" : "supermarket",
    mealComplexityPreference: formData.get("mealFormatPreference") === "mix" ? "any" : "simple",
    diagnosedConditions: formData.getAll("diagnosedConditions"),
    youthGuardianConsent: formData.get("youthGuardianConsent") === "on",

    favoriteFoods:
      formData.get("favoriteFoods")?.trim() ||
      (isHebrew ? "אין העדפה" : "No preference"),

    foodsToAvoid:
      formData.get("foodsToAvoid")?.trim() ||
      (isHebrew ? "ללא" : "None"),

    allergies:
      formData.get("allergies")?.trim() ||
      (isHebrew ? "ללא" : "None"),

    additionalNotes:
      formData.get("additionalNotes")?.trim() ||
      (isHebrew ? "ללא הערות נוספות" : "No additional notes"),

    language: currentLanguage
  };

  let failureReason = "network_or_timeout";
  try {
    const response = await builderFetch("/api/nutrition-builder", {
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
        fallback: isHebrew ? "לא ניתן היה ליצור את תוכנית התזונה" : "Could not generate the nutrition plan"
      });
      throw new Error(
        mappedMessage || data.error ||
          (isHebrew
            ? "לא ניתן היה ליצור את תוכנית התזונה"
            : "Could not generate the nutrition plan")
      );
    }

setStatus("");

if (data?.plan) {
  failureReason = "display_error";
  window.currentNutritionPlan = data.plan;
  renderNutritionPlan(data.plan);
  trackEvent("nutrition_generated", { builder: "nutrition" });
  window.fpFeedback?.revealResult(resultElement);
  if (resumedGuestDraft) { clearGuestDraft("nutrition"); resumedGuestDraft = false; }
  window.fpV47Success?.(button);
  return;
}
throw new Error(isHebrew ? "לא התקבלה תוכנית. התשובות נשמרו; נסו שוב." : "No plan was returned. Your answers are kept; please retry.");
  } catch (error) {
    trackEvent("generation_failed", { builder: "nutrition", reason: failureReason });
    console.error("Nutrition builder request failed:", failureReason);
    const message = failureReason === "network_or_timeout"
      ? (isHebrew ? "בדקו את החיבור ונסו שוב. התשובות עדיין בטופס." : "Check your connection and try again. Your answers are still here.")
      : failureReason === "display_error" ? (isHebrew ? "לא ניתן להציג את התפריט. נסו שוב." : "Unable to display the menu. Try again.") : error.message;
    setStatus(message, true);
    statusElement.scrollIntoView({block:"center"});
  } finally {
    setLoading(false);
  }
});
form.dataset.generatorReady = "true";
function setLoading(isLoading) {
  button.disabled = isLoading;
  form.setAttribute('aria-busy', String(isLoading));
  button.textContent = isLoading
    ? ui.generating
    : ui.generate;
  window.fpFeedback?.setGenerating({anchor:statusElement,kind:'nutrition',language:currentLanguage,loading:isLoading});
}
function setStatus(message, isError = false) {
  statusElement.classList.remove("guest-signup-prompt");
  statusElement.textContent = message;
  statusElement.classList.toggle("error", isError);
}

async function saveNutritionPlan(plan) {
  const user = auth.currentUser;
  if (!user) throw new Error("USER_NOT_SIGNED_IN");
  const snapshot = prepareNutritionPlanForSave(plan);
  const plansRef = collection(db, "users", user.uid, "nutritionPlans");
  const existingPlans = await getDocs(query(plansRef, limit(5)));
  if (existingPlans.size >= 5) throw new Error("NUTRITION_PLAN_LIMIT_REACHED");
  return addDoc(plansRef, {
    name: snapshot.planName || "Nutrition Plan",
    plan: snapshot,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

function hideResult() {
  resultElement.classList.add("hidden");
  resultElement.innerHTML = "";
}

function mealFormatLabel(format, minutes) {
  const labels = isHebrew
    ? { ready: "מוכן", quick: "מהיר", cook: "בישול" }
    : { ready: "READY", quick: "QUICK", cook: "COOK" };
  const base = labels[format] || labels.cook;
  return Number.isFinite(Number(minutes)) && Number(minutes) > 0
    ? `${base} · ${minutes}${isHebrew ? " דק׳" : " min"}`
    : base;
}
// activeOptions maps mealNumber -> visible option index, so re-rendering
// after a meal swap keeps every carousel where the user left it instead of
// snapping them all back to option 1.
// Sums the option each meal is currently SHOWING. plan.dailyCalories & co.
// are targets derived from the user's profile, not a total of the plan, so
// the header used to disagree with the visible cards (a reported 2350 kcal
// summary over meals that added to 2352, with protein out by 28g). These
// per-option numbers are already integers that equal their own ingredient
// rows, so summing them is exact and always matches what is on screen.
function sumVisibleMealTotals(meals, activeOptions = null) {
  const totals = { calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 };
  for (const meal of meals) {
    const options = Array.isArray(meal.options) ? meal.options : [];
    if (!options.length) continue;
    const requested = activeOptions?.get(meal.mealNumber);
    const index = Number.isInteger(requested) && requested >= 0 && requested < options.length ? requested : 0;
    const option = options[index];
    totals.calories += Number(option.optionCalories) || 0;
    totals.proteinGrams += Number(option.optionProteinGrams) || 0;
    totals.carbsGrams += Number(option.optionCarbsGrams) || 0;
    totals.fatGrams += Number(option.optionFatGrams) || 0;
  }
  return totals;
}

function renderNutritionPlan(plan, activeOptions = null) {
  const meals = Array.isArray(plan.meals)
    ? plan.meals
    : [];

  const visibleTotals = sumVisibleMealTotals(meals, activeOptions);

  const notes = Array.isArray(plan.notes)
    ? plan.notes
    : [];

  const mealsHtml = meals
    .map((meal) => {
      const options = Array.isArray(meal.options) ? meal.options : [];
      if (!options.length) return "";

      const optionsHtml = options
        .map((option, idx) => {
          const foods = Array.isArray(option.foods) ? option.foods : [];
          const mealName = option.mealName || meal.name || "";
          const mealPhoto = mealPhotoFor(option, meal);
          const isInitiallyActive = idx === 0;
          // Native `loading="lazy"` is only a hint: Chromium can still fetch
          // images in the absolutely positioned, inactive carousel slides.
          // Keep those slides genuinely source-less until an athlete opens
          // them, so generating a plan does not decode every alternate meal.
          const imageAttributes = (source) => {
            const safeSource = escapeHtml(source || "/images/food-placeholder.png");
            return `${isInitiallyActive ? `src="${safeSource}"` : ""} data-src="${safeSource}" loading="${isInitiallyActive ? "eager" : "lazy"}" decoding="async"`;
          };

          const foodRows = foods
            .map(
              (food) => `
                <tr>
                  <td class="food-cell">
                    <img class="food-image" ${imageAttributes(food.imageUrl)} alt="" />
                    <span>${escapeHtml(food.name || "")}</span>
                  </td>
                  <td class="food-amount">${escapeHtml(localizeGramAmount(food.amount || "", currentLanguage))}</td>
                </tr>
              `
            )
            .join("");

          return `
            <div class="carousel-option ${idx === 0 ? "active" : ""}" data-option-number="${option.optionNumber}" data-keeps-plan-valid="${option.keepsPlanValid === false ? "false" : "true"}">
              <div class="meal-option-media">
                <div class="meal-photo${mealPhoto ? "" : " no-image"}">
                  ${
                    mealPhoto
                      ? `<img ${imageAttributes(mealPhoto)} alt="${escapeHtml(mealName)}"
                           onerror="this.parentElement.classList.add('no-image');this.remove();" />`
                      : ""
                  }
                  <span class="meal-photo-fallback">🍽️ ${escapeHtml(mealName)}</span>
                </div>

                ${
                  option.preparation
                    ? `<details class="meal-prep">
                         <summary>${isHebrew ? "אופן ההכנה" : "How to prepare"}</summary>
                         <p>${escapeHtml(option.preparation)}</p>
                       </details>`
                    : ""
                }
              </div>

              <div class="meal-option-body">
                <div class="meal-title-row">
                  <h3 class="meal-option-name">${escapeHtml(mealName)}</h3>
                  <button type="button" class="nutrition-reroll-meal-button"
                          title="${isHebrew ? "החלפת הארוחה" : "Replace meal"}"
                          aria-label="${isHebrew ? "החלפת הארוחה" : "Replace meal"}"
                          data-meal-number="${meal.mealNumber}"
                          data-option-number="${option.optionNumber}"><span aria-hidden="true">↻</span><span>${isHebrew ? "החלפה" : "Replace"}</span></button>
                </div>

                <span class="meal-format-badge meal-format-badge--${escapeHtml(option.mealFormat || "cook")}">${escapeHtml(mealFormatLabel(option.mealFormat, option.prepMinutes))}</span>

                <div class="meal-option-macros">
                  <span><strong>${escapeHtml(option.optionCalories ?? "-")}</strong> ${ui.calories}</span>
                  <span><strong>${escapeHtml(option.optionProteinGrams ?? "-")}${isHebrew?" גרם":"g"}</strong> ${ui.protein}</span>
                  <span><strong>${escapeHtml(option.optionCarbsGrams ?? "-")}${isHebrew?" גרם":"g"}</strong> ${ui.carbs}</span>
                  <span><strong>${escapeHtml(option.optionFatGrams ?? "-")}${isHebrew?" גרם":"g"}</strong> ${ui.fat}</span>
                </div>

                <table class="nutrition-food-table">
                  <thead>
                    <tr>
                      <th>${isHebrew ? "מזון" : "Food"}</th>
                      <th>${isHebrew ? "כמות" : "Amount"}</th>
                    </tr>
                  </thead>
                  <tbody>${foodRows}</tbody>
                </table>
              </div>
            </div>
          `;
        })
        .join("");

      return `
        <section class="meal-card">
          <div class="meal-options-carousel" data-meal-number="${meal.mealNumber}" tabindex="0">
            <div class="meal-slot-header">
              <div>
                <span class="meal-slot-name">${escapeHtml(meal.name || `${ui.meal} ${meal.mealNumber || ""}`)}</span>
                <span class="meal-slot-target">${isHebrew ? "יעד" : "Target"} ${escapeHtml(meal.targetCalories ?? "-")} ${ui.calories}</span>
              </div>
              <span class="carousel-counter"><span class="carousel-current">1</span>/<span class="carousel-total">${options.length}</span></span>
            </div>

            <div class="carousel-scroll-hint">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><path d="M12 13v6"/><path d="M15 9.5L12 6.5L9 9.5"/>
              </svg>
              ${isHebrew ? "גלול כדי לשנות" : "Scroll to change"}
            </div>

            <div class="carousel-options-container">${optionsHtml}</div>

            <div class="carousel-nav">
              <button type="button" class="carousel-nav-btn carousel-prev">← ${isHebrew ? "הקודם" : "Prev"}</button>
              <div class="carousel-dots">
                ${options.map((_, idx) => `<div class="carousel-dot ${idx === 0 ? "active" : ""}" data-index="${idx}"></div>`).join("")}
              </div>
              <button type="button" class="carousel-nav-btn carousel-next">→ ${isHebrew ? "הבא" : "Next"}</button>
            </div>
          </div>
        </section>
      `;
    })
    .join("");

  const notesHtml = notes.length
    ? `
      <section class="nutrition-notes">
        <h3>
          ${isHebrew ? "הערות לתוכנית" : "Plan Notes"}
        </h3>

        <ul>
          ${notes
            .map(
              (note) =>
                `<li>${escapeHtml(note)}</li>`
            )
            .join("")}
        </ul>
      </section>
    `
    : "";

  resultElement.innerHTML = `
    <section class="program-card">
      <header class="program-header">
        <div>
          <span class="program-eyebrow">
            ${isHebrew ? "תוכנית תזונה של FuelPhysique" : "FuelPhysique Nutrition Plan"}
          </span>

          <h2>
            ${escapeHtml(
              plan.planName ||
                (isHebrew
                  ? "תוכנית תזונה אישית"
                  : "Personal Nutrition Plan")
            )}
          </h2>

          <p class="program-description">
            ${escapeHtml(
              plan.description ||
                (isHebrew
                  ? "תוכנית תזונה מותאמת אישית."
                  : "A personalized nutrition plan.")
            )}
          </p>
        </div>

        <div class="program-actions">
          <button type="button" class="share-program-button" id="share-nutrition-button">↗ ${isHebrew ? "שיתוף" : "Share"}</button>
          <button type="button" class="shopping-list-button" id="shopping-list-button">
            ${isHebrew ? "רשימת קניות" : "Shopping list"}
          </button>
          <button type="button" class="save-program-button" id="save-nutrition-button">
            💾 ${isHebrew ? "שמירת תפריט" : "Save Nutrition Plan"}
          </button>
        </div>
      </header>

      <section class="nutrition-summary" data-summary="plan-total">
        <div>
          <strong data-total="calories">
            ${escapeHtml(visibleTotals.calories)}
          </strong>
          <span>${ui.calories}</span>
          <small class="nutrition-summary-target">${isHebrew ? "יעד" : "Target"} ${escapeHtml(plan.dailyCalories ?? "-")}</small>
        </div>

        <div>
          <strong data-total="proteinGrams">
            ${escapeHtml(visibleTotals.proteinGrams)}${isHebrew?" גרם":"g"}
          </strong>
          <span>${ui.protein}</span>
          <small class="nutrition-summary-target">${isHebrew ? "יעד" : "Target"} ${escapeHtml(plan.proteinGrams ?? "-")}${isHebrew?" גרם":"g"}</small>
        </div>

        <div>
          <strong data-total="carbsGrams">
            ${escapeHtml(visibleTotals.carbsGrams)}${isHebrew?" גרם":"g"}
          </strong>
          <span>${ui.carbs}</span>
          <small class="nutrition-summary-target">${isHebrew ? "יעד" : "Target"} ${escapeHtml(plan.carbsGrams ?? "-")}${isHebrew?" גרם":"g"}</small>
        </div>

        <div>
          <strong data-total="fatGrams">
            ${escapeHtml(visibleTotals.fatGrams)}${isHebrew?" גרם":"g"}
          </strong>
          <span>${ui.fat}</span>
          <small class="nutrition-summary-target">${isHebrew ? "יעד" : "Target"} ${escapeHtml(plan.fatGrams ?? "-")}${isHebrew?" גרם":"g"}</small>
        </div>

        <div>
          <strong>
            ${escapeHtml(plan.waterLiters ?? "-")}L
          </strong>
          <span>${ui.water}</span>
        </div>
      </section>

      <section class="meals-list">
        ${mealsHtml}
      </section>

      ${notesHtml}
    </section>
  `;

  const saveButton = resultElement.querySelector("#save-nutrition-button");
  const shoppingListButton = resultElement.querySelector("#shopping-list-button");
  setupPlanSharing(resultElement.querySelector("#share-nutrition-button"), { type: "nutrition", getPlan: () => prepareNutritionPlanForSave(window.currentNutritionPlan) });
  shoppingListButton?.addEventListener("click", () => { openShoppingList(window.currentNutritionPlan, isHebrew ? "he" : "en"); trackEvent("nutrition_shopping_list"); });
  saveButton?.addEventListener("click", async () => {
    saveButton.disabled = true;
    saveButton.textContent = isHebrew ? "שומר..." : "Saving...";
    try {
      await saveNutritionPlan(window.currentNutritionPlan);
      trackEvent("plan_saved", { type: "nutrition" });
      saveButton.textContent = isHebrew ? "✓ התפריט נשמר" : "✓ Nutrition Plan Saved";
      setStatus(isHebrew ? "תוכנית התזונה נשמרה בהצלחה." : "Nutrition plan saved successfully.");
      const savedPlans = document.createElement("a");
      savedPlans.href = "/my-nutrition-plans.html";
      savedPlans.textContent = isHebrew ? "לתפריטים שלי" : "View my menus";
      savedPlans.className = "saved-plans-link";
      saveButton.after(savedPlans);
      window.fpV47Success?.(saveButton);
    } catch (error) {
      console.error("Could not save nutrition plan:", error);
      saveButton.disabled = false;
      saveButton.textContent = isHebrew ? "💾 שמירת תפריט" : "💾 Save Nutrition Plan";
      const atLimit = error.message === "NUTRITION_PLAN_LIMIT_REACHED";
      setStatus(atLimit
        ? (isHebrew ? "ניתן לשמור עד 5 תוכניות תזונה. מחק אחת כדי לשמור חדשה." : "You can save up to 5 nutrition plans. Delete one to save a new plan.")
        : (isHebrew ? "לא ניתן היה לשמור את תוכנית התזונה. ודא שאתה מחובר." : "Could not save the nutrition plan. Make sure you are signed in."), true);
    }
  });

  resultElement.classList.remove("hidden");

// Captures which option each carousel is currently showing, so it can be
// restored after the re-render triggered by a meal swap.
function captureActiveOptions() {
  const map = new Map();
  resultElement.querySelectorAll(".meal-options-carousel").forEach((carousel) => {
    const options = [...carousel.querySelectorAll(".carousel-option")];
    const active = options.find(option=>option.classList.contains("active"));
    const number=Number(carousel.dataset.mealNumber);
    const meal=meals.find(m=>Number(m.mealNumber)===number);
    const originalIndex=meal?.options.findIndex(o=>Number(o.optionNumber)===Number(active?.dataset.optionNumber)) ?? 0;
    map.set(number,Math.max(0,originalIndex));
  });
  return map;
}

resultElement.querySelectorAll(".nutrition-reroll-meal-button").forEach((rerollButton) => {
  rerollButton.addEventListener("click", async () => {
    const mealNumber = Number(rerollButton.dataset.mealNumber);
    const optionNumber = Number(rerollButton.dataset.optionNumber);

    const idleMarkup = rerollButton.innerHTML;
    rerollButton.disabled = true;
    rerollButton.classList.add("is-rerolling");
    rerollButton.setAttribute("aria-busy", "true");
    rerollButton.textContent = isHebrew ? "מחליף..." : "Replacing...";

    try {
      const response = await builderFetch("/api/nutrition-builder/reroll-meal", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          mealNumber,
          optionNumber,
          ...healthScreeningPayload(form),
          allergies: form.elements.allergies?.value || "",
          foodsToAvoid: form.elements.foodsToAvoid?.value || "",
          additionalNotes: form.elements.additionalNotes?.value || "",
          language: currentLanguage,
          plan: window.currentNutritionPlan
        })
      });

      const data = await response.json();

      if (!response.ok || (!data.option && !data.plan)) {
        setStatus(
          data.error ||
            (isHebrew ? "לא ניתן היה להחליף את הארוחה." : "Could not replace the meal."),
          true
        );
        return;
      }

      const meal = window.currentNutritionPlan.meals.find(
        (entry) => entry.mealNumber === mealNumber
      );
      const optionIndex = meal?.options.findIndex(
        (option) => option.optionNumber === optionNumber
      );

      if (data.plan) {
        const active = captureActiveOptions();
        window.currentNutritionPlan = data.plan;
        setStatus("");
        renderNutritionPlan(window.currentNutritionPlan, active);
      } else if (meal && optionIndex !== -1) {
        meal.options[optionIndex] = data.option;
        const active = captureActiveOptions();
        setStatus("");
        renderNutritionPlan(window.currentNutritionPlan, active);
      }
      setStatus(isHebrew ? "הארוחה הוחלפה." : "Meal replaced.");
    } catch (error) {
      console.error("Meal reroll failed:", error);
      setStatus(
        isHebrew ? "לא ניתן היה להחליף את הארוחה." : "Could not replace the meal.",
        true
      );
    } finally {
      rerollButton.disabled = false;
      rerollButton.classList.remove("is-rerolling");
      rerollButton.removeAttribute("aria-busy");
      rerollButton.innerHTML = idleMarkup;
    }
  });
});

// Keeps the header in step with the cards: switching a meal option changes
// what is on the plate, so the plan total has to be recomputed from the
// options currently on screen rather than left at its first-render value.
const visibleSelection = new Map();
const refreshVisibleTotals = () => {
  const totals = sumVisibleMealTotals(meals, visibleSelection);
  const summary = resultElement.querySelector('[data-summary="plan-total"]');
  if (!summary) return;
  for (const [key, value] of Object.entries(totals)) {
    const node = summary.querySelector(`[data-total="${key}"]`);
    if (node) node.textContent = key === "calories" ? String(value) : `${value}${isHebrew?" גרם":"g"}`;
  }
};

// Setup carousel navigation
resultElement.querySelectorAll(".meal-options-carousel").forEach((carousel) => {
  const mealNumber = Number(carousel.dataset.mealNumber);
  // The server balances each alternative against the plan's targets and flags
  // any that cannot be made to fit. Those are removed from the carousel so a
  // user cannot switch the plan into a state that no longer meets their
  // targets -- the totals would still add up, but they would be the wrong
  // totals.
  const allOptions = [...carousel.querySelectorAll(".carousel-option")];
  const invalidOptions = allOptions.filter(
    (option) => option.dataset.keepsPlanValid === "false"
  );
  invalidOptions.forEach((option) => option.remove());
  const options = allOptions.filter((option) => !invalidOptions.includes(option));
  const allDots = [...carousel.querySelectorAll(".carousel-dot")];
  // Keep one dot per remaining option.
  allDots.slice(options.length).forEach((dot) => dot.remove());
  const dots = allDots.slice(0, options.length);
  const totalCounter = carousel.querySelector(".carousel-total");
  if (totalCounter) totalCounter.textContent = String(options.length);
  const prevBtn = carousel.querySelector(".carousel-prev");
  const nextBtn = carousel.querySelector(".carousel-next");
  const currentCounter = carousel.querySelector(".carousel-current");

  if (!options.length) return;
  let currentIndex = 0;

  const showOption = (index) => {
    const wrappedIndex = ((index % options.length) + options.length) % options.length;
    options.forEach((option) => option.classList.remove("active"));
    dots.forEach((dot) => dot.classList.remove("active"));
    options[wrappedIndex].classList.add("active");
    syncMealOptionImageLoading(options, options[wrappedIndex]);
    dots[wrappedIndex]?.classList.add("active");
    currentIndex = wrappedIndex;
    if (currentCounter) currentCounter.textContent = wrappedIndex + 1;
    if (prevBtn) prevBtn.disabled = false;
    if (nextBtn) nextBtn.disabled = false;
    const selectedNumber = Number(options[wrappedIndex].dataset.optionNumber);
    const originalIndex = meals.find(m=>Number(m.mealNumber)===mealNumber)?.options.findIndex(o=>Number(o.optionNumber)===selectedNumber) ?? 0;
    visibleSelection.set(mealNumber, originalIndex);
    window.currentNutritionPlan.selectedOptionNumbers ||= {};
    window.currentNutritionPlan.selectedOptionNumbers[mealNumber] = selectedNumber;
    refreshVisibleTotals();
  };

  prevBtn?.addEventListener("click", () => showOption(currentIndex - 1));
  nextBtn?.addEventListener("click", () => showOption(currentIndex + 1));
  dots.forEach((dot, idx) => dot.addEventListener("click", () => showOption(idx)));

  carousel.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") showOption(currentIndex - 1);
    if (event.key === "ArrowRight") showOption(currentIndex + 1);
  });

  const requestedIndex = activeOptions?.get(mealNumber);
  const requestedNumber = meals.find(m=>Number(m.mealNumber)===mealNumber)?.options[requestedIndex]?.optionNumber;
  const restoredIndex = requestedNumber == null ? 0 : options.findIndex(o=>Number(o.dataset.optionNumber)===Number(requestedNumber));
  showOption(Math.max(0,restoredIndex));
});

}

// A carousel option has a full meal photo plus several ingredient thumbnails.
// Releasing `src` for inactive options keeps their decoded image memory and
// paint work out of the result page; files remain in the HTTP cache, so moving
// back to an option is still immediate in normal use.
function syncMealOptionImageLoading(options, activeOption) {
  options.forEach((option) => {
    const isActive = option === activeOption;
    option.querySelectorAll("img[data-src]").forEach((image) => {
      const source = image.dataset.src;
      if (!source) return;
      if (isActive) {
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
