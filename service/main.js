// Local service of the Limit-Prognose extension. OpenChamber starts it on the
// first request of one of its pages and passes the pages' requests through.
//
// It reads the usage OpenChamber already reports (`/api/quota/:provider` on the
// desktop app's own local server) and answers with the weekly windows and the
// forecast for each. Every quota read reaches the provider's API, so an answer
// is kept for a few minutes and requests that arrive together share one read.
//
// OpenChamber gives a request to this service 20 seconds. A read therefore
// has a budget below that: a provider that does not answer in time is
// reported on its own, with its last good windows when there are any.
//
// When OpenCode runs Claude Agent on several Claude logins, the accounts
// OpenChamber does not read follow its Claude reading, read from OpenCode's own
// database without any token (`claude-agent.js`). So does its own one while it
// is signed out or OpenChamber cannot read it.
//
// With a desktop password OpenChamber asks for a sign-in. On Linux the user can
// give the extension a device key for that; `access.py` keeps it in the keyring
// and reads the usage with it.
//
// It also keeps the extension's settings (`daten/einstellungen.json`), tells
// waiting pages when they change or requests move to another Claude account,
// and optionally appends quota readings and forecasts to the local history
// (`daten/verlauf.jsonl`).

import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { watchFile } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { activeAccount, claudeAgentAccounts, listAccounts, switcherFile } from './claude-agent.js';
import { buildForecast, weeklyWindowLength } from './forecast.js';
import { modelKey, normalizeSettings } from './settings.js';

const port = Number(process.env.OPENCHAMBER_SERVICE_PORT);
const token = process.env.OPENCHAMBER_SERVICE_TOKEN ?? '';
if (!port || !token) {
  console.error('OPENCHAMBER_SERVICE_PORT and OPENCHAMBER_SERVICE_TOKEN are required');
  process.exit(1);
}

// OpenChamber does not pass its data folder to services, so this is the default one.
const OPENCHAMBER_DIR = path.join(os.homedir(), '.config', 'openchamber');
const OPENCHAMBER_SETTINGS_FILE = path.join(OPENCHAMBER_DIR, 'settings.json');
const OPENCHAMBER_PREFERENCES_FILE = path.join(OPENCHAMBER_DIR, 'preferences.json');

const HERE = path.dirname(fileURLToPath(import.meta.url));
// OpenChamber passes no such variables; the tests point them elsewhere and shorten the waits.
const ACCESS = process.env.LIMIT_PROGNOSE_ACCESS || path.join(HERE, 'access.py');
const DATA_DIR = process.env.LIMIT_PROGNOSE_DATA_DIR || path.join(HERE, '..', 'daten');
const SETTINGS_FILE = path.join(DATA_DIR, 'einstellungen.json');
const HISTORY_FILE = path.join(DATA_DIR, 'verlauf.jsonl');
/** A refresh within this time of the last read answers from it, so clicks cannot flood the providers. */
const REFRESH_MIN_MS = Number(process.env.LIMIT_PROGNOSE_REFRESH_MIN_MS) || 30 * 1000;
/** Whole read, below the 20 s OpenChamber waits. */
const READ_BUDGET_MS = Number(process.env.LIMIT_PROGNOSE_READ_BUDGET_MS) || 15_000;
/** How long a page's wait for new settings is held open, below the same 20 s. */
const SETTINGS_WAIT_MS = Number(process.env.LIMIT_PROGNOSE_SETTINGS_WAIT_MS) || 15_000;
const CACHE_MS = 5 * 60 * 1000;
const LIST_TIMEOUT_MS = 5_000;
const HISTORY_EVERY_MS = 60 * 60 * 1000;
/** A reset calculated from seconds remaining may drift between reads. */
const RESET_TOLERANCE_MS = 60 * 1000;

