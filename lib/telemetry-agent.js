"use strict";

const crypto = require("crypto");

const TELEGRAM_API_BASE = "https://api.telegram.org";
const DEFAULT_ALERT_COOLDOWN_MS = 30 * 60 * 1000;
const REGISTRATION_REPORT_INTERVAL_MS = 3 * 60 * 60 * 1000;
const DEFAULT_HEALTH_INTERVAL_MS = 15 * 60 * 1000;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeText(value, limit = 160) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

function shortHash(value) {
  return crypto.createHash("sha256").update(String(value ?? "")).digest("hex").slice(0, 12);
}

function formatIsoDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

function formatClock(date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(date);
}

function createTelemetryAgent({
  brandName = "FuelPhysique",
  getPublicStats,
  logger = console,
  telegramBotToken = process.env.TELEGRAM_BOT_TOKEN || "",
  telegramChatId = process.env.TELEGRAM_CHAT_ID || "",
  enabled = String(process.env.TELEGRAM_MONITOR_ENABLED || "").toLowerCase() !== "false" && Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
  alertCooldownMs = Number(process.env.TELEGRAM_ALERT_COOLDOWN_MS || DEFAULT_ALERT_COOLDOWN_MS),
  healthIntervalMs = Number(process.env.TELEGRAM_HEALTH_INTERVAL_MS || DEFAULT_HEALTH_INTERVAL_MS)
} = {}) {
  const state = {
    startedAt: Date.now(),
    requestCount: 0,
    errorCount: 0,
    apiErrorCount: 0,
    analyticsEvents: new Map(),
    requestPaths: new Map(),
    uniqueVisitorsByDay: new Map(),
    uniqueVisitorsSinceStart: new Set(),
    registrationsByDay: new Map(),
    registrationHashes: new Set(),
    planSavedByDay: new Map(),
    feedbackByDay: new Map(),
    recentErrors: [],
    recentFeedback: [],
    lastStats: null,
    lastStatsAt: 0,
    timers: new Set(),
    alertSentAtByKey: new Map()
  };

  function incrementMap(map, key, amount = 1) {
    const current = Number(map.get(key) || 0);
    map.set(key, current + amount);
  }

  function pushLimited(list, item, limit = 12) {
    list.unshift(item);
    if (list.length > limit) list.length = limit;
  }

  function bumpDailyCounter(map, amount = 1) {
    incrementMap(map, formatIsoDate(), amount);
  }

  function shouldCooldown(key) {
    const now = Date.now();
    const lastSent = state.alertSentAtByKey.get(key) || 0;
    if (now - lastSent < alertCooldownMs) return true;
    state.alertSentAtByKey.set(key, now);
    return false;
  }

  async function sendTelegramMessage(text, { silent = false } = {}) {
    if (!enabled || !telegramBotToken || !telegramChatId) return false;
    const payload = {
      chat_id: telegramChatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      disable_notification: silent
    };
    try {
      const response = await fetch(`${TELEGRAM_API_BASE}/bot${telegramBotToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(`Telegram sendMessage failed: ${response.status} ${body.slice(0, 120)}`);
      }
      logger.log("[telemetry] Telegram message sent successfully.");
      return true;
    } catch (error) {
      logger.error("[telemetry] Telegram send failed:", error.message);
      return false;
    }
  }

  async function refreshPublicStats() {
    if (typeof getPublicStats !== "function") return null;
    try {
      const stats = await getPublicStats();
      state.lastStats = stats;
      state.lastStatsAt = Date.now();
      return stats;
    } catch (error) {
      state.errorCount += 1;
      state.apiErrorCount += 1;
      pushLimited(state.recentErrors, {
        key: "public-stats",
        message: error.message,
        at: new Date().toISOString()
      });
      logger.error("[telemetry] public stats refresh failed:", error.message);
      return null;
    }
  }

  async function sendRegistrationSummary() {
    const stats = await refreshPublicStats();
    const count = stats?.registeredUsers;
    if (stats?.fallback || !Number.isSafeInteger(count) || count < 0) return false;

    return sendTelegramMessage([
      `סה״כ רשומים לאתר: ${count.toLocaleString("he-IL")}`,
      `שעה: ${formatClock().slice(0, 5)}`
    ].join("\n"));
  }

  function recordAnalytics(eventName, context = {}) {
    const event = safeText(eventName, 40);
    if (!event) return;
    incrementMap(state.analyticsEvents, event);

    const date = formatIsoDate();
    const path = safeText(context.path || "", 120);
    // Browser analytics is intentionally unauthenticated and can be replayed.
    // It is useful for funnel analysis, but never authoritative enough to
    // trigger an operator notification or count a verified registration.
    if (event === "plan_saved" && String(context.type || "").toLowerCase() === "workout") incrementMap(state.planSavedByDay, `${date}:workout`);
    if (event === "plan_saved" && String(context.type || "").toLowerCase() === "nutrition") incrementMap(state.planSavedByDay, `${date}:nutrition`);
    if ((event === "page_view" || event === "landing_page_view") && context.visitorToken) {
      // The application does not submit IP address or raw user-agent data to
      // telemetry. An optional opaque, client-generated token is the only
      // supported coarse visitor-deduplication input.
      const dailyFingerprint = shortHash([date, context.visitorToken].join("|"));
      const overallFingerprint = shortHash(context.visitorToken);
      state.uniqueVisitorsByDay.set(date, state.uniqueVisitorsByDay.get(date) || new Set());
      state.uniqueVisitorsByDay.get(date).add(dailyFingerprint);
      state.uniqueVisitorsSinceStart.add(overallFingerprint);
    }
  }

  async function recordNewRegistration({ uid } = {}) {
    const registrationHash = shortHash(safeText(uid, 180));
    if (!uid || state.registrationHashes.has(registrationHash)) return false;
    state.registrationHashes.add(registrationHash);
    // Bound the in-memory replay guard without retaining raw user identifiers.
    if (state.registrationHashes.size > 2_000) {
      state.registrationHashes = new Set([...state.registrationHashes].slice(-1_000));
    }

    const date = formatIsoDate();
    incrementMap(state.registrationsByDay, date);
    const registrationsToday = Number(state.registrationsByDay.get(date) || 0);
    return sendTelegramMessage([
      `🎉 <b>${escapeHtml(brandName)} — משתמש חדש נרשם</b>`,
      `שעה: ${escapeHtml(formatClock())} (שעון ישראל)`,
      `נרשמים חדשים היום: ${registrationsToday.toLocaleString("he-IL")}`,
      "ההתראה אינה כוללת שם, אימייל או מזהה משתמש."
    ].join("\n"));
  }

  async function maybeAlert(key, title, details, { silent = false } = {}) {
    if (!enabled) return false;
    const cooldownKey = safeText(key, 120);
    if (shouldCooldown(cooldownKey)) return false;
    const text = [
      `🚨 <b>${escapeHtml(title)}</b>`,
      escapeHtml(details),
      "",
      "למה זה חשוב: זה עלול לפגוע בהמרה, בשמירת תוכניות או באמון המשתמשים.",
      "פעולה מומלצת: לבדוק את ה-endpoint או את ה-flow שנכשלו, ואז להעלות תיקון."
    ].join("\n");
    return sendTelegramMessage(text, { silent });
  }

  function recordFeedback(entry = {}) {
    const message = safeText(entry.message, 500);
    if (!message) return;
    const date = formatIsoDate();
    incrementMap(state.feedbackByDay, date);
    pushLimited(state.recentFeedback, {
      page: safeText(entry.page || "", 160),
      category: safeText(entry.category || "bug", 40),
      messageHash: shortHash(message),
      at: new Date().toISOString()
    }, 20);
  }

  function recordRequest(entry = {}) {
    state.requestCount += 1;
    const path = safeText(entry.path || "", 120) || "/";
    const method = safeText(entry.method || "GET", 8);
    const status = Number(entry.status || 0);
    const durationMs = Number(entry.durationMs || 0);
    incrementMap(state.requestPaths, `${method} ${path}`);
    if (status >= 400) state.errorCount += 1;
    if (status >= 500) {
      state.apiErrorCount += 1;
      pushLimited(state.recentErrors, {
        key: `${method} ${path} ${status}`,
        message: `${status} response in ${Math.max(0, Math.round(durationMs))}ms`,
        at: new Date().toISOString()
      });
      maybeAlert(
        `${method} ${path} ${status}`,
        `${brandName} — שגיאת שרת`,
        `${method} ${path} החזיר ${status} בתוך ${Math.max(0, Math.round(durationMs))}ms.`
      );
    }
  }

  function getSnapshot() {
    const today = formatIsoDate();
    const uniqueVisitorsToday = state.uniqueVisitorsByDay.get(today)?.size || 0;
    const topRequests = [...state.requestPaths.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));
    return {
      startedAt: state.startedAt,
      uptimeMs: Date.now() - state.startedAt,
      requestCount: state.requestCount,
      errorCount: state.errorCount,
      apiErrorCount: state.apiErrorCount,
      uniqueVisitorsToday,
      registrationsToday: Number(state.registrationsByDay.get(today) || 0),
      workoutPlansSavedToday: Number(state.planSavedByDay.get(`${today}:workout`) || 0),
      nutritionPlansSavedToday: Number(state.planSavedByDay.get(`${today}:nutrition`) || 0),
      feedbackToday: Number(state.feedbackByDay.get(today) || 0),
      topEvents: [...state.analyticsEvents.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
      topRequests,
      recentErrors: state.recentErrors.slice(0, 8),
      recentFeedback: state.recentFeedback.slice(0, 8),
      lastStatsAt: state.lastStatsAt,
      lastStats: state.lastStats
    };
  }

  function start() {
    if (!enabled) {
      logger.log("[telemetry] Telegram monitor disabled or not configured.", {
        hasBotToken: Boolean(telegramBotToken),
        hasChatId: Boolean(telegramChatId),
        envDisabled: String(process.env.TELEGRAM_MONITOR_ENABLED || "").toLowerCase() === "false",
        visibleTelegramEnvKeys: Object.keys(process.env)
          .filter(key => key.startsWith("TELEGRAM_"))
          .sort()
      });
      return;
    }

    if (state.timers.size) return;
    logger.log("[telemetry] Telegram monitor enabled.", {
      healthIntervalMs,
      registrationReportIntervalMs: REGISTRATION_REPORT_INTERVAL_MS
    });

    const healthTimer = setInterval(refreshPublicStats, healthIntervalMs);
    healthTimer.unref?.();
    state.timers.add(healthTimer);

    const reportTimer = setInterval(sendRegistrationSummary, REGISTRATION_REPORT_INTERVAL_MS);
    reportTimer.unref?.();
    state.timers.add(reportTimer);
  }

  function stop() {
    for (const timer of state.timers) clearInterval(timer);
    state.timers.clear();
  }

  return {
    enabled,
    recordAnalytics,
    recordNewRegistration,
    recordFeedback,
    recordRequest,
    getSnapshot,
    sendTelegramMessage,
    sendRegistrationSummary,
    maybeAlert,
    start,
    stop
  };
}

module.exports = {
  createTelemetryAgent
};
