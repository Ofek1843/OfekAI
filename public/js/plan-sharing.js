const SITE_URL = "https://fuelphysique.com";

const COPY = {
  en: {
    workout: "Workout plan", nutrition: "Nutrition plan", session: "Workout", meal: "Meal",
    exercise: "Exercise", food: "Food", sets: "Sets", rest: "Rest",
    seconds: "seconds", calories: "calories", gramsProtein: "g protein",
    title: "Share plan", description: "Send the plan as text or download a file your friend can open.",
    close: "Close", native: "More apps", copy: "Copy plan", download: "Download plan",
    print: "Save as PDF", copied: "Plan copied.", manualCopy: "Select and copy the plan below.",
    failed: "Sharing is unavailable here. You can copy or download the plan.",
    credit: "Created with FuelPhysique"
  },
  he: {
    workout: "תוכנית אימון", nutrition: "תפריט", session: "אימון", meal: "ארוחה",
    exercise: "תרגיל", food: "מזון", sets: "סטים", rest: "מנוחה",
    seconds: "שניות", calories: "קלוריות", gramsProtein: "גרם חלבון",
    title: "שיתוף תוכנית", description: "אפשר לשלוח את התוכנית כהודעה או להוריד קובץ שהחבר יוכל לפתוח.",
    close: "סגירה", native: "אפליקציות נוספות", copy: "העתקת התוכנית", download: "הורדת התוכנית",
    print: "שמירה כ־PDF", copied: "התוכנית הועתקה.", manualCopy: "אפשר לסמן ולהעתיק את התוכנית שלמטה.",
    failed: "השיתוף לא זמין כאן. אפשר להעתיק או להוריד את התוכנית.",
    credit: "נוצר ב־FuelPhysique"
  }
};

const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
})[char]);

function workoutSections(plan, copy) {
  return (plan.sessions || []).map((session, index) => ({
    heading: session.name || session.title || copy.session + " " + (session.day ?? index + 1),
    lines: (session.exercises || []).map((exercise) => {
      const name = exercise.name || exercise.exerciseName || exercise.exercise || copy.exercise;
      const rest = exercise.restSeconds ?? exercise.rest;
      const restText = /^\d+$/.test(String(rest)) ? rest + " " + copy.seconds : rest;
      return [
        name,
        exercise.sets != null && exercise.sets !== "" ? copy.sets + ": " + exercise.sets : "",
        "RIR: " + (exercise.rir ?? "1–3"),
        restText ? copy.rest + ": " + restText : ""
      ].filter(Boolean).join(" · ");
    })
  }));
}

function nutritionSections(plan, copy) {
  return (plan.meals || []).map((meal, index) => ({
    heading: meal.name || meal.meal || copy.meal + " " + (index + 1),
    lines: (meal.items || meal.foods || []).map((item) =>
      typeof item === "string" ? item : item?.name || item?.food || item?.item || copy.food)
  }));
}

function shareContent(plan, type, language) {
  const copy = COPY[language];
  const workout = type === "workout";
  const title = (workout ? plan.programName : plan.planName) || copy[type];
  const sections = workout ? workoutSections(plan, copy) : nutritionSections(plan, copy);
  const summary = workout ? "" : [
    plan.dailyCalories ? plan.dailyCalories + " " + copy.calories : "",
    plan.proteinGrams ? plan.proteinGrams + " " + copy.gramsProtein : ""
  ].filter(Boolean).join(" · ");
  const credit = copy.credit + " · " + SITE_URL;
  const message = [title, summary, ...sections.map(({ heading, lines }) =>
    [heading, ...lines.map((line) => "• " + line)].join("\n")), credit].filter(Boolean).join("\n\n");
  const direction = language === "he" ? "rtl" : "ltr";
  const sectionHtml = sections.map(({ heading, lines }) =>
    "<section><h2>" + escapeHtml(heading) + "</h2><ul>" +
    lines.map((line) => "<li dir=\"auto\">" + escapeHtml(line) + "</li>").join("") +
    "</ul></section>").join("");
  const html = '<!doctype html><html lang="' + language + '" dir="' + direction + '">' +
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>" + escapeHtml(title) + "</title>" +
    "<style>body{font:16px/1.6 system-ui,sans-serif;max-width:52rem;margin:2rem auto;padding:0 1rem;color:#102743}h1,h2{overflow-wrap:anywhere}li{margin-block:.4rem}section{margin-block:1.6rem}</style>" +
    "</head><body><h1>" + escapeHtml(title) + "</h1>" +
    (summary ? "<p>" + escapeHtml(summary) + "</p>" : "") + sectionHtml +
    "<p>" + escapeHtml(credit) + "</p></body></html>";
  return { title, message, html };
}