// Order and names of OpenChamber's own Usage section (`QUOTA_PROVIDERS`, 2.6.0).
// Providers a later version adds follow in the order OpenChamber lists them.
const PROVIDER_NAMES = new Map([
  ['claude', 'Claude'], ['cline-pass', 'ClinePass'], ['codex', 'Codex'], ['cursor', 'Cursor'],
  ['github-copilot', 'GitHub Copilot'], ['google', 'Google'], ['antigravity', 'Antigravity'],
  ['kimi-for-coding', 'Kimi for Coding'], ['nano-gpt', 'NanoGPT'], ['openrouter', 'OpenRouter'],
  ['zai-coding-plan', 'z.ai'], ['zhipuai-coding-plan', 'Zhipu AI Coding Plan'],
  ['minimax-cn-coding-plan', 'MiniMax Coding Plan (minimaxi.com)'], ['minimax-coding-plan', 'MiniMax Coding Plan (minimax.io)'],
  ['ollama-cloud', 'Ollama Cloud'], ['wafer', 'Wafer.ai'], ['opencode-go', 'OpenCode Go'], ['opencode', 'OpenCode Zen'],
  ['deepinfra', 'DeepInfra'], ['deepseek', 'DeepSeek'], ['exe-dev', 'exe.dev'], ['hyper', 'Charm Hyper'],
  ['neuralwatt', 'NeuralWatt'], ['kilo', 'Kilo Code'], ['zenmux', 'ZenMux'], ['xai', 'xAI'],
]);
const PROVIDER_ORDER = [...PROVIDER_NAMES.keys()];

/** A read that failed; `code` names the cause for the page. */
class Failure extends Error {
  constructor(code, detail = null) {
    super(detail ?? code);
    this.code = code;
    this.detail = detail;
  }
}

const readJson = async (file) => JSON.parse(await fs.readFile(file, 'utf8'));

// ----- OpenChamber -----

/**
 * The port from `settings.json`, which the desktop app rewrites on every start,
 * and the Usage section's choices from `preferences.json`, where 2.6.0 keeps
 * them; `settings.json` still holds an older copy, used when they are missing.
 */
const readOpenChamber = async () => {
  let settings;
  try {
    settings = await readJson(OPENCHAMBER_SETTINGS_FILE);
  } catch {
    throw new Failure('settings');
  }
  let fields = {};
  try {
    fields = (await readJson(OPENCHAMBER_PREFERENCES_FILE))?.fields ?? {};
  } catch {
    // Older data folders have no preferences file.
  }
  const preference = (key) => (fields[key] && 'value' in fields[key] ? fields[key].value : settings[key]);
  const localPort = settings.desktopLocalPort;
  if (!Number.isInteger(localPort) || localPort <= 0 || localPort > 65535) throw new Failure('port');
  const shownProviders = preference('usageDropdownProviders');
  const selectedModels = preference('usageSelectedModels');
  return {
    client: { origin: `http://127.0.0.1:${localPort}`, connected: false },
    shownProviders: Array.isArray(shownProviders) ? shownProviders : null,
    selectedModels: selectedModels && typeof selectedModels === 'object' ? selectedModels : {},
  };
};

// The helper owns the device key. Only a deliberate sign-in supplies a
// password, on stdin, never in the command line or settings.
const access = (args, timeoutMs, password = '') => new Promise((resolve, reject) => {
  if (process.platform !== 'linux') return reject(new Failure('unsupported'));
  if (timeoutMs <= 0) return reject(new Failure('timeout'));
  const child = execFile('python3', ['-I', '-B', ACCESS, ...args], {
    timeout: timeoutMs, maxBuffer: 2_000_000,
    env: { HOME: os.homedir(), PATH: process.env.PATH, XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR },
  }, (error, stdout) => {
    if (error) return reject(new Failure(error.killed ? 'timeout' : 'helper'));
    try {
      const { data, error: code } = JSON.parse(stdout);
      if (code || !data || typeof data !== 'object') return reject(new Failure(code ?? 'failed'));
      resolve(data);
    } catch {
      reject(new Failure('helper'));
    }
  });
  // A helper that needs no input can be done before this gets there. Its answer counts.
  child.stdin.on('error', () => {});
  child.stdin.end(password);
});

