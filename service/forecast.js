// How far the current pace carries a weekly quota window.
//
// The pace is the average since the window began, nights and breaks included,
// because the weekly limit counts them too. The first day after a reset says
// too little about the week, so it gets no forecast yet.

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
/** Time a weekly window has to run before its pace is projected: its first day. */
export const MIN_ELAPSED_MS = 24 * 60 * 60 * 1000;
/** Projected share from which the limit counts as tight. */
export const TIGHT_PERCENT = 85;
/** Leeway for providers that report a week a few seconds or minutes short. */
const WEEK_TOLERANCE_MS = 60 * 60 * 1000;
const SHORT_TOLERANCE_MS = 10 * 60 * 1000;

const WEEKLY_LABELS = new Set(['7d', 'weekly']);
const SHORT_LABELS = new Set(['5h']);

const finite = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * Length of a weekly quota window in ms, or null for any other window.
 * OpenCode Go reports its weekly window without a duration, so the label
 * decides when the duration is missing.
 */
export const weeklyWindowLength = (label, window) => {
  const seconds = finite(window?.windowSeconds);
  if (seconds !== null && seconds > 0) {
    return Math.abs(seconds * 1000 - WEEK_MS) <= WEEK_TOLERANCE_MS ? seconds * 1000 : null;
  }
  return WEEKLY_LABELS.has(label) ? WEEK_MS : null;
};

/** Length of a five-hour window in ms, or null for any other window; only shown where a reading asks for it. */
export const shortWindowLength = (label, window) => {
  const seconds = finite(window?.windowSeconds);
  if (seconds !== null && seconds > 0) {
    return Math.abs(seconds * 1000 - FIVE_HOURS_MS) <= SHORT_TOLERANCE_MS ? seconds * 1000 : null;
  }
  return SHORT_LABELS.has(label) ? FIVE_HOURS_MS : null;
};

/** The first seventh of a window has no projection yet: a day of a week, 43 minutes of five hours. */
export const minElapsedFor = (windowMs) => Math.min(MIN_ELAPSED_MS, windowMs / 7);

const NO_FORECAST = { elapsedPercent: null, projectedPercent: null, exhaustAt: null, forecastFrom: null };
const elapsedMs = ({ resetAt, windowMs }, at) => Math.max(0, windowMs - (resetAt - at));

/** Advance the mark and its tooltip even on a cached answer. Only a new reading can change the pace. */
export const windowAt = (window, now) => {
  if (window.status === 'idle' || window.usedPercent === null || window.resetAt === null) return window;
  if (window.resetAt <= now) return { ...window, ...NO_FORECAST, status: 'reset' };
  return { ...window, elapsedPercent: (elapsedMs(window, now) / window.windowMs) * 100 };
};

/**
 * Forecast for one window. The clock stands at `now`, but the consumption
 * was measured at `sampledAt`. A failed read is not evidence of a pause.
 *
 * `status` is one of
 * - `ok`, `tight`, `over`: projected to the reset; `over` with the time the limit runs out;
 * - `early`: the window's first seventh, no projection yet;
 * - `exhausted`: used up;
 * - `reset`: the reset lies before `now`, so the reading predates the new window;
 * - `idle`: not running: reset since and not used again, or not begun yet (`window.idle`);
 * - `unknown`: no share, or no reset time to count from.
 *
 * The verdict follows the whole percent the section shows, so a forecast shown
 * as 100% never reads as running out.
 */