function downloadPlan(html, type) {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "FuelPhysique-" + type + "-plan.html";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function shareLink(base, params) {
  const url = new URL(base);
  url.search = new URLSearchParams(params).toString();
  return url.href;
}

export function setupPlanSharing(button, { type, getPlan, language, allowPrint = true }) {
  if (!button) return;
  button.setAttribute("aria-haspopup", "dialog");
  button.addEventListener("click", () => {
    const plan = getPlan();
    if (!plan || document.getElementById("planShareDialog")?.open) return;
    const locale = (language ?? document.documentElement.lang) === "he" ? "he" : "en";
    const copy = COPY[locale];
    const { title, message, html } = shareContent(plan, type, locale);
    const dialog = document.createElement("dialog");
    dialog.id = "planShareDialog";
    dialog.className = "plan-share-dialog";
    dialog.lang = locale;
    dialog.dir = locale === "he" ? "rtl" : "ltr";
    dialog.setAttribute("aria-labelledby", "planShareTitle");
    dialog.setAttribute("aria-describedby", "planShareDescription");
    dialog.innerHTML = `<button class="share-close" type="button" aria-label="${copy.close}">×</button>
      <h2 id="planShareTitle">${copy.title}</h2>
      <p id="planShareDescription">${copy.description}</p>
      <div class="share-options">
        <a data-share="whatsapp" target="_blank" rel="noopener noreferrer" autofocus>WhatsApp</a>
        ${typeof navigator.share === "function" ? `<button type="button" data-share="native">${copy.native}</button>` : ""}
        <a data-share="gmail" target="_blank" rel="noopener noreferrer">Gmail</a>
        <button type="button" data-share="copy">${copy.copy}</button>
        <button type="button" data-share="download">${copy.download}</button>
        ${allowPrint ? `<button type="button" data-share="pdf">${copy.print}</button>` : ""}
      </div>
      <p class="share-feedback" role="status"></p>
      <textarea class="share-text" rows="5" readonly hidden aria-label="${copy.copy}"></textarea>`;

    dialog.querySelector('[data-share="whatsapp"]').href = shareLink("https://wa.me/", { text: message });
    dialog.querySelector('[data-share="gmail"]').href = shareLink("https://mail.google.com/mail/", {
      view: "cm", fs: "1", su: title, body: message
    });
    const feedback = dialog.querySelector(".share-feedback");
    dialog.querySelector(".share-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    dialog.querySelector('[data-share="copy"]').addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(message);
        feedback.textContent = copy.copied;
      } catch {
        const text = dialog.querySelector(".share-text");
        text.value = message;
        text.hidden = false;
        text.focus();
        text.select();
        feedback.textContent = copy.manualCopy;
      }
    });
    dialog.querySelector('[data-share="native"]')?.addEventListener("click", async () => {
      try {
        await navigator.share({ title, text: message });
      } catch (error) {
        if (error?.name !== "AbortError") feedback.textContent = copy.failed;
      }
    });
    dialog.querySelector('[data-share="download"]').addEventListener("click", () => downloadPlan(html, type));
    dialog.querySelector('[data-share="pdf"]')?.addEventListener("click", () => window.print());
    document.body.append(dialog);
    dialog.showModal();
  });
}