const getJson = async (client, id, timeoutMs) => {
  if (client.connected) return access(['read', id], timeoutMs);
  const deadline = Date.now() + timeoutMs;
  let response;
  try {
    response = await fetch(`${client.origin}/api/quota/${encodeURIComponent(id)}`, {
      headers: { accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
    });
  } catch (error) {
    throw new Failure(error?.name === 'TimeoutError' ? 'timeout' : 'unreachable');
  }
  if (response.status === 401 || response.status === 403) {
    await response.body?.cancel();
    const data = await access(['read', id], deadline - Date.now());
    client.connected = true;
    return data;
  }
  let body = null;
  try {
    body = await response.json();
  } catch (error) {
    // The budget can also run out while the body arrives.
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new Failure('timeout');
  }
  if (!response.ok || body === null || typeof body !== 'object') {
    throw new Failure('failed', typeof body?.error === 'string' ? body.error : `HTTP ${response.status}`);
  }
  return body;
};

/** Configured providers in the Usage section's order. */
const configuredProviders = async (client, timeoutMs) => {
  const listed = await getJson(client, 'providers', timeoutMs);
  const configured = Array.isArray(listed.providers) ? listed.providers.filter((id) => typeof id === 'string') : [];
  return [
    ...PROVIDER_ORDER.filter((id) => configured.includes(id)),
    ...configured.filter((id) => !PROVIDER_ORDER.includes(id)),
  ];
};

// ----- Settings -----

let settings = normalizeSettings(null);
// Counted from the clock, so a restarted service is ahead of every page that
// knew the last one, and no page misses a change for an older number.
let settingsVersion = Date.now();
let saving = Promise.resolve();
const settingsWaiters = new Set();

const settingsLoaded = (async () => {
  try {
    settings = normalizeSettings(await readJson(SETTINGS_FILE));
  } catch {
    // No file yet: the defaults.
  }
})();

const saveSettings = async (next) => {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const temporary = `${SETTINGS_FILE}.${process.pid}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`);
  await fs.rename(temporary, SETTINGS_FILE);
};

let accessVersion = 0;
/** The Claude account new requests run on, by its key; null with fewer than two. */
let activeKey = activeAccount({ home: os.homedir() });
const settingsAnswer = () => ({ version: settingsVersion, accessVersion, activeAccount: activeKey, settings });

const notifyPages = () => {
  settingsVersion = Math.max(settingsVersion + 1, Date.now());
  for (const waiter of [...settingsWaiters]) waiter();
};

/** Holds a page's request until the settings change or the wait runs out. */
const waitForSettings = (since) => new Promise((resolve) => {
  if (settingsVersion > since) {
    resolve();
    return;
  }
  const waiter = () => {
    clearTimeout(timer);
    settingsWaiters.delete(waiter);
    resolve();
  };
  const timer = setTimeout(waiter, SETTINGS_WAIT_MS);
  settingsWaiters.add(waiter);
});

// ----- Forecast -----

/** Last good quota result per provider, for a read that fails later. */
const lastGood = new Map();

/** The windows of a quota result with their labels, those of single models too. */
const windowsIn = (result) => [
  ...Object.entries(result.usage?.windows ?? {}),
  ...Object.values(result.usage?.models ?? {}).flatMap((usage) => Object.entries(usage?.windows ?? {})),
];
const hasWeeklyWindow = (result) => windowsIn(result).some(([label, window]) => weeklyWindowLength(label, window) !== null);

const read = async () => {
  const lastRecorded = await lastRecordedLoaded;
  const recording = settings.recordHistory;
  const deadline = Date.now() + READ_BUDGET_MS;
  const { client, shownProviders, selectedModels } = await readOpenChamber();
  const configured = await configuredProviders(client, Math.min(LIST_TIMEOUT_MS, deadline - Date.now()));
  // The extension's own choice, else the Usage section's, else every provider it knows.
  const chosen = settings.providers ?? shownProviders;
  const ids = configured.filter((id) => (chosen ? chosen.includes(id) : PROVIDER_NAMES.has(id)));

  // One provider that cannot be read must not hide the others.
  const readings = await Promise.all(ids.map(async (id) => {
    const name = PROVIDER_NAMES.get(id) ?? id;
    let failure;
    try {
      const result = await getJson(client, id, deadline - Date.now());
      if (result.configured === false) {
        lastGood.delete(id);
        return null;
      }
      if (result.ok === true) {
        const sampledAt = Date.now();
        lastGood.set(id, { result, sampledAt });
        return { id, name, result, sampledAt, failure: null };
      }
      failure = { code: 'provider', detail: typeof result.error === 'string' ? result.error : null };
    } catch (error) {
      const known = error instanceof Failure ? error : new Failure('failed');
      failure = { code: known.code, detail: known.detail };
    }
    const good = lastGood.get(id);
    return { id, name, result: good?.result ?? null, sampledAt: good?.sampledAt ?? null, failure };
  }));

  announceLimits(selectedModels);
  let shown = readings.filter(Boolean);
  // Signed out, Claude is no longer among the configured providers. Its accounts are still OpenCode's.
  if (!chosen || chosen.includes('claude')) {
    const own = shown.find((reading) => reading.id === 'claude');
    shown = withClaudeAccounts(shown, claudeAccounts({ ownToo: !own || outdated(own), signedOut: !own }));
  }
  updateActive();
  const forecast = buildForecast({ readings: shown, selectedModels, now: Date.now() });
  if (recording && settings.recordHistory) await recordHistory(forecast, lastRecorded);
  return forecast;
};