export const forecastWindow = (window, now, windowMs = WEEK_MS, sampledAt = now) => {
  const idle = window?.idle === true;
  const used = finite(window?.usedPercent);
  const resetAt = finite(window?.resetAt);
  const result = windowAt({
    status: idle ? 'idle' : 'unknown',
    usedPercent: idle ? 0 : used,
    resetAt,
    /** The window's length, which the day marks divide. */
    windowMs,
    ...NO_FORECAST,
  }, now);
  if (idle || used === null || result.status === 'reset') return result;
  if (used >= 100) return { ...result, status: 'exhausted' };
  if (resetAt === null) return result;

  const elapsed = elapsedMs(result, sampledAt);
  const minElapsed = minElapsedFor(windowMs);
  if (elapsed < minElapsed) {
    return { ...result, status: 'early', forecastFrom: resetAt - windowMs + minElapsed };
  }

  const projected = (used * windowMs) / elapsed;
  const shown = Math.round(projected);
  if (shown > 100) {
    // At `used / elapsed` per millisecond, the rest of the limit lasts this long.
    return { ...result, status: 'over', projectedPercent: projected, exhaustAt: sampledAt + ((100 - used) * elapsed) / used };
  }
  return { ...result, status: shown >= TIGHT_PERCENT ? 'tight' : 'ok', projectedPercent: projected };
};

/**
 * The weekly windows of each provider, in the order of `readings`, with their
 * forecast.
 *
 * A reading is `{ id, name, result, sampledAt, failure }`: OpenChamber's
 * quota result and when it was taken, and `failure` when the latest attempt
 * failed. With a failure, `result` is the last good one, or null when there
 * never was one. Each window is projected as of its own reading.
 *
 * Claude Agent accounts (`claude-agent.js`) add `accountKey` for visibility
 * by real folder, `displayName`, which replaces
 * the provider's own, `short`, which shows their five-hour window too,
 * `active` for the account new chats start on, and `passive` with
 * `restingSince` for values that come from the account's newest reply. A
 * five-hour window without a reset time and with nothing used has not begun
 * and shows as `idle`.
 *
 * Providers without a window to show are left out, also when their latest
 * read failed. A provider with earlier windows keeps them, marked `stale`; one
 * that was never read keeps its `error`, so the section can say so.
 *
 * Model windows follow OpenChamber's own Usage section: when the user picked
 * models for a provider, only those show.
 */
export const buildForecast = ({ readings, selectedModels = {}, now }) => {
  const providers = [];
  for (const reading of readings) {
    const { id, name, displayName, result, sampledAt, failure, short = false } = reading;
    const provider = {
      id,
      accountKey: reading.accountKey,
      name: displayName || result?.providerName || name || id,
      windows: [],
      sampledAt: result ? sampledAt : null,
      stale: null,
      error: null,
      active: typeof reading.active === 'boolean' ? reading.active : null,
      passive: reading.passive === true,
      restingSince: finite(reading.restingSince),
    };
    if (!result) {
      provider.error = failure ?? { code: 'failed', detail: null };
      providers.push(provider);
      continue;
    }

    const add = (key, label, model, window) => {
      const weekly = weeklyWindowLength(label, window);
      const length = weekly ?? (short ? shortWindowLength(label, window) : null);
      if (length === null) return;
      // A five-hour window that has not begun has no reset time yet: free, not unknown.
      const notBegun = weekly === null && finite(window?.resetAt) === null && (finite(window?.usedPercent) ?? 0) === 0;
      provider.windows.push({ key, label, model, ...forecastWindow(notBegun ? { ...window, idle: true } : window, now, length, sampledAt) });
    };
    for (const [label, window] of Object.entries(result.usage?.windows ?? {})) {
      add(`window-${label}`, label, null, window);
    }
    const picked = Array.isArray(selectedModels[id]) ? selectedModels[id] : [];
    for (const [model, usage] of Object.entries(result.usage?.models ?? {})) {
      if (picked.length > 0 && !picked.includes(model)) continue;
      for (const [label, window] of Object.entries(usage?.windows ?? {})) {
        add(`model-${model}-${label}`, label, model, window);
      }
    }
    if (provider.windows.length === 0) continue;
    if (failure) provider.stale = failure;
    providers.push(provider);
  }
  return { fetchedAt: now, providers };
};
