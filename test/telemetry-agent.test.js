"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createTelemetryAgent } = require("../lib/telemetry-agent");

test("a new registration sends one private Telegram alert without exposing account details", async (t) => {
  const originalFetch = global.fetch;
  const sent = [];
  global.fetch = async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return { ok: true, text: async () => "" };
  };
  t.after(() => { global.fetch = originalFetch; });

  const agent = createTelemetryAgent({
    brandName: "FuelPhysique",
    telegramBotToken: "test-token",
    telegramChatId: "12345",
    enabled: true,
    logger: { log() {}, error() {} }
  });

  agent.recordAnalytics("signup_completed");
  assert.equal(agent.getSnapshot().registrationsToday, 0, "public analytics cannot count a verified signup");
  assert.equal(await agent.recordNewRegistration({ uid: "user-123" }), true);
  assert.equal(await agent.recordNewRegistration({ uid: "user-123" }), false, "same user is deduplicated");
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /משתמש חדש נרשם/);
  assert.match(sent[0].text, /נרשמים חדשים היום: 1/);
  assert.doesNotMatch(sent[0].text, /user-123/);
  assert.equal(agent.getSnapshot().registrationsToday, 1);
});

test("signup notification copy does not contain personal data fields", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "lib", "telemetry-agent.js"), "utf8");
  const registrationBlock = source.slice(source.indexOf("async function recordNewRegistration"), source.indexOf("function maybeAlert"));
  assert.doesNotMatch(registrationBlock, /email|displayName|name:/i);
  assert.match(registrationBlock, /אינה כוללת שם, אימייל או מזהה משתמש/);
});

test("a Telegram outage does not throw from the signup notification", async (t) => {
  const originalFetch = global.fetch;
  global.fetch = async () => { throw new Error("temporary network error"); };
  t.after(() => { global.fetch = originalFetch; });
  const agent = createTelemetryAgent({
    telegramBotToken: "test-token",
    telegramChatId: "12345",
    enabled: true,
    logger: { log() {}, error() {} }
  });
  await assert.doesNotReject(agent.recordNewRegistration({ uid: "new-user" }));
  assert.equal(agent.getSnapshot().registrationsToday, 1);
});


test("the Telegram registration summary sends only the count and Israel time every three hours", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: new Date("2026-01-15T07:00:00Z") });
  const sent = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return { ok: true };
  });
  const agent = createTelemetryAgent({
    getPublicStats: async () => ({ registeredUsers: 124, savedWorkoutPlans: 42 }),
    telegramBotToken: "test-token",
    telegramChatId: "12345",
    enabled: true,
    logger: { log() {}, error() {} }
  });
  const hour = 60 * 60 * 1000;
  const settle = () => new Promise(resolve => setImmediate(resolve));
  t.after(() => agent.stop());

  agent.start();
  agent.start();
  t.mock.timers.tick(hour);
  await settle();
  assert.equal(sent.length, 0);

  t.mock.timers.tick(2 * hour);
  await settle();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].text, "סה״כ רשומים לאתר: 124\nשעה: 12:00");
  assert.equal(sent[0].disable_notification, false);

  t.mock.timers.tick(3 * hour);
  await settle();
  assert.equal(sent.length, 2);
  assert.equal(sent[1].text, "סה״כ רשומים לאתר: 124\nשעה: 15:00");
});

test("the registration summary skips unavailable counts and accepts a verified zero", async (t) => {
  const sent = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return { ok: true };
  });
  const stats = [{ registeredUsers: 3, fallback: true }, null, { registeredUsers: 0 }];
  const agent = createTelemetryAgent({
    getPublicStats: async () => stats.shift(),
    telegramBotToken: "test-token",
    telegramChatId: "12345",
    enabled: true,
    logger: { log() {}, error() {} }
  });

  assert.equal(await agent.sendRegistrationSummary(), false);
  assert.equal(await agent.sendRegistrationSummary(), false);
  assert.equal(sent.length, 0);
  assert.equal(await agent.sendRegistrationSummary(), true);
  assert.match(sent[0].text, /^סה״כ רשומים לאתר: 0\nשעה: \d{2}:\d{2}$/);
});
