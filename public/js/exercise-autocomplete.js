import { exerciseImageUrl, fallbackExerciseImageUrl } from "./exercise-image.js?v=20261213-basic-exercises-1";

const exercises=[
  ["Back Squat","Barbell","Quads"],["Front Squat","Barbell","Quads"],["Hack Squat","Machine","Quads"],["Smith Machine Squat","Smith Machine","Quads"],["Leg Press","Machine","Quads"],["Leg Extension","Machine","Quads"],["Seated Leg Curl","Machine","Hamstrings"],["Lying Leg Curl","Machine","Hamstrings"],["Romanian Deadlift","Barbell","Hamstrings"],["Conventional Deadlift","Barbell","Back"],["Hip Thrust","Barbell","Glutes"],["Bulgarian Split Squat","Dumbbells","Quads"],["Walking Lunge","Dumbbells","Quads"],["Step-up","Dumbbells","Quads"],["Cable Glute Kickback","Cable","Glutes"],["Hip Abductor Machine","Machine","Hip Abductors"],["Hip Adductor Machine","Machine","Hip Adductors"],["Standing Calf Raise","Machine","Calves"],["Seated Calf Raise","Machine","Calves"],
  ["Bench Press","Barbell","Chest"],["Incline Bench Press","Barbell","Chest"],["Dumbbell Bench Press","Dumbbells","Chest"],["Incline Dumbbell Press","Dumbbells","Chest"],["Chest Press Machine","Machine","Chest"],["Incline Chest Press Machine","Machine","Chest"],["Pec Deck","Machine","Chest"],["Cable Fly","Cable","Chest"],["Push-up","Bodyweight","Chest"],["Dip","Bodyweight","Chest"],
  ["Pull-up","Pull-up Bar","Back"],["Chin-up","Pull-up Bar","Back"],["One-arm Pull-up","Pull-up Bar","Back"],["Assisted One-arm Pull-up","Pull-up Bar","Back"],["Archer Pull-up","Pull-up Bar","Back"],["Lat Pulldown","Cable Machine","Back"],["Neutral-grip Lat Pulldown","Cable Machine","Back"],["Seated Cable Row","Cable Machine","Back"],["Chest-supported Row","Machine","Back"],["T-bar Row","Machine","Back"],["Barbell Row","Barbell","Back"],["One-arm Dumbbell Row","Dumbbell","Back"],["Straight-arm Pulldown","Cable","Back"],["Back Extension","Roman Chair","Lower Back"],
  ["Overhead Press","Barbell","Shoulders"],["Dumbbell Shoulder Press","Dumbbells","Shoulders"],["Machine Shoulder Press","Machine","Shoulders"],["Lateral Raise","Dumbbells","Shoulders"],["Cable Lateral Raise","Cable","Shoulders"],["Rear Delt Fly","Dumbbells","Rear Delts"],["Reverse Pec Deck","Machine","Rear Delts"],["Face Pull","Cable","Rear Delts"],
  ["Barbell Curl","Barbell","Biceps"],["EZ-bar Curl","EZ Bar","Biceps"],["Dumbbell Curl","Dumbbells","Biceps"],["Incline Dumbbell Curl","Dumbbells","Biceps"],["Hammer Curl","Dumbbells","Biceps"],["Preacher Curl","EZ Bar","Biceps"],["Machine Preacher Curl","Machine","Biceps"],["Cable Curl","Cable","Biceps"],
  ["Triceps Pushdown","Cable","Triceps"],["Rope Triceps Pushdown","Cable","Triceps"],["Overhead Triceps Extension","Cable","Triceps"],["Skull Crusher","EZ Bar","Triceps"],["Close-grip Bench Press","Barbell","Triceps"],
  ["Plank","Bodyweight","Core"],["Sit-ups","Bodyweight","Core"],["Hanging Leg Raise","Pull-up Bar","Core"],["Cable Crunch","Cable","Core"],["Ab Wheel Rollout","Ab Wheel","Core"],["Russian Twist","Bodyweight","Core"],["Muscle-up","Pull-up Bar","Full Body"],["Ring Row","Gymnastic Rings","Back"],["Pistol Squat","Bodyweight","Quads"],["Nordic Curl","Bodyweight","Hamstrings"],
  ["Bodyweight Squat", "Bodyweight", "Quads", ["Squat", "Air Squat", "סקוואט", "סקוואט רגיל", "סקוואט במשקל גוף"]],
  ["Jumping Jacks", "Bodyweight", "Cardio", ["Jumping Jack", "Star Jump", "Star Jumps", "ג'אמפינג ג'קס", "ג'אמפינג ג'אקס", "ג'קסונים", "ג'אמפינג ג'קים"]],
  ["Bodyweight Glute Bridge", "Bodyweight", "Glutes", ["Glute Bridge", "גשר ישבן"]],
  ["Dead Bug", "Bodyweight", "Core"],
  ["Side Plank", "Bodyweight", "Core", ["פלאנק צד"]],
  ["Standing Bodyweight Calf Raise", "Bodyweight", "Calves", ["Bodyweight Calf Raise"]],
  ["Assisted Pull-up", "Machine", "Back"],
  ["Goblet Squat", "Dumbbell", "Quads"],
  ["Dumbbell Floor Press", "Dumbbells", "Chest"],
  ["Australian Row", "Bodyweight", "Back", ["Inverted Row"]]
].map(([name, equipment, muscleGroup, aliases = []]) => ({ name, equipment, muscleGroup, aliases }));

