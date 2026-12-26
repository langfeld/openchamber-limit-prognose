// The service against a stand-in for OpenChamber's local server, started the
// way OpenChamber starts it: port and token in the environment, nothing else
// except its data folder and the waits, shortened for the test.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { unified, writeOpenCodeDatabase, writeSession } from './opencode-db.js';

const SERVICE = fileURLToPath(new URL('../service/main.js', import.meta.url));
const TOKEN = 'test-token';
const HOUR = 60 * 60 * 1000;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const READ_BUDGET_MS = 4000;
const REFRESH_MIN_MS = 300;
const SETTINGS_WAIT_MS = 400;
const DEFAULTS = { barHeight: 4, interval: 10, dayMarks: true, recordHistory: true, providers: null, accountNames: {}, hiddenAccounts: [], hiddenModels: [] };

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

const hits = new Map();
/** What the stand-in answers; each test sets what it needs. */
let behavior;
const fakeOpenChamber = http.createServer(async (req, res) => {
  hits.set(req.url, (hits.get(req.url) ?? 0) + 1);
  const reply = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (behavior.protected) return reply(401, { error: 'sign in' });
  const resetAt = behavior.resetAt ?? Date.now() + WEEK / 2;
  const weekly = (usedPercent) => ({ usedPercent, windowSeconds: 604800, resetAt });
  if (req.url === '/api/quota/providers') return reply(200, { providers: behavior.configured });
  if (req.url === '/api/quota/claude') {
    if (behavior.claude === 'fail') return reply(200, { providerId: 'claude', providerName: 'Claude', ok: false, configured: true, error: 'Request failed (429)', usage: null });
    // A plan with a five-hour limit reports it before the week; one not begun has no reset time yet.
    const five = {
      running: { '5h': { usedPercent: 40, windowSeconds: 18000, resetAt: Date.now() + 2 * HOUR } },
      notBegun: { '5h': { usedPercent: 0, windowSeconds: 18000, resetAt: null } },
    }[behavior.claudeFive] ?? {};
    return reply(200, {
      providerId: 'claude', providerName: 'Claude', ok: true, configured: true, fetchedAt: Date.now(),
      usage: {
        windows: { ...five, '7d': weekly(behavior.claudeUsed ?? 30) },
        models: { Fable: { windows: { '7d': weekly(60) } }, Opus: { windows: { '7d': weekly(5) } } },
      },
    });
  }
  if (req.url === '/api/quota/codex') return reply(500, { error: 'boom' });
  // Limits of single models only, under names that hold a slash themselves.
  if (req.url === '/api/quota/google') return reply(200, { providerId: 'google', providerName: 'Google', ok: true, configured: true, usage: { models: { 'gemini/pro': { windows: { '7d': weekly(20) } } } } });
  if (req.url === '/api/quota/opencode-go') {
    await pause(READ_BUDGET_MS * 2);
    return reply(200, { providerId: 'opencode-go', providerName: 'OpenCode Go', ok: true, configured: true, usage: { windows: { weekly: weekly(10) } } });
  }
  if (req.url === '/api/quota/github-copilot-addon') return reply(200, { providerId: 'github-copilot-addon', ok: true, configured: true, usage: { windows: { '7d': weekly(1) } } });
  return reply(404, { error: 'not found' });
});

let home;
let dataDir;
let accessScript;
let settingsFile;
let preferencesFile;
let openChamberPort;
let servicePort;
let child;

const writeJson = (file, value) => fs.writeFile(file, JSON.stringify(value));
const ask = (pathname, token = TOKEN, init = {}) => fetch(`http://127.0.0.1:${servicePort}${pathname}`, {
  ...init,
  headers: token ? { authorization: `Bearer ${token}` } : {},
});
const askJson = async (method, pathname, body) => {
  const response = await ask(pathname, TOKEN, { method, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
};
/** What a waiting page hears next. Like a page it asks again when a wait ends without news. */
const news = async (since) => {
  for (let wait = 0; wait < 30; wait++) {
    const { body } = await askJson('GET', `/settings/wait?since=${since}`);
    if (body.version > since) return body;
  }
  return null;
};
/** A second service on the same data folder stands in for a restarted one. Answers with its first reply to `first`. */
const startAgain = async (first, { node = [], env = {} } = {}) => {
  const port = await freePort();
  const restarted = spawn(process.execPath, [...node, SERVICE], {
    env: { PATH: process.env.PATH, HOME: home, OPENCHAMBER_SERVICE_PORT: String(port), OPENCHAMBER_SERVICE_TOKEN: TOKEN, LIMIT_PROGNOSE_DATA_DIR: dataDir, ...env },
    stdio: 'ignore',
  });
  const read = (path) => fetch(`http://127.0.0.1:${port}${path}`, { headers: { authorization: `Bearer ${TOKEN}` } });
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await read(first);
      if (response.ok) return { body: await response.json(), read, stop: () => restarted.kill() };
    } catch {
      // Not listening yet.
    }
    await pause(100);
  }
  restarted.kill();
  throw new Error('the second service did not answer');
};
/** As on a busy machine: the service goes on only once the program it started has ended. */
const LATE = `data:text/javascript,${encodeURIComponent(`
  import { ChildProcess } from 'node:child_process';
  const { spawn } = ChildProcess.prototype;
  ChildProcess.prototype.spawn = function (...args) {
    const result = spawn.apply(this, args);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    return result;
  };
