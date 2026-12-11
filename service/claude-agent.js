// Claude Agent accounts besides the one OpenChamber reads.
//
// OpenCode (2.4 and later) can run Claude Agent on several Claude Code logins,
// one folder each, listed in `providers["claude-agent"].settings.configDir` of
// its config. It starts on one and moves on when an account hits its limit.
// OpenChamber's Usage section reads only one of them: the folder in its own
// `CLAUDE_CONFIG_DIR`, else `~/.claude`.
//
// For the others this reads what OpenCode keeps anyway, read-only and without
// touching any login or token:
// - every Claude Agent reply carries the limits Claude Code reported for its
//   account (`native.rateLimit.unifiedWindows` of the message in OpenCode's
//   database), and its parts name the Claude session it came from;
// - the claude-agent plugin's storage (`kv`) names each chat's Claude session
//   per folder (`sessions/<chat>` for `~/.claude`, `sessions/<chat>:<folder>`
//   for the others) and the folder new chats start on (`last-account`).
// The newest reply of an account holds its windows. An account at rest uses
// nothing, so they stay right until they reset.
//
// Both are OpenCode's own formats, not an interface. When they change, the
// accounts read from them report `database` instead of values.

import fs from 'node:fs';
import path from 'node:path';

const PLUGIN_ID = 'opencode.provider.claude-agent';
/** Older replies hold no window that still runs. */
export const LOOKBACK_MS = 8 * 24 * 60 * 60 * 1000;
/** The windows a reply carries, under the labels OpenChamber gives them, with their length. */
const WINDOWS = [['five_hour', '5h', 5 * 60 * 60], ['seven_day', '7d', 7 * 24 * 60 * 60]];
/** The base of every account's name; the user's name for it follows. */
export const BRAND = 'Claude';

const TRAILING_COMMA = /\s*[}\]]/y;

/** JSON with comments and trailing commas, as OpenCode reads its config; strings stay as they are. */
export const parseJsonc = (text) => {
  let out = '';
  for (let i = 0; i < text.length;) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (text.startsWith('//', i)) {
      const j = text.indexOf('\n', i);
      i = j < 0 ? text.length : j;
    } else if (text.startsWith('/*', i)) {
      const j = text.indexOf('*/', i + 2);
      i = j < 0 ? text.length : j + 2;
    } else {
      TRAILING_COMMA.lastIndex = i + 1;
      if (!(c === ',' && TRAILING_COMMA.test(text))) out += c;
      i += 1;
    }
  }
  return JSON.parse(out);
};

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const expandHome = (name, home) => (name === '~' ? home : name.startsWith('~/') ? path.join(home, name.slice(2)) : name);

/** The folder behind any aliases, or the path itself when it does not exist. */
export const realFolder = (folder) => {
  try {
    return fs.realpathSync(folder);
  } catch {
    return path.resolve(folder);
  }
};

/** How the settings name an account: `~/…` inside the home folder, else its path. */
export const accountKey = (real, home) => {
  const relative = path.relative(home, real);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? `~/${relative}` : real;
};

export const configFiles = (home) => ['opencode.json', 'opencode.jsonc'].map((name) => path.join(home, '.config', 'opencode', name));
export const databaseFile = (home) => path.join(home, '.local', 'share', 'opencode', 'opencode.db');

/**
 * The Claude Agent folders of OpenCode's global config in its order, one per
 * real folder: names that lead to the same folder count once, under the
 * first. Null when no config lists any.
 */