// ----- Claude Agent accounts -----

/** Whether a provider could not be read and nothing it last told still holds, for one of its limits has reset since. */
const outdated = ({ result, failure }) => failure !== null
  && (!result || windowsIn(result).some(([, { resetAt }]) => typeof resetAt === 'number' && resetAt <= Date.now()));

const lastReplies = new Map();
/** OpenCode's Claude Agent accounts, or null with fewer than two; their trouble must not hide the other providers. */
const claudeAccounts = (ownAccount) => {
  try {
    return claudeAgentAccounts({ home: os.homedir(), now: Date.now(), names: settings.accountNames, known: lastReplies, ...ownAccount });
  } catch {
    return null;
  }
};

/** Not part of a reading: a click changes the account at any time, and the pages follow at once. */
const updateActive = () => {
  const next = activeAccount({ home: os.homedir() });
  if (next === activeKey) return;
  activeKey = next;
  notifyPages();
};
watchFile(switcherFile(os.homedir()), { interval: 1000 }, updateActive);

/**
 * OpenChamber's Claude reading with the account's name, the other accounts
 * right after it. Every Claude account follows one rule, whichever way it is
 * read: the windows its plan reports, the five-hour one included, so an account
 * whose plan has none shows its week only.
 */
const withClaudeAccounts = (readings, accounts) => {
  if (!accounts) return readings;
  const { own, readings: others } = accounts;
  const read = readings.find((reading) => reading.id === 'claude');
  let first = read && { ...read, short: true, ...(own ? { accountKey: own.key, displayName: own.name } : {}) };
  // Its last reply in OpenCode, unless there is none and OpenChamber says more.
  if (own?.reading && (!read || own.reading.result)) first = own.reading;
  // Claude is the first of the providers.
  return [...(first ? [first] : []), ...others, ...readings.filter((reading) => reading !== read)];
};

const rounded = (value) => (value === null ? null : Math.round(value * 10) / 10);
/** The end of the record is enough to know when each window was last noted. */
const HISTORY_TAIL_BYTES = 64 * 1024;

/**
 * Reloading the extension loses the in-memory reading, even during a provider
 * outage. Recover only still-running windows from one recorded sample. The
 * history keys preserve the standard labels, but not custom window lengths.
 */
const readingFromHistory = (rows, now) => {
  const sampledAt = rows[0].t;
  const usage = { windows: {}, models: Object.create(null) };
  let found = false;
  for (const row of rows) {
    if (!Number.isFinite(row.used) || !Number.isFinite(row.resetAt) || row.resetAt <= now) continue;
    const match = /^(?:window|model-(.+))-(7d|weekly|5h)$/.exec(row.window);
    if (!match) continue;
    const [, model, label] = match;
    const target = model ? (usage.models[model] ??= { windows: {} }) : usage;
    target.windows[label] = { usedPercent: row.used, resetAt: row.resetAt };
    found = true;
  }
  return found ? { result: { usage }, sampledAt } : null;
};

/** Restore the latest sample per provider without loading or trimming the whole archive. */
const lastRecordedLoaded = (async () => {
  const last = new Map();
  const rows = [];
  const now = Date.now();
  let file;
  try {
    file = await fs.open(HISTORY_FILE, 'r');
    const { size } = await file.stat();
    const length = Math.min(size, HISTORY_TAIL_BYTES);
    const { buffer } = await file.read(Buffer.alloc(length), 0, length, size - length);
    // The first line of a cut tail may be partial; it simply does not parse.
    for (const line of buffer.toString('utf8').split('\n')) {
      try {
        const entry = JSON.parse(line);
        if (!Number.isFinite(entry.t) || entry.t > now) continue;
        rows.push(entry);
      } catch {
        // Not a whole line.
      }
    }
    for (const [id, entries] of Map.groupBy(rows, (row) => row.provider)) {
      const sampledAt = Math.max(...entries.map((row) => row.t));
      const sample = entries.filter((row) => row.t === sampledAt);
      last.set(id, new Map(sample.map((row) => [row.window, row])));
      const good = readingFromHistory(sample, now);
      if (good) lastGood.set(id, good);
    }
  } catch {
    // No record yet.
  } finally {
    await file?.close();
  }
  return last;
})();

