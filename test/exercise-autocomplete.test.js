"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const publicRoot = path.join(__dirname, "..", "public");
const read = (...parts) => fs.readFileSync(path.join(publicRoot, ...parts), "utf8");
const asModule = (source) => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const imageModule = asModule(read("js", "exercise-image.js"));
const autocompleteModule = asModule(read("js", "exercise-autocomplete.js").replace(/\.\/exercise-image\.js(?:\?[^"]+)?/, imageModule));

test("the same live matcher finds partial names in both workout forms", async () => {
  const { matchExercises } = await import(autocompleteModule);
  assert.deepEqual(matchExercises("PU").slice(0, 2).map(({ name }) => name), ["Pull-up", "Push-up"]);
  assert.equal(matchExercises("pus")[0].name, "Push-up");
  assert.equal(matchExercises("pushup")[0].name, "Push-up");
  assert.equal(matchExercises("Leg Extensi")[0].name, "Leg Extension");
  assert.equal(matchExercises("lat pul")[0].name, "Lat Pulldown");
  assert.ok(matchExercises("bench").some(({ name }) => name === "Bench Press"));
  assert.deepEqual(matchExercises("custom movement without a match"), []);
  for (const page of ["manual-workout-builder", "my-workout-plans"]) {
    assert.match(read("js", page + ".js"), /import .*setupExerciseAutocomplete.*exercise-autocomplete\.js/);
    assert.match(read(page + ".html"), /href="\/css\/exercise-autocomplete\.css\?v=/);
    assert.doesNotMatch(read(page + ".html"), /<datalist/);
  }
});

test("the suggestions use actual exercise images and show equipment and muscle group", async () => {
  const { matchExercises } = await import(autocompleteModule);
  const { exerciseImageUrl, EXERCISE_FALLBACK_IMAGE_URL } = await import(imageModule);
  for (const item of matchExercises("PU").slice(0, 2)) {
    assert.ok(item.equipment && item.muscleGroup);
    const url = exerciseImageUrl({ name: item.name });
    assert.notEqual(url, EXERCISE_FALLBACK_IMAGE_URL);
    assert.ok(fs.existsSync(path.join(publicRoot, url.split("?")[0])), item.name);
  }
});

test("the shared overlay stays above the mobile form and supports keyboard controls", () => {
  const css = read("css", "exercise-autocomplete.css");
  const js = read("js", "exercise-autocomplete.js");
  assert.match(css, /\.exercise-suggest \{[\s\S]*?position: fixed !important/);
  assert.match(css, /\.exercise-suggest li \{[\s\S]*?min-height: 48px/);
  assert.match(js, /window\.visualViewport/);
  assert.match(js, /event\.key === "ArrowDown"/);
  assert.match(js, /event\.key === "Escape"/);
  assert.match(js, /flipUp/);
  assert.match(js, /setAttribute\("role", "listbox"\)/);
});

test("basic movements, with or without equipment, are searchable and illustrated", async () => {
  const { matchExercises, findExercise } = await import(autocompleteModule);
  const { exerciseImageUrl, EXERCISE_FALLBACK_IMAGE_URL } = await import(imageModule);
  for (const [query, expected] of [
    ["squat", "Bodyweight Squat"],
    ["air squat", "Bodyweight Squat"],
    ["סקוואט רגיל", "Bodyweight Squat"],
    ["jumping j", "Jumping Jacks"],
    ["ג'קסונים", "Jumping Jacks"],
    ["glute bridge", "Bodyweight Glute Bridge"],
    ["dead bug", "Dead Bug"],
    ["side plank", "Side Plank"],
    ["bodyweight calf raise", "Standing Bodyweight Calf Raise"],
    ["assisted pull", "Assisted Pull-up"],
    ["goblet squat", "Goblet Squat"],
    ["floor press", "Dumbbell Floor Press"],
    ["inverted row", "Australian Row"]
  ]) {
    const item = matchExercises(query)[0];
    assert.equal(item.name, expected, query);
    assert.equal(findExercise(expected).name, expected);
    const url = exerciseImageUrl({ name: item.name });
    assert.notEqual(url, EXERCISE_FALLBACK_IMAGE_URL, expected);
    assert.ok(fs.existsSync(path.join(publicRoot, url.split("?")[0])), expected);
  }
  assert.equal(findExercise("Air Squat").equipment, "Bodyweight");
});