export const readFolders = (home, files = configFiles(home)) => {
  for (const file of files) {
    let config;
    try {
      config = parseJsonc(fs.readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    const listed = config?.providers?.['claude-agent']?.settings?.configDir;
    const names = (Array.isArray(listed) ? listed : [listed]).filter((name) => typeof name === 'string' && name.trim());
    if (names.length === 0) continue;
    const folders = [];
    for (const name of names) {
      const real = realFolder(path.resolve(expandHome(name.trim(), home)));
      if (!folders.some((folder) => folder.real === real)) folders.push({ real, key: accountKey(real, home) });
    }
    return folders;
  }
  return null;
};

/** The key prefix of the claude-agent plugin's storage: its id as UTF-16 code units in hex. */
const storagePrefix = () => `plugin:${[...PLUGIN_ID].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('')}:`;

const readFrom = (db, home, now, wanted) => {
  const reals = new Map();
  const realOf = (folder) => {
    if (!reals.has(folder)) reals.set(folder, realFolder(folder));
    return reals.get(folder);
  };
  // A Claude session without a folder of its own ran without CLAUDE_CONFIG_DIR.
  const homeClaude = realOf(path.join(home, '.claude'));
  const prefix = storagePrefix();
  /** Claude session → the real folder it lives in. */
  const claudeFolder = new Map();
  /** Chat → the real folders its Claude sessions ran in. */
  const chatFolders = new Map();
  let last = null;
  const storage = db.prepare('SELECT key, value FROM kv WHERE key >= ? AND key < ?');
  for (const { key, value } of storage.iterate(prefix, `${prefix}￿`)) {
    const rest = key.slice(prefix.length);
    if (rest === 'last-account') {
      const folder = parse(value);
      if (typeof folder === 'string' && folder) last = realOf(folder);
    } else if (rest.startsWith('sessions/')) {
      const name = rest.slice('sessions/'.length);
      const colon = name.indexOf(':');
      const chat = colon < 0 ? name : name.slice(0, colon);
      const folder = colon < 0 ? homeClaude : realOf(name.slice(colon + 1));
      if (!chatFolders.has(chat)) chatFolders.set(chat, new Set());
      chatFolders.get(chat).add(folder);
      const claude = parse(value)?.claudeSessionID;
      if (typeof claude === 'string') claudeFolder.set(claude, folder);
    }
  }

  const parts = db.prepare('SELECT data FROM session_part WHERE message_id = ? ORDER BY ordinal LIMIT 3');
  /** The real folder a reply came from, or null when that cannot be told. */
  const folderOf = (chat, message) => {
    const folders = chatFolders.get(chat);
    if (folders?.size === 1) return [...folders][0];
    for (const { data } of parts.all(message)) {
      const claude = parse(data)?.native?.sessionID;
      if (typeof claude === 'string') return claudeFolder.get(claude) ?? (folders ? null : homeClaude);
    }
    // A chat the storage does not know ran before it kept one, on the plain folder.
    return folders ? null : homeClaude;
  };

  const newest = new Map();
  const wantedSet = new Set(wanted);
  const replies = db.prepare(`SELECT id, session_id AS chat, time_created AS at, data FROM session_message
    WHERE time_created > ? AND data LIKE '%"unifiedWindows"%' ORDER BY time_created DESC`);
  for (const { id, chat, at, data } of replies.iterate(now - LOOKBACK_MS)) {
    const message = parse(data);
    if (message?.model?.providerID !== 'claude-agent') continue;
    const windows = message.native?.rateLimit?.unifiedWindows;
    if (!windows || typeof windows !== 'object') continue;
    const folder = folderOf(chat, id);
    if (!folder || newest.has(folder)) continue;
    newest.set(folder, { at: Number(at), windows });
    if ([...wantedSet].every((real) => newest.has(real))) break;
  }
  return { newest, last };
};

/**
 * What OpenCode's database knows about the accounts: for each real folder the
 * windows of its newest reply within `LOOKBACK_MS` and when it came
 * (`newest`), and the real folder new chats start on (`last`, null before
 * OpenCode first changed accounts). Stops once every folder in `wanted` is
 * found. `{ error: 'database' }` when the database cannot be read as expected.
 */
export const readAccounts = async ({ file, home, now, wanted = [] }) => {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = await import('node:sqlite'));
  } catch {
    return { error: 'database' };
  }
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
  } catch {
    return { error: 'database' };
  }
  try {
    return readFrom(db, home, now, wanted);
  } catch {
    return { error: 'database' };
  } finally {
    db.close();
  }
};