/** Keep all windows of a sample together so a restart can recover the complete reading. */
const recordHistory = async (forecast, lastRecorded) => {
  const lines = [];
  const samples = new Map();
  for (const provider of forecast.providers) {
    if (provider.stale || provider.error) continue;
    const previous = lastRecorded.get(provider.id);
    if (previous?.size === provider.windows.length && provider.windows.every((window) => {
      const last = previous.get(window.key);
      return last && provider.sampledAt - last.t < HISTORY_EVERY_MS
        && last.used === window.usedPercent
        && Math.abs((last.resetAt ?? 0) - (window.resetAt ?? 0)) <= RESET_TOLERANCE_MS;
    })) continue;
    const sample = new Map();
    for (const window of provider.windows) {
      const row = {
        t: provider.sampledAt,
        provider: provider.id,
        window: window.key,
        status: window.status,
        used: window.usedPercent,
        elapsed: rounded(window.elapsedPercent),
        projected: rounded(window.projectedPercent),
        resetAt: window.resetAt,
      };
      sample.set(window.key, row);
      lines.push(JSON.stringify(row));
    }
    samples.set(provider.id, sample);
  }
  if (lines.length === 0) return;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    if (!settings.recordHistory) return;
    await fs.appendFile(HISTORY_FILE, `${lines.join('\n')}\n`);
    for (const [id, sample] of samples) lastRecorded.set(id, sample);
  } catch {
    // The forecast itself does not depend on the record.
  }
};

let cached = null;
let pending = null;

const answer = (refresh) => {
  const age = cached ? Date.now() - cached.at : Infinity;
  if (age < (refresh ? REFRESH_MIN_MS : CACHE_MS)) return Promise.resolve(cached.body);
  // A read already under way is as fresh as a new one would be.
  if (!pending) {
    const startedWith = accessVersion;
    pending = read()
      .then((body) => {
        if (startedWith !== accessVersion) throw new Failure('denied');
        cached = { at: Date.now(), body };
        return body;
      })
      .finally(() => {
        if (startedWith === accessVersion) pending = null;
      });
  }
  return pending;
};

/** Filter after the cache: what is hidden can come back with its last reading, even an error. */
const visibleForecast = (forecast) => {
  const { hiddenAccounts, hiddenModels } = settings;
  if (!hiddenAccounts.length && !hiddenModels.length) return forecast;
  const providers = forecast.providers
    .filter(({ accountKey }) => !hiddenAccounts.includes(accountKey))
    .map((provider) => ({
      ...provider,
      windows: provider.windows.filter(({ model }) => model === null || !hiddenModels.includes(modelKey(provider.id, model))),
    }))
    .filter((provider) => provider.windows.length > 0 || provider.error);
  return { ...forecast, providers, allHidden: providers.length === 0 && forecast.providers.length > 0 };
};

/** Limits of single models in the last readings, and hidden ones they no longer report, so those can be shown again. */
const modelLimits = (selectedModels) => {
  const readings = [...lastGood].map(([id, { result, sampledAt }]) => ({ id, name: PROVIDER_NAMES.get(id), result, sampledAt }));
  const keys = new Set(settings.hiddenModels);
  for (const { id, windows } of buildForecast({ readings, selectedModels, now: Date.now() }).providers) {
    for (const { model } of windows) if (model !== null) keys.add(modelKey(id, model));
  }
  return [...keys].sort().map((key) => {
    const [id] = key.split('/', 1);
    return { key, provider: PROVIDER_NAMES.get(id) ?? id, model: key.slice(id.length + 1) };
  });
};

let announced = null;
/** The settings page lists limits it knows from readings only; it asks again when they change. */
const announceLimits = (selectedModels) => {
  const weekly = [...lastGood].map(([id, { result }]) => [id, hasWeeklyWindow(result)]);
  const next = JSON.stringify([weekly, modelLimits(selectedModels)]);
  if (next === announced) return;
  announced = next;
  notifyPages();
};

/**
 * Providers for the settings page: configured ones the Usage section knows,
 * which are shown, which report a weekly window; the limits of single models;
 * and OpenCode's Claude Agent accounts with their names, when there are several.
 */