`)}`;
/** A refresh after the service's minimum wait between refreshes. */
const refresh = async () => {
  await pause(REFRESH_MIN_MS + 50);
  return askJson('GET', '/forecast?refresh=1');
};

before(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'limit-prognose-'));
  dataDir = path.join(home, 'daten');
  accessScript = path.join(home, 'access.py');
  settingsFile = path.join(home, '.config', 'openchamber', 'settings.json');
  preferencesFile = path.join(home, '.config', 'openchamber', 'preferences.json');
  await fs.mkdir(path.dirname(settingsFile), { recursive: true });
  openChamberPort = await freePort();
  await new Promise((resolve) => fakeOpenChamber.listen(openChamberPort, '127.0.0.1', resolve));
  servicePort = await freePort();
  child = spawn(process.execPath, [SERVICE], {
    env: {
      PATH: process.env.PATH,
      HOME: home,
      OPENCHAMBER_SERVICE_PORT: String(servicePort),
      OPENCHAMBER_SERVICE_TOKEN: TOKEN,
      LIMIT_PROGNOSE_DATA_DIR: dataDir,
      LIMIT_PROGNOSE_ACCESS: accessScript,
      LIMIT_PROGNOSE_READ_BUDGET_MS: String(READ_BUDGET_MS),
      LIMIT_PROGNOSE_REFRESH_MIN_MS: String(REFRESH_MIN_MS),
      LIMIT_PROGNOSE_SETTINGS_WAIT_MS: String(SETTINGS_WAIT_MS),
    },
    stdio: 'ignore',
  });
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      if ((await ask('/health')).ok) return;
    } catch {
      // Not listening yet.
    }
    await pause(100);
  }
  throw new Error('service did not start');
});

beforeEach(async () => {
  behavior = { configured: ['claude', 'codex', 'opencode-go'], claude: 'ok' };
  // 2.6.0 keeps the Usage choices in preferences.json; settings.json holds an older copy.
  await writeJson(settingsFile, {
    desktopLocalPort: openChamberPort,
    usageDropdownProviders: ['claude'],
    usageSelectedModels: { claude: ['Opus'] },
  });
  await writeJson(preferencesFile, {
    version: 1,
    fields: {
      usageDropdownProviders: { updatedAt: 1, value: ['claude', 'codex', 'github-copilot'] },
      usageSelectedModels: { updatedAt: 1, value: { claude: ['Fable'] } },
    },
  });
  await askJson('PUT', '/settings', DEFAULTS);
});

after(async () => {
  child?.kill();
  await new Promise((resolve) => fakeOpenChamber.close(resolve));
  await fs.rm(home, { recursive: true, force: true });
});