/**
 * A reply's windows the way OpenChamber reports windows, as of `now`: share in
 * percent, length, reset in ms. A window whose reset has passed since the reply
 * starts afresh with the account's next request and is `idle` until then.
 */
export const toUsageWindows = (unified, now) => {
  const windows = {};
  for (const [name, label, seconds] of WINDOWS) {
    const window = unified?.[name];
    if (!window || typeof window !== 'object') continue;
    const resetAt = typeof window.resetsAt === 'number' && window.resetsAt > 0 ? window.resetsAt * 1000 : null;
    if (resetAt !== null && resetAt <= now) {
      windows[label] = { usedPercent: 0, windowSeconds: seconds, resetAt: null, idle: true };
      continue;
    }
    const usedPercent = typeof window.utilization === 'number' ? window.utilization * 100 : null;
    windows[label] = { usedPercent, windowSeconds: seconds, resetAt };
  }
  return windows;
};

const slug = (key) => key.replace(/^~\//, '').replace(/^\.+/, '').toLowerCase().replace(/[^a-z0-9.-]+/g, '-') || 'konto';

/** "Claude Max" with a name, else the folder: "Claude (~/.claude-2)"; plain "Claude" for the folder OpenChamber reads. */
const displayName = (folder, names, plain) => {
  const name = names[folder.key];
  if (name) return `${BRAND} ${name}`;
  return plain ? BRAND : `${BRAND} (${folder.key})`;
};

/** The accounts of OpenCode's config with their names, for the settings page; empty with fewer than two. */
export const listAccounts = (home, names = {}, files) => {
  const folders = readFolders(home, files);
  if (!folders || folders.length < 2) return [];
  return folders.map((folder) => ({ key: folder.key, name: names[folder.key] ?? '' }));
};

/**
 * Null with fewer than two Claude Agent accounts. Otherwise `own`, the key, name
 * and state for OpenChamber's own Claude reading when its folder (`~/.claude`)
 * is one of them, and `readings` for the others in the config's order, read
 * from OpenCode's database as of `now`: `short` asks for their 5-hour window
 * too, `active` marks the account new chats start on, `restingSince` is the
 * time of the account's newest reply.
 */
export const claudeAgentAccounts = async ({ home, now, names = {}, files, database = databaseFile(home) }) => {
  const folders = readFolders(home, files);
  if (!folders || folders.length < 2) return null;
  const homeClaude = realFolder(path.join(home, '.claude'));
  const others = folders.filter((folder) => folder.real !== homeClaude);
  const read = await readAccounts({ file: database, home, now, wanted: others.map((folder) => folder.real) });
  const active = read.error
    ? null
    : folders.some((folder) => folder.real === read.last) ? read.last : folders[0].real;
  const own = folders.find((folder) => folder.real === homeClaude);
  const used = new Set();
  return {
    own: own ? { key: own.key, name: displayName(own, names, true), active: own.real === active } : null,
    readings: others.map((folder) => {
      let id = `claude-agent:${slug(folder.key)}`;
      while (used.has(id)) id += '-';
      used.add(id);
      const name = displayName(folder, names, false);
      const newest = read.error ? null : read.newest.get(folder.real);
      let failure = null;
      if (read.error) failure = { code: 'database', detail: null };
      else if (!newest) failure = { code: 'unused', detail: null };
      return {
        id,
        accountKey: folder.key,
        name,
        result: newest ? { providerName: name, usage: { windows: toUsageWindows(newest.windows, now) } } : null,
        sampledAt: now,
        failure,
        short: true,
        active: folder.real === active,
        restingSince: newest?.at ?? null,
        passive: true,
      };
    }),
  };
};
