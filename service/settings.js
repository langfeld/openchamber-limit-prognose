// The extension's settings and the values each may take. Shared by the
// service, which keeps them, and the pages, which offer and apply them. The
// text size is no setting: the pages follow OpenChamber's own (`text-scale.js`).

/** Bar heights in px at 100% text size; 4 is the Work Status panel's own meter (`h-1`). */
export const BAR_HEIGHTS = [3, 4, 5, 6, 8];
/** Minutes between readings. Below five the service's cache would answer anyway. */
export const INTERVALS = [5, 10, 15, 30, 60];

export const DEFAULT_SETTINGS = Object.freeze({
  barHeight: 4,
  interval: 10,
  /** Gaps in the bar where each day since the reset ends. */
  dayMarks: true,
  /** Append fresh quota samples to the local history. */
  recordHistory: true,
  /** Provider ids to show; null follows the choice in OpenChamber's Usage section. */
  providers: null,
  /** Names of Claude Agent accounts by folder (`~/.claude`), shown after "Claude". */
  accountNames: Object.freeze({}),
  /** Hidden Claude accounts by the same real folder, independent of the provider choice. */
  hiddenAccounts: Object.freeze([]),
  /** Hidden limits of single models, by `modelKey`. The history keeps them. */
  hiddenModels: Object.freeze([]),
});

const PROVIDER_ID = /^[a-z0-9][a-z0-9.-]{0,63}$/;
const PROVIDERS_MAX = 64;
/** A folder in the home folder (`~/…`) or an absolute path. */
const ACCOUNT_KEY = /^(~\/|\/)[^\0]{0,255}$/;
export const ACCOUNT_NAME_MAX = 40;
const ACCOUNTS_MAX = 16;
/** A provider id and the model's name as the provider reports it, which may hold slashes itself. */
const MODEL_KEY = /^[a-z0-9][a-z0-9.-]{0,63}\/[^\0]{1,128}$/;
const MODELS_MAX = 64;

/** How the settings name a model's limit: `claude/Fable`. */
export const modelKey = (providerId, model) => `${providerId}/${model}`;

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

const uniqueIds = (values, pattern, max) =>
  [...new Set(values.filter((id) => typeof id === 'string' && pattern.test(id)))].slice(0, max);

const normalizeNames = (value) => {
  const names = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return names;
  for (const [key, name] of Object.entries(value)) {
    if (Object.keys(names).length >= ACCOUNTS_MAX) break;
    if (!ACCOUNT_KEY.test(key) || typeof name !== 'string') continue;
    const trimmed = name.trim().slice(0, ACCOUNT_NAME_MAX).trim();
    if (trimmed) names[key] = trimmed;
  }
  return names;
};

/**
 * Settings from untrusted JSON: the known keys with allowed values, defaults
 * for the rest. Keys no longer known, like the text size of version 1.1, drop out.
 */
export const normalizeSettings = (value) => {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    barHeight: pick(source.barHeight, BAR_HEIGHTS, DEFAULT_SETTINGS.barHeight),
    interval: pick(source.interval, INTERVALS, DEFAULT_SETTINGS.interval),
    dayMarks: typeof source.dayMarks === 'boolean' ? source.dayMarks : DEFAULT_SETTINGS.dayMarks,
    recordHistory: typeof source.recordHistory === 'boolean' ? source.recordHistory : DEFAULT_SETTINGS.recordHistory,
    providers: Array.isArray(source.providers) ? uniqueIds(source.providers, PROVIDER_ID, PROVIDERS_MAX) : null,
    accountNames: normalizeNames(source.accountNames),
    hiddenAccounts: Array.isArray(source.hiddenAccounts) ? uniqueIds(source.hiddenAccounts, ACCOUNT_KEY, ACCOUNTS_MAX) : [],
    hiddenModels: Array.isArray(source.hiddenModels) ? uniqueIds(source.hiddenModels, MODEL_KEY, MODELS_MAX) : [],
  };
};