const providerChoices = async () => {
  await lastRecordedLoaded;
  const { client, shownProviders, selectedModels } = await readOpenChamber();
  const configured = await configuredProviders(client, LIST_TIMEOUT_MS);
  const chosen = settings.providers ?? shownProviders;
  const accounts = listAccounts(os.homedir(), settings.accountNames);
  // Also while signed out: the accounts still show, and a saved choice must not lose them.
  const offered = accounts.length > 0 && !configured.includes('claude') ? ['claude', ...configured] : configured;
  return {
    connected: client.connected,
    claudeAccounts: accounts,
    modelLimits: modelLimits(selectedModels),
    following: settings.providers === null,
    providers: offered
      .filter((id) => PROVIDER_NAMES.has(id) || chosen?.includes(id))
      .map((id) => {
        const good = lastGood.get(id);
        return {
          id,
          name: good?.result?.providerName || PROVIDER_NAMES.get(id) || id,
          selected: chosen ? chosen.includes(id) : true,
          weekly: good ? hasWeeklyWindow(good.result) : null,
        };
      }),
  };
};

// ----- HTTP -----

/** What the section last measured of its frame; read through `/health` when checking sizes. */
let frame = null;
const FRAME_MAX = 1000;

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

const expected = Buffer.from(`Bearer ${token}`);
const authorized = (header) => {
  const given = Buffer.from(typeof header === 'string' ? header : '');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
};

const readBody = (req) => new Promise((resolve, reject) => {
  let body = '';
  req.setEncoding('utf8');
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 64_000) req.destroy(new Error('too large'));
  });
  req.on('end', () => resolve(body));
  req.on('error', reject);
});

const failureCode = (error) => (error instanceof Failure ? error.code : 'failed');

let connecting = false;
const changeAccess = async (action, password) => {
  if (connecting) return [409, { error: 'busy' }];
  connecting = true;
  try {
    const result = await access([action], READ_BUDGET_MS, password);
    if (result.ok !== true) throw new Failure('failed');
    cached = pending = null;
    accessVersion += 1;
    notifyPages();
    return [200, settingsAnswer()];
  } catch (error) {
    return [502, { error: failureCode(error) }];
  } finally {
    connecting = false;
  }
};

const routes = {
  'GET /health': async () => [200, { ok: true, frame }],
  'POST /connect': async (url, req) => {
    let password;
    try {
      password = JSON.parse(await readBody(req))?.password;
    } catch {
      return [400, { error: 'password' }];
    }
    if (typeof password !== 'string' || !password || password.length > 8192) return [400, { error: 'password' }];
    return changeAccess('connect', password);
  },
  'POST /disconnect': async () => changeAccess('disconnect'),
  'GET /settings': async () => [200, settingsAnswer()],
  'GET /settings/wait': async (url) => {
    await waitForSettings(Number(url.searchParams.get('since')) || 0);
    return [200, settingsAnswer()];
  },
  'PUT /settings': async (url, req) => {
    let next;
    try {
      next = normalizeSettings(JSON.parse(await readBody(req)));
    } catch {
      return [400, { error: 'invalid-settings' }];
    }
    // One save after the other, so the file and the answer always agree.
    const saved = saving.then(async () => {
      await saveSettings(next);
      const readingChanged = JSON.stringify(next.providers) !== JSON.stringify(settings.providers)
        || JSON.stringify(next.accountNames) !== JSON.stringify(settings.accountNames);
      settings = next;
      // The next reading must show the new choice or names, also within the refresh wait.
      if (readingChanged) cached = null;
      notifyPages();
    });
    saving = saved.catch(() => {});
    try {
      await saved;
    } catch {
      return [500, { error: 'save-failed' }];
    }
    return [200, settingsAnswer()];
  },
  'GET /providers': async () => {
    try {
      return [200, await providerChoices()];
    } catch (error) {
      return [502, { error: failureCode(error) }];
    }
  },
  'GET /forecast': async (url) => {
    const measured = url.searchParams.get('frame');
    if (measured && measured.length <= FRAME_MAX) {
      try {
        const parsed = JSON.parse(measured);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) frame = { ...parsed, at: Date.now() };
      } catch {
        // Only for checking; a reading never depends on it.
      }
    }
    try {
      return [200, visibleForecast(await answer(url.searchParams.get('refresh') === '1'))];
    } catch (error) {
      return [502, { error: failureCode(error) }];
    }
  },
};

const server = http.createServer(async (req, res) => {
  if (!authorized(req.headers.authorization)) {
    send(res, 401, { error: 'unauthorized' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const route = routes[`${req.method} ${url.pathname}`];
  if (!route) {
    send(res, 404, { error: 'not-found' });
    return;
  }
  try {
    await settingsLoaded;
    const [status, body] = await route(url, req);
    send(res, status, body);
  } catch {
    send(res, 500, { error: 'failed' });
  }
});

server.listen(port, '127.0.0.1');