describe('forecast', () => {
  it('refuses requests without the token OpenChamber gave it', async () => {
    assert.equal((await ask('/forecast', null)).status, 401);
    assert.equal((await ask('/forecast', 'wrong')).status, 401);
    assert.equal((await ask('/settings', 'Bearer x')).status, 401);
  });

  it('answers with the weekly windows of the providers the Usage section shows', async () => {
    const { status, body } = await askJson('GET', '/forecast');
    assert.equal(status, 200);
    assert.deepEqual(body.providers.map((provider) => provider.id), ['claude', 'codex']);
    const [claude, codex] = body.providers;
    // The choices come from preferences.json: Fable, not Opus.
    assert.deepEqual(claude.windows.map((window) => [window.key, window.status]), [['window-7d', 'ok'], ['model-Fable-7d', 'over']]);
    assert.deepEqual(codex.error, { code: 'failed', detail: 'boom' });
    assert.equal(codex.name, 'Codex');
    // Configured but not shown in the Usage section: never read.
    assert.equal(hits.get('/api/quota/opencode-go'), undefined);
  });

  it('keeps an answer instead of reading the providers again', async () => {
    const before = hits.get('/api/quota/claude');
    assert.equal((await ask('/forecast')).status, 200);
    assert.equal(hits.get('/api/quota/claude'), before);
  });

  it('reads again on refresh, once for requests that arrive together', async () => {
    await pause(REFRESH_MIN_MS + 50);
    const before = hits.get('/api/quota/claude');
    const answers = await Promise.all([ask('/forecast?refresh=1'), ask('/forecast?refresh=1')]);
    assert.deepEqual(answers.map((answer) => answer.status), [200, 200]);
    assert.equal(hits.get('/api/quota/claude'), before + 1);
  });

  it('answers a refresh right after a read from that read', async () => {
    await refresh();
    const before = hits.get('/api/quota/claude');
    assert.equal((await ask('/forecast?refresh=1')).status, 200);
    assert.equal(hits.get('/api/quota/claude'), before);
  });

  it('shows the last good windows when a provider fails, marked stale', async () => {
    const good = await refresh();
    behavior.claude = 'fail';
    const { status, body } = await refresh();
    assert.equal(status, 200);
    const claude = body.providers.find((provider) => provider.id === 'claude');
    assert.deepEqual(claude.stale, { code: 'provider', detail: 'Request failed (429)' });
    assert.equal(claude.sampledAt, good.body.providers[0].sampledAt);
    assert.deepEqual(claude.windows.map((window) => window.key), ['window-7d', 'model-Fable-7d']);
  });

  it('reports a provider that misses the time budget on its own', async () => {
    await writeJson(preferencesFile, { version: 1, fields: { usageDropdownProviders: { value: ['claude', 'opencode-go'] } } });
    const started = Date.now();
    const { status, body } = await refresh();
    assert.equal(status, 200);
    assert.ok(Date.now() - started < READ_BUDGET_MS + 1000, 'answers within the budget');
    assert.deepEqual(body.providers.map((provider) => [provider.id, provider.error?.code ?? null]), [['claude', null], ['opencode-go', 'timeout']]);
  });

  it('reads only the providers the Usage section knows when no choice is saved', async () => {
    behavior.configured = ['claude', 'github-copilot-addon'];
    await writeJson(preferencesFile, { version: 1, fields: {} });
    await writeJson(settingsFile, { desktopLocalPort: openChamberPort });
    const { body } = await refresh();
    assert.deepEqual(body.providers.map((provider) => provider.id), ['claude']);
    assert.equal(hits.get('/api/quota/github-copilot-addon'), undefined);
    // Every model shows without a saved pick.
    assert.equal(body.providers[0].windows.length, 3);
  });

  it('leaves out the five-hour window with a single Claude account, as before', async () => {
    behavior.claudeFive = 'running';
    const { body } = await refresh();
    assert.deepEqual(body.providers[0].windows.map((window) => window.key), ['window-7d', 'model-Fable-7d']);
  });

  it('names the cause when the reading fails as a whole', async () => {
    await writeJson(settingsFile, { usageDropdownProviders: ['claude'] });
    let answer = await refresh();
    assert.deepEqual([answer.status, answer.body], [502, { error: 'port' }]);

    await writeJson(settingsFile, { desktopLocalPort: await freePort() });
    answer = await refresh();
    assert.deepEqual([answer.status, answer.body], [502, { error: 'unreachable' }]);

    await fs.rm(settingsFile);
    answer = await refresh();
    assert.deepEqual([answer.status, answer.body], [502, { error: 'settings' }]);
  });

  it('skips unchanged readings within the hour, but records a new reset even at the same usage', async () => {
    behavior.resetAt = Date.now() + WEEK / 2;
    await refresh();
    const history = path.join(dataDir, 'verlauf.jsonl');
    const before = await fs.readFile(history, 'utf8');
    behavior.resetAt += 1000;
    await refresh();
    assert.equal(await fs.readFile(history, 'utf8'), before);
    behavior.resetAt += HOUR;
    await refresh();
    const added = (await fs.readFile(history, 'utf8')).slice(before.length).trim().split('\n').map(JSON.parse);
    assert.deepEqual(added.map((row) => row.window), ['window-7d', 'model-Fable-7d']);
    assert.ok(added.every((row) => row.provider === 'claude' && row.resetAt === behavior.resetAt));
    assert.deepEqual(Object.keys(added[0]).sort(), ['elapsed', 'projected', 'provider', 'resetAt', 'status', 't', 'used', 'window']);
  });

  it('pauses history without losing old samples or live readings, and resumes on fresh changes', async () => {
    await refresh();
    const history = path.join(dataDir, 'verlauf.jsonl');
    const before = await fs.readFile(history, 'utf8');
    await askJson('PUT', '/settings', { ...DEFAULTS, recordHistory: false });
    const saved = JSON.parse(await fs.readFile(path.join(dataDir, 'einstellungen.json'), 'utf8'));
    assert.equal(saved.recordHistory, false);
    behavior.claudeUsed = 41;
    const live = await refresh();
    assert.equal(live.body.providers[0].windows[0].usedPercent, 41);
    assert.equal(await fs.readFile(history, 'utf8'), before);
    await askJson('PUT', '/settings', DEFAULTS);
    await askJson('GET', '/forecast');
    assert.equal(await fs.readFile(history, 'utf8'), before);
    behavior.claudeUsed = 42;
    await refresh();
    const after = await fs.readFile(history, 'utf8');
    assert.ok(after.startsWith(before));
    const added = after.slice(before.length).trim().split('\n').map(JSON.parse);
    assert.deepEqual(added.map(({ window, used }) => [window, used]), [['window-7d', 42], ['model-Fable-7d', 60]]);
  });

  it('recovers running windows during an outage after restart, without recording twice or losing settings', async () => {
    await refresh();
    const history = path.join(dataDir, 'verlauf.jsonl');
    // Codex is down. Its latest recorded sample also has an expired limit.
    const now = Date.now();
    const sample = { t: now - 50 * HOUR, provider: 'codex', used: 100, resetAt: now + 16 * HOUR };
    const rows = [
      { ...sample, t: sample.t - HOUR, window: 'model-Former-7d' },
      { ...sample, window: 'window-weekly' },
      { ...sample, window: 'model-Extra-7d', used: 0 },
      { ...sample, window: 'model-Expired-7d', resetAt: now - HOUR },
    ];
    await fs.appendFile(history, rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
    const before = await fs.readFile(history, 'utf8');
    const { body: { version: oldVersion } } = await askJson('GET', '/settings');
    const restarted = await startAgain('/forecast');
    try {
      const codex = restarted.body.providers.find((provider) => provider.id === 'codex');
      assert.equal(codex.stale.code, 'failed');
      assert.equal(codex.sampledAt, sample.t);
      assert.deepEqual(codex.windows.map((w) => [w.key, w.usedPercent, Math.round(w.elapsedPercent)]), [
        ['window-weekly', 100, 90], ['model-Extra-7d', 0, 90],
      ]);
      await pause(100);
      const after = await fs.readFile(history, 'utf8');
      assert.equal(after, before);
      // A page that knew the old service must see the new one as newer.
      const { version, settings: kept } = await (await restarted.read('/settings')).json();
      assert.ok(version > oldVersion);
      assert.deepEqual(kept, DEFAULTS);
    } finally {
      restarted.stop();
    }
  });

  it('remembers the frame the section measured, for checking the sizes', async () => {
    await pause(REFRESH_MIN_MS + 50);
    const measured = { width: 274, inner: 274, client: 274, dpr: 1, fontSize: '15.4px', rootPx: 17.6, spaceScale: 1, bar: 4 };
    await ask(`/forecast?frame=${encodeURIComponent(JSON.stringify(measured))}`);
    const health = await (await ask('/health')).json();
    assert.equal(health.ok, true);
    const { at, ...frame } = health.frame;
    assert.deepEqual(frame, measured);
    assert.equal(typeof at, 'number');
    // Anything else is ignored, and the reading still answers.
    assert.equal((await ask('/forecast?frame=%7Bbroken')).status, 200);
  });
});

describe('settings', () => {
  it('keeps settings, cleans them, and saves them to its data folder', async () => {
    const { body: current } = await askJson('GET', '/settings');
    assert.deepEqual(current.settings, DEFAULTS);
    // A key the settings no longer have, like the old text size, drops out.
    const { status, body } = await askJson('PUT', '/settings', { ...DEFAULTS, interval: 30, barHeight: 999, textSize: 110 });
    assert.equal(status, 200);
    assert.ok(body.version > current.version);
    assert.deepEqual(body.settings, { ...DEFAULTS, interval: 30 });
    const saved = JSON.parse(await fs.readFile(path.join(dataDir, 'einstellungen.json'), 'utf8'));
    assert.deepEqual(saved, { ...DEFAULTS, interval: 30 });
    assert.equal((await askJson('PUT', '/settings', '{ not json')).status, 400);
  });

  it('tells a waiting page about a change at once, and otherwise after the wait', async () => {
    const { body: current } = await askJson('GET', '/settings');
    const waiting = askJson('GET', `/settings/wait?since=${current.version}`);
    await pause(50);
    await askJson('PUT', '/settings', { ...DEFAULTS, interval: 30 });
    const told = await waiting;
    assert.ok(told.body.version > current.version);
    assert.equal(told.body.settings.interval, 30);

    const started = Date.now();
    const quiet = await askJson('GET', `/settings/wait?since=${told.body.version}`);
    assert.equal(quiet.body.version, told.body.version);
    assert.ok(Date.now() - started >= SETTINGS_WAIT_MS - 50);
  });

  it('shows the providers its settings choose, and reads at once when the choice changes', async () => {
    await refresh();
    await askJson('PUT', '/settings', { ...DEFAULTS, providers: ['codex'] });
    const before = hits.get('/api/quota/claude');
    // No refresh and within the cache time, still a new reading.
    const { body } = await askJson('GET', '/forecast');
    assert.deepEqual(body.providers.map((provider) => provider.id), ['codex']);
    assert.equal(hits.get('/api/quota/claude'), before);
  });

  it('lists the providers for the settings page', async () => {
    await refresh();
    const { status, body } = await askJson('GET', '/providers');
    assert.equal(status, 200);
    assert.equal(body.following, true);
    assert.deepEqual(body.providers, [
      { id: 'claude', name: 'Claude', selected: true, weekly: true },
      { id: 'codex', name: 'Codex', selected: true, weekly: null },
      { id: 'opencode-go', name: 'OpenCode Go', selected: false, weekly: null },
    ]);
    await askJson('PUT', '/settings', { ...DEFAULTS, providers: ['opencode-go'] });
    const chosen = await askJson('GET', '/providers');
    assert.equal(chosen.body.following, false);
    assert.deepEqual(chosen.body.providers.map((provider) => [provider.id, provider.selected]), [['claude', false], ['codex', false], ['opencode-go', true]]);
    // Without several Claude Agent accounts in OpenCode's config there are none to name.
    assert.deepEqual(chosen.body.claudeAccounts, []);
  });

  it('hides the limit of a single model from the cached reading, but keeps recording it', async () => {
    const windows = async () => (await askJson('GET', '/forecast')).body.providers[0].windows.map((window) => window.key);
    await refresh();
    const before = hits.get('/api/quota/claude');
    await askJson('PUT', '/settings', { ...DEFAULTS, hiddenModels: ['claude/Fable'] });
    assert.deepEqual(await windows(), ['window-7d']);
    await askJson('PUT', '/settings', DEFAULTS);
    assert.deepEqual(await windows(), ['window-7d', 'model-Fable-7d']);
    assert.equal(hits.get('/api/quota/claude'), before);

    await askJson('PUT', '/settings', { ...DEFAULTS, hiddenModels: ['claude/Fable'] });
    const history = path.join(dataDir, 'verlauf.jsonl');
    const recorded = await fs.readFile(history, 'utf8');
    behavior.claudeUsed = 47;
    await refresh();
    const added = (await fs.readFile(history, 'utf8')).slice(recorded.length).trim().split('\n').map(JSON.parse);
    assert.deepEqual(added.map((row) => row.window), ['window-7d', 'model-Fable-7d']);
  });

  it('offers the limits of single models it read, hidden ones for good, and tells the settings page once', async () => {
    const limits = async () => (await askJson('GET', '/providers')).body.modelLimits;
    const version = async () => (await askJson('GET', '/settings')).body.version;
    const [fable, opus] = ['Fable', 'Opus'].map((model) => ({ key: `claude/${model}`, provider: 'Claude', model }));
    await refresh();
    assert.deepEqual(await limits(), [fable]);
    await askJson('PUT', '/settings', { ...DEFAULTS, hiddenModels: ['claude/Fable'] });
    // As after another choice in the Usage section.
    await writeJson(preferencesFile, { version: 1, fields: { usageSelectedModels: { value: { claude: ['Opus'] } } } });
    const before = await version();
    await refresh();
    const told = await version();
    assert.ok(told > before);
    assert.deepEqual(await limits(), [fable, opus]);
    await refresh();
    assert.equal(await version(), told);
  });

  it('leaves out a provider whose limits are all hidden, and says why nothing is left', async () => {
    behavior.configured = ['google'];
    const settings = { ...DEFAULTS, providers: ['google'] };
    await askJson('PUT', '/settings', settings);
    assert.deepEqual((await askJson('GET', '/forecast')).body.providers.map(({ id }) => id), ['google']);
    await askJson('PUT', '/settings', { ...settings, hiddenModels: ['google/gemini/pro'] });
    const { body } = await askJson('GET', '/forecast');
    assert.deepEqual([body.providers, body.allHidden], [[], true]);
    const { body: choices } = await askJson('GET', '/providers');
    assert.deepEqual(choices.modelLimits.filter(({ provider }) => provider === 'Google'), [
      { key: 'google/gemini/pro', provider: 'Google', model: 'gemini/pro' },
    ]);
  });
});

describe('sign-in with a desktop password', () => {
  const HELPER = `
import json, os, sys, time
from pathlib import Path
connected = Path.home() / "connected"
assert "OPENCHAMBER_SERVICE_TOKEN" not in os.environ
args = sys.argv[1:]
if args == ["connect"]:
    if sys.stdin.buffer.read().decode() != " Beispiel ü ":
        print(json.dumps({"error": "password"}))
        sys.exit()
    connected.touch()
    data = {"ok": True}
elif args == ["disconnect"]:
    connected.unlink()
    data = {"ok": True}
elif not connected.exists():
    print(json.dumps({"error": "denied"}))
    sys.exit()
elif args == ["read", "providers"]:
    data = {"providers": ["claude"]}
else:
    assert args == ["read", "claude"]
    now = int(time.time() * 1000)
    window = {"usedPercent": 19, "resetAt": now + 3600000, "windowSeconds": 604800}
    data = {"ok": True, "providerId": "claude", "fetchedAt": now, "usage": {"windows": {"7d": window}}}
print(json.dumps({"data": data}))
`;

  beforeEach(async () => {
    behavior.protected = true;
    await fs.writeFile(accessScript, HELPER);
  });

  afterEach(async () => {
    await fs.rm(accessScript, { force: true });
  });

  it('connects once over stdin, tells waiting pages, and revokes even a cached forecast on disconnect', async () => {
    const password = ' Beispiel ü ';
    assert.equal((await ask('/connect', null, { method: 'POST' })).status, 401);
    assert.equal((await askJson('GET', '/providers')).body.error, 'denied');
    const before = (await askJson('GET', '/settings')).body;
    assert.equal((await askJson('POST', '/connect', { password: 'wrong' })).body.error, 'password');
    assert.deepEqual((await askJson('GET', '/settings')).body, before);
    const waiting = news(before.version);
    const login = await askJson('POST', '/connect', { password });
    assert.equal(login.status, 200);
    assert.ok(login.body.accessVersion > before.accessVersion);
    assert.deepEqual(await waiting, login.body);
    assert.ok(!JSON.stringify(login.body).includes(password));
    assert.equal((await askJson('GET', '/providers')).body.connected, true);
    const live = (await askJson('GET', '/forecast')).body;
    assert.equal(live.providers[0].windows[0].usedPercent, 19);
    for (const name of ['einstellungen.json', 'verlauf.jsonl']) {
      assert.ok(!(await fs.readFile(path.join(dataDir, name), 'utf8')).includes(password));
    }
    assert.equal((await ask('/disconnect', null, { method: 'POST' })).status, 401);
    assert.equal((await askJson('POST', '/disconnect')).status, 200);
    assert.equal((await askJson('GET', '/forecast')).body.error, 'denied');
  });

  it('takes the answer of a helper that has ended before the service closes its stdin', async () => {
    const { read, stop } = await startAgain('/health', { node: ['--import', LATE], env: { LIMIT_PROGNOSE_ACCESS: accessScript } });
    try {
      assert.deepEqual(await (await read('/providers')).json(), { error: 'denied' });
    } finally {
      stop();
    }
  });

  it('names a helper that does not start', async () => {
    await fs.rm(accessScript);
    assert.deepEqual(await askJson('GET', '/providers'), { status: 502, body: { error: 'helper' } });
  });

  it('starts no helper outside Linux and says so', async () => {
    const port = await freePort();
    const elsewhere = spawn(process.execPath, ['--import', 'data:text/javascript,Object.defineProperty(process,"platform",{value:"darwin"})', SERVICE], {
      env: {
        PATH: process.env.PATH,
        HOME: home,
        OPENCHAMBER_SERVICE_PORT: String(port),
        OPENCHAMBER_SERVICE_TOKEN: TOKEN,
        LIMIT_PROGNOSE_DATA_DIR: dataDir,
        LIMIT_PROGNOSE_ACCESS: accessScript,
      },
      stdio: 'ignore',
    });
    try {
      let answered = null;
      for (let attempt = 0; attempt < 50 && !answered; attempt++) {
        try {
          answered = await fetch(`http://127.0.0.1:${port}/forecast`, { headers: { authorization: `Bearer ${TOKEN}` } });
        } catch {
          await pause(100);
        }
      }
      assert.deepEqual([answered?.status, await answered?.json()], [502, { error: 'unsupported' }]);
    } finally {
      elsewhere.kill();
    }
  });
});

describe('Claude Agent accounts', () => {
  const NAMES = { '~/.claude': 'Pro', '~/.claude-2': 'Max' };
  let config;
  let database;
  let replyAt;
  let proReplyAt;
  let restedAt;

  before(async () => {
    // Two logins, the second under an alias as after a change of name; no credentials anywhere.
    await fs.mkdir(path.join(home, '.claude'), { recursive: true });
    await fs.mkdir(path.join(home, '.claude-2'), { recursive: true });
    await fs.symlink(path.join(home, '.claude-2'), path.join(home, '.claude-2b'));
    config = path.join(home, '.config', 'opencode', 'opencode.json');
    await fs.mkdir(path.dirname(config), { recursive: true });
    await fs.writeFile(config, JSON.stringify({ providers: { 'claude-agent': { settings: { configDir: ['~/.claude', '~/.claude-2b'] } } } }));
    database = path.join(home, '.local', 'share', 'opencode', 'opencode.db');
    await fs.mkdir(path.dirname(database), { recursive: true });
    const now = Date.now();
    replyAt = now - HOUR;
    const alias = path.join(home, '.claude-2b');
    writeSession(alias, 'claude-m', replyAt);
    proReplyAt = now - 3 * HOUR;
    writeSession(path.join(home, '.claude'), 'claude-p', proReplyAt);
    restedAt = now - 20 * 24 * HOUR;
    writeSession(path.join(home, '.claude-3'), 'claude-r', restedAt);
    writeOpenCodeDatabase(database, {
      storage: { 'last-account': alias },
      replies: [
        { id: 'r1', chat: 'ses_max', at: replyAt, windows: unified({ five: [0.4, now + 2 * HOUR], seven: [0.3, now + 3 * 24 * HOUR] }), claudeSession: 'claude-m' },
        { id: 'r2', chat: 'ses_pro', at: proReplyAt, windows: unified({ seven: [0.8, now + 24 * HOUR] }), claudeSession: 'claude-p' },
        { id: 'r3', chat: 'ses_rested', at: restedAt, windows: unified({ seven: [0.6, now - 16 * 24 * HOUR] }), claudeSession: 'claude-r' },
      ],
    });
  });

  after(async () => {
    await fs.rm(config, { force: true });
  });

  it('follows OpenChamber\'s Claude reading with the other accounts, named, and says which is in use', async () => {
    await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: NAMES });
    const { status, body } = await refresh();
    assert.equal(status, 200);
    assert.deepEqual(body.providers.map((provider) => [provider.id, provider.name, provider.accountKey]), [
      ['claude', 'Claude Pro', '~/.claude'],
      ['claude-agent:claude-2', 'Claude Max', '~/.claude-2'],
      ['codex', 'Codex', undefined],
    ]);
    assert.equal((await askJson('GET', '/settings')).body.activeAccount, '~/.claude-2');
    const max = body.providers[1];
    assert.deepEqual(max.windows.map((window) => [window.key, Math.round(window.usedPercent)]), [['window-5h', 40], ['window-7d', 30]]);
    assert.equal(max.passive, true);
    assert.equal(max.restingSince, replyAt);
    // Projected as of now, so an account at rest slows down.
    assert.ok(max.sampledAt >= replyAt + HOUR - 1000);
  });

  it('tells waiting pages at once when Claude-Konto changes accounts, without asking a provider', async () => {
    await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: NAMES });
    await refresh();
    const before = hits.get('/api/quota/claude');
    const activeFile = path.join(home, '.local', 'state', 'claude-konto', 'active.json');
    await fs.mkdir(path.dirname(activeFile), { recursive: true });
    const { version } = (await askJson('GET', '/settings')).body;
    await writeJson(activeFile, { accounts: [], folder: path.join(home, '.claude'), choiceAt: 1, pid: process.pid });
    const switched = await news(version);
    assert.equal(switched.activeAccount, '~/.claude');
    // A restarted service knows it before its first reading.
    const restarted = await startAgain('/settings');
    restarted.stop();
    assert.equal(restarted.body.activeAccount, '~/.claude');
    // Switched off: OpenCode is back on the account that worked last.
    await fs.rm(activeFile);
    assert.equal((await news(switched.version)).activeAccount, '~/.claude-2');
    assert.equal(hits.get('/api/quota/claude'), before);
  });

  it('treats OpenChamber\'s Claude account like the others: the five-hour window when its plan has one', async () => {
    await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: NAMES });
    // A plan without one, as the stand-in reports by default: the week only.
    let { body } = await refresh();
    assert.deepEqual(body.providers[0].windows.map((window) => window.key), ['window-7d', 'model-Fable-7d']);
    behavior.claudeFive = 'running';
    ({ body } = await refresh());
    assert.deepEqual(body.providers[0].windows.map((window) => [window.key, window.status]), [
      ['window-5h', 'ok'], ['window-7d', 'ok'], ['model-Fable-7d', 'over'],
    ]);
    behavior.claudeFive = 'notBegun';
    ({ body } = await refresh());
    assert.deepEqual([body.providers[0].windows[0].key, body.providers[0].windows[0].status], ['window-5h', 'idle']);
  });

  it('shows all accounts also while OpenChamber\'s own one is signed out', async () => {
    behavior.configured = ['codex', 'opencode-go'];
    await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: NAMES });
    const { body } = await refresh();
    assert.deepEqual(body.providers.map(({ id, name, passive }) => [id, name, passive]), [
      ['claude', 'Claude Pro', true], ['claude-agent:claude-2', 'Claude Max', true], ['codex', 'Codex', false],
    ]);
    const [pro] = body.providers;
    assert.deepEqual([pro.accountKey, pro.restingSince, pro.stale, pro.error], ['~/.claude', proReplyAt, null, null]);
    // It is known to be signed out. The other one has replied an hour ago.
    assert.deepEqual(body.providers.map(({ signIn }) => signIn), ['claude auth login', null, null]);
    assert.deepEqual(pro.windows.map(({ key, usedPercent }) => [key, usedPercent]), [['window-7d', 80]]);
    // The settings page keeps offering Claude, so that saving another choice there does not lose it.
    const { body: choices } = await askJson('GET', '/providers');
    assert.deepEqual(choices.providers.map(({ id, selected }) => [id, selected]), [['claude', true], ['codex', true], ['opencode-go', false]]);
    await askJson('PUT', '/settings', { ...DEFAULTS, providers: ['codex'] });
    assert.deepEqual((await askJson('GET', '/forecast')).body.providers.map(({ id }) => id), ['codex']);
  });

  it('turns to its last reply when OpenChamber cannot read it and one of its limits has reset since', async () => {
    await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: NAMES });
    const own = async () => (await refresh()).body.providers[0];
    behavior.resetAt = Date.now() + 2000;
    behavior.claudeUsed = 97;
    await own();
    behavior.claude = 'fail';
    const stale = await own();
    assert.deepEqual([stale.stale?.code, stale.passive, stale.windows[0].usedPercent], ['provider', false, 97]);
    await pause(behavior.resetAt - Date.now() + 50);
    const replied = await own();
    assert.deepEqual([replied.stale, replied.passive, replied.name, replied.windows[0].usedPercent, replied.signIn], [null, true, 'Claude Pro', 80, null]);
    behavior.claude = 'ok';
    assert.equal((await own()).passive, false);
  });

  it('keeps showing an account that has rested for weeks, with the end of the week that runs now', async (t) => {
    const before = await fs.readFile(config, 'utf8');
    t.after(() => fs.writeFile(config, before));
    await writeJson(config, { providers: { 'claude-agent': { settings: { configDir: ['~/.claude', '~/.claude-3'] } } } });
    await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: NAMES });
    const rested = (await refresh()).body.providers[1];
    assert.deepEqual([rested.name, rested.error, rested.restingSince], ['Claude (~/.claude-3)', null, restedAt]);
    assert.equal(rested.signIn, 'CLAUDE_CONFIG_DIR="$HOME/.claude-3" claude auth login');
    const [{ status, usedPercent, resetAt }] = rested.windows;
    assert.deepEqual([status, usedPercent, Math.round((resetAt - restedAt) / HOUR / 24)], ['idle', 0, 25]);
  });

  it('reads again at once when a name changes', async () => {
    await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: NAMES });
    await refresh();
    await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: { ...NAMES, '~/.claude-2': 'Arbeit' } });
    const { body } = await askJson('GET', '/forecast');
    assert.equal(body.providers[1].name, 'Claude Arbeit');
  });

  it('lists the accounts by their real folder for the settings page', async () => {
    await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: NAMES });
    const { body } = await askJson('GET', '/providers');
    assert.deepEqual(body.claudeAccounts, [{ key: '~/.claude', name: 'Pro' }, { key: '~/.claude-2', name: 'Max' }]);
  });

  it('hides either account by real folder and restores it from the cache without changing the Usage choice', async () => {
    const show = async (hiddenAccounts) => {
      await askJson('PUT', '/settings', { ...DEFAULTS, accountNames: NAMES, hiddenAccounts });
      return (await askJson('GET', '/forecast')).body.providers;
    };
    const all = await show([]);
    const before = hits.get('/api/quota/claude');
    const withoutMax = await show(['~/.claude-2']);
    assert.deepEqual(withoutMax.map(({ name }) => name), ['Claude Pro', 'Codex']);
    const saved = JSON.parse(await fs.readFile(path.join(dataDir, 'einstellungen.json'), 'utf8'));
    assert.deepEqual(saved.hiddenAccounts, ['~/.claude-2']);
    const { body: choices } = await askJson('GET', '/providers');
    assert.equal(choices.following, true);
    assert.deepEqual(choices.claudeAccounts.map(({ name }) => name), ['Pro', 'Max']);
    const withoutPro = await show(['~/.claude']);
    assert.deepEqual(withoutPro.map(({ name }) => name), ['Claude Max', 'Codex']);
    assert.deepEqual(await show([]), all);
    assert.equal(hits.get('/api/quota/claude'), before);
  });

  it('keeps an account hidden across a rename and distinguishes an empty selection from missing limits', async () => {
    const settings = { ...DEFAULTS, providers: ['claude'], accountNames: NAMES, hiddenAccounts: ['~/.claude-2'] };
    await askJson('PUT', '/settings', settings);
    await askJson('GET', '/forecast');
    settings.accountNames = { ...NAMES, '~/.claude-2': 'Pro' };
    await askJson('PUT', '/settings', settings);
    const { body } = await askJson('GET', '/forecast');
    assert.deepEqual(body.providers.map(({ id }) => id), ['claude']);
    await askJson('PUT', '/settings', { ...settings, hiddenAccounts: ['~/.claude', '~/.claude-2'] });
    const { body: empty } = await askJson('GET', '/forecast');
    assert.deepEqual(empty.providers, []);
    assert.equal(empty.allHidden, true);
  });

  it('says so when OpenCode\'s database cannot be read, and the other providers still show', async () => {
    const moved = `${database}.weg`;
    await fs.rename(database, moved);
    try {
      const { status, body } = await refresh();
      assert.equal(status, 200);
      const max = body.providers.find((provider) => provider.id === 'claude-agent:claude-2');
      assert.deepEqual(max.error, { code: 'database', detail: null });
      assert.deepEqual(body.providers.map((provider) => provider.id), ['claude', 'claude-agent:claude-2', 'codex']);
      await askJson('PUT', '/settings', { ...DEFAULTS, hiddenAccounts: ['~/.claude-2'] });
      const { body: visible } = await askJson('GET', '/forecast');
      assert.deepEqual(visible.providers.map((provider) => provider.id), ['claude', 'codex']);
    } finally {
      await fs.rename(moved, database);
    }
  });

  it('shows no further accounts while Claude is not shown', async () => {
    await askJson('PUT', '/settings', { ...DEFAULTS, providers: ['codex'] });
    const { body } = await refresh();
    assert.deepEqual(body.providers.map((provider) => provider.id), ['codex']);
  });
});