function normalizeQuery(value) {
  return String(value).toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function findExercise(name) {
  const q = normalizeQuery(name);
  return exercises.find((exercise) => [exercise.name, ...exercise.aliases].some((term) => normalizeQuery(term) === q));
}

export function matchExercises(query, limit = 8) {
  const q = normalizeQuery(query);
  if (!q) return [];
  return exercises.map((item) => {
    const name = normalizeQuery(item.name);
    if (name === q) return { item, score: 1000 };
    const aliases = item.aliases.map(normalizeQuery);
    if (aliases.includes(q)) return { item, score: 950 };
    if (name.startsWith(q)) return { item, score: 800 - name.length };
    if (name.replaceAll(" ", "") === q) return { item, score: 750 };
    if (aliases.some((alias) => alias.startsWith(q))) return { item, score: 680 - name.length };
    if (name.split(" ").some((word) => word.startsWith(q))) return { item, score: 600 - name.length };
    if (name.includes(q)) return { item, score: 400 - name.length };
    const matchesMeta = [item.muscleGroup, item.equipment].some((value) => normalizeQuery(value).startsWith(q));
    return { item, score: matchesMeta ? 200 - name.length : 0 };
  }).filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, limit).map(({ item }) => item);
}


export function setupExerciseAutocomplete(root, { inputSelector, label }) {
  const list = document.createElement("ul");
  list.id = "exerciseSuggest";
  list.className = "exercise-suggest";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", label);
  list.dir = "ltr";
  list.hidden = true;
  document.body.append(list);

  let input;
  let items = [];
  let activeIndex = -1;

  function close() {
    list.hidden = true;
    list.replaceChildren();
    items = [];
    activeIndex = -1;
    if (input) {
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }
    input = null;
  }

  function position() {
    if (list.hidden) return;
    if (!input?.isConnected) {
      close();
      return;
    }
    const rect = input.getBoundingClientRect();
    const viewport = window.visualViewport;
    const width = viewport?.width || window.innerWidth;
    const height = viewport?.height || window.innerHeight;
    const offsetLeft = viewport?.offsetLeft || 0;
    const offsetTop = viewport?.offsetTop || 0;
    const listWidth = Math.min(Math.max(220, rect.width), width - 16);
    const below = offsetTop + height - rect.bottom;
    const above = rect.top - offsetTop;
    if (Math.max(above, below) < 12 || rect.bottom < offsetTop || rect.top > offsetTop + height) {
      close();
      return;
    }
    const flipUp = below < 200 && above > below;
    list.style.width = listWidth + "px";
    list.style.left = Math.max(offsetLeft + 8, Math.min(rect.left, offsetLeft + width - listWidth - 8)) + "px";
    list.style.maxHeight = Math.min(340, (flipUp ? above : below) - 12) + "px";
    list.style.top = flipUp ? "auto" : rect.bottom + 6 + "px";
    list.style.bottom = flipUp ? window.innerHeight - rect.top + 6 + "px" : "auto";
  }

  function render(target) {
    const matches = matchExercises(target.value);
    if (!matches.length) {
      close();
      return;
    }
    input = target;
    items = matches;
    activeIndex = -1;
    input.removeAttribute("aria-activedescendant");
    list.replaceChildren(...items.map((exercise, index) => {
      const option = document.createElement("li");
      option.id = list.id + "-" + index;
      option.dataset.index = index;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      const image = document.createElement("img");
      image.src = exerciseImageUrl({ name: exercise.name });
      image.alt = "";
      image.addEventListener("error", () => { image.src = fallbackExerciseImageUrl(); }, { once: true });
      const text = document.createElement("span");
      text.className = "exercise-suggest-text";
      const name = document.createElement("strong");
      name.textContent = exercise.name;
      const meta = document.createElement("small");
      meta.textContent = [exercise.muscleGroup, exercise.equipment].join(" · ");
      text.append(name, meta);
      option.append(image, text);
      return option;
    }));
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    position();
  }

  function highlight(index) {
    activeIndex = index;
    for (const [i, option] of Array.from(list.children).entries()) {
      option.classList.toggle("is-active", i === index);
      option.setAttribute("aria-selected", String(i === index));
    }
    const selected = list.children[index];
    input.setAttribute("aria-activedescendant", selected.id);
    selected.scrollIntoView({ block: "nearest" });
  }

  function choose(index) {
    if (!items[index] || !input) return;
    const field = input;
    field.value = items[index].name;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    close();
  }

  root.addEventListener("focusin", (event) => {
    if (event.target.matches(inputSelector)) render(event.target);
  });
  root.addEventListener("input", (event) => {
    if (event.target.matches(inputSelector)) render(event.target);
  });
  root.addEventListener("focusout", (event) => {
    if (event.target === input) close();
  });
  root.addEventListener("keydown", (event) => {
    const field = event.target;
    if (!field.matches(inputSelector) || event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (list.hidden) render(field);
      if (list.hidden) return;
      event.preventDefault();
      const offset = event.key === "ArrowDown" ? 1 : -1;
      const next = activeIndex === -1 && offset === -1 ? items.length - 1 : (activeIndex + offset + items.length) % items.length;
      highlight(next);
    } else if (!list.hidden && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (!list.hidden && event.key === "Enter") {
      event.preventDefault();
      if (activeIndex >= 0) choose(activeIndex);
      else close();
    } else if (!list.hidden && event.key === "Tab" && activeIndex >= 0) {
      choose(activeIndex);
    }
  });
  // Keep focus on the input during a mouse click; touch scrolling remains native.
  list.addEventListener("mousedown", (event) => event.preventDefault());
  list.addEventListener("click", (event) => {
    const option = event.target.closest("[data-index]");
    if (option) choose(Number(option.dataset.index));
  });
  document.addEventListener("pointerdown", (event) => {
    if (event.target !== input && !list.contains(event.target)) close();
  });
  window.addEventListener("scroll", position, true);
  window.addEventListener("resize", position);
  window.visualViewport?.addEventListener("resize", position);
  window.visualViewport?.addEventListener("scroll", position);
  return close;
}
