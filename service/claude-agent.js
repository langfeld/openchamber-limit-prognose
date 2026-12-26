// Claude Agent accounts besides the one OpenChamber reads.
//
// OpenCode (2.4 and later) can run Claude Agent on several Claude Code logins,
// one folder each, listed in `providers["claude-agent"].settings.configDir` of
// its config. It starts on one and moves on when an account hits its limit.
// OpenChamber's Usage section reads only one of them: the folder in its own
// `CLAUDE_CONFIG_DIR`, else `~/.claude`.
//
// For the others this reads what is kept anyway, read-only and without touching
// any login or token:
// - every Claude Agent reply carries the limits Claude Code reported for its
//   account (`native.rateLimit.unifiedWindows` of the message in OpenCode's
//   database), and its parts name the Claude session it came from;
// - Claude Code keeps each session in its account's folder, in a file named
//   after it. The names tell which account a reply came from.
// The newest reply of an account holds its windows. An account at rest uses
// nothing, so they stay right until they reset. Its week then begins anew at the
// same time as ever, so even an old reply tells when the running one ends.
//
// The account OpenChamber reads is read the same way once OpenChamber cannot:
// when it is signed out, or has rested until its access ran out.
//
// A login runs out in time, which shows only with the next request. So an
// account that has rested for long says how to sign it in (`signIn`), unless
// that was just done. Of its login only the time the file changed is read.
//
// These are formats of their own, not interfaces. When the database changes,
// the accounts read from it report `database` instead of values.

import fs from 'node:fs';
import path from 'node:path';

// Missing in an older Node.js; then every read of the database fails.
const { DatabaseSync } = await import('node:sqlite').catch(() => ({}));

const PLUGIN_ID = 'opencode.provider.claude-agent';
/** How far before an account's last use its newest reply is looked for. It may have been used outside OpenCode since. */
export const LOOKBACK_MS = 8 * 24 * 60 * 60 * 1000;
/** The login of an account without a reply for longer than this may have run out unnoticed. */
const LONG_REST_MS = 8 * 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const WEEK = 'seven_day';
/** The windows a reply carries, under the labels OpenChamber gives them, with their length. */
const WINDOWS = [['five_hour', '5h', 5 * 60 * 60], [WEEK, '7d', 7 * 24 * 60 * 60]];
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

/** Where the extension Claude-Konto says which account it runs requests on. */
export const switcherFile = (home) => path.join(home, '.local', 'state', 'claude-konto', 'active.json');

/**
 * The Claude Agent folders of OpenCode's global config in its order, one per
 * real folder: names that lead to the same folder count once and stand in
 * `listed`. Null when no config lists any.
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
      const folder = path.resolve(expandHome(name.trim(), home));
      const real = realFolder(folder);
      const known = folders.find((account) => account.real === real);
      if (known) known.listed.push(folder);
      else folders.push({ real, key: accountKey(real, home), listed: [folder] });
    }
    return folders;
  }
  return null;
};

/** What `read` finds in OpenCode's database, or null when that cannot be read as expected. */
const fromDatabase = (file, read) => {
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    return read(db);
  } catch {
    return null;
  } finally {
    db?.close();
  }
};

/** The key prefix of the claude-agent plugin's storage (`kv`): its id as UTF-16 code units in hex. */
const STORAGE = `plugin:${[...PLUGIN_ID].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('')}:`;

const list = (folder) => {
  try {
    return fs.readdirSync(folder);
  } catch {
    return [];
  }
};

/** The Claude sessions in an account's folder and their files, `projects/<project>/<session>.jsonl`. */
const sessionFiles = (folder) => {
  const projects = path.join(folder, 'projects');
  return new Map(list(projects).flatMap((project) => list(path.join(projects, project))
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => [name.slice(0, -'.jsonl'.length), path.join(projects, project, name)])));
};

/** When a session of the account last grew. None of its replies is newer. */
const lastUsed = (folder) => {
  const times = [...sessionFiles(folder).values()].map((file) => fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0);
  return times.length > 0 ? Math.max(...times) : Infinity;
};

/** When the login of an account last changed. Null where Claude Code keeps it elsewhere, as on a Mac. What the file says stays unread. */
const loginChangedAt = (folder) => {
  try {
    return fs.statSync(path.join(folder, '.credentials.json')).mtimeMs;
  } catch {
    return null;
  }
};

/**
 * Whether the login of an account may have run out: no reply for long, and no
 * new login since. The request that finds it run out changes the file as well,
 * for Claude Code then empties it. But the session grows after that, while
 * signing in leaves the sessions alone.
 */
const mayBeSignedOut = (folder, repliedAt, now) => {
  const longAgo = (at) => now - at > LONG_REST_MS;
  if (!longAgo(repliedAt ?? 0)) return false;
  const login = loginChangedAt(folder);
  if (login === null || longAgo(login)) return true;
  const used = lastUsed(folder);
  return used !== Infinity && used >= login;
};

/**
 * Tells which account's folder a Claude session ran in, null when that is
 * unclear. The files settle it, unless accounts share them. Then the
 * claude-agent plugin's storage does, which names each chat's latest session
 * per folder: `sessions/<chat>` for `~/.claude`, `sessions/<chat>:<folder>` for
 * the others.
 */
const sessionFolders = (db, home, folders) => {
  const files = new Map();
  const stored = new Map();
  const add = (known, session, folder) => known.set(session, known.has(session) && known.get(session) !== folder ? null : folder);
  for (const { real } of folders) for (const session of sessionFiles(real).keys()) add(files, session, real);
  const prefix = `${STORAGE}sessions/`;
  const storage = db.prepare('SELECT key, value FROM kv WHERE key >= ? AND key < ?');
  for (const { key, value } of storage.iterate(prefix, `${prefix}\uffff`)) {
    const session = parse(value)?.claudeSessionID;
    const colon = key.indexOf(':', prefix.length);
    if (typeof session === 'string') add(stored, session, realFolder(colon < 0 ? path.join(home, '.claude') : key.slice(colon + 1)));
  }
  return (session) => files.get(session) ?? stored.get(session) ?? null;
};

/**
 * The newest replies of the accounts in `wanted`, and of others met on the way:
 * real folder → when it came and its windows. Null when the database cannot be
 * read as expected.
 */
export const readNewest = ({ file, home, now, folders, wanted }) => fromDatabase(file, (db) => {
  const folderOf = sessionFolders(db, home, folders);
  const parts = db.prepare("SELECT json_extract(data, '$.native.sessionID') AS session FROM session_part WHERE message_id = ? ORDER BY ordinal LIMIT 3");
  const sessionOf = (reply) => {
    for (const { session } of parts.iterate(reply)) if (session) return session;
    return null;
  };
  const replies = db.prepare(`SELECT id, time_created AS at, data FROM session_message
    WHERE time_created BETWEEN ? AND ? AND data LIKE '%"unifiedWindows"%' ORDER BY time_created DESC`);
  // From its last use back, which spares an account at rest the search through all replies of the others since.
  const searches = wanted.map((folder) => ({ folder, until: Math.min(now, lastUsed(folder) + MINUTE_MS) })).sort((a, b) => b.until - a.until);
  const newest = new Map();
  let reached = Infinity;
  for (const { folder: sought, until } of searches) {
    if (newest.has(sought)) continue;
    for (const { id, at, data } of replies.iterate(until - LOOKBACK_MS, Math.min(until, reached))) {
      reached = Number(at);
      const message = parse(data);
      if (message?.model?.providerID !== 'claude-agent') continue;
      const windows = message.native?.rateLimit?.unifiedWindows;
      if (!windows || typeof windows !== 'object') continue;
      const folder = folderOf(sessionOf(id));
      if (!folder || newest.has(folder)) continue;
      newest.set(folder, { at: Number(at), windows });
      if (folder === sought) break;
    }
  }
  return newest;
});

/** The account the extension Claude-Konto runs requests on, null while OpenCode has it not loaded. */
const switchedAccount = (home) => {
  try {
    const { folder, pid } = JSON.parse(fs.readFileSync(switcherFile(home), 'utf8'));
    process.kill(pid, 0);
    return folder;
  } catch {
    return null;
  }
};

/**
 * The account OpenCode's new requests run on, by its key: the one the extension
 * Claude-Konto has set, else the one that worked last (`last-account`).
 * OpenCode compares that with its config as text and starts on the first
 * account when nothing matches. Null with fewer than two accounts and when the
 * database cannot be read.
 */
export const activeAccount = ({ home, files, database = databaseFile(home) }) => {
  const folders = readFolders(home, files);
  if (!folders || folders.length < 2) return null;
  const switched = switchedAccount(home);
  let active = folders.find(({ real }) => real === switched);
  if (!active) {
    const last = fromDatabase(database, (db) => db.prepare('SELECT value FROM kv WHERE key = ?').get(`${STORAGE}last-account`) ?? {});
    if (!last) return null;
    active = folders.find(({ listed }) => listed.includes(parse(last.value))) ?? folders[0];
  }
  return active.key;
};

/**
 * A reply's windows the way OpenChamber reports windows, as of `now`: share in
 * percent, length, reset in ms. A window whose reset has passed since the reply
 * is `idle`: nothing has used it since. The next week then runs already, five
 * hours only begin with the account's next request.
 */
export const toUsageWindows = (unified, now) => {
  const windows = {};
  for (const [name, label, seconds] of WINDOWS) {
    const window = unified?.[name];
    if (!window || typeof window !== 'object') continue;
    const resetAt = typeof window.resetsAt === 'number' && window.resetsAt > 0 ? window.resetsAt * 1000 : null;
    if (resetAt !== null && resetAt <= now) {
      const length = seconds * 1000;
      const next = name === WEEK ? resetAt + (Math.floor((now - resetAt) / length) + 1) * length : null;
      windows[label] = { usedPercent: 0, windowSeconds: seconds, resetAt: next, idle: true };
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

/** What to run in a terminal to sign an account in again, by its key, in the words of OpenCode. */
export const signInCommand = (key, platform = process.platform) => {
  if (key === '~/.claude') return 'claude auth login';
  if (platform === 'win32') return `$env:CLAUDE_CONFIG_DIR = "${key.replace(/^~/, '$HOME')}"; claude auth login`;
  return `CLAUDE_CONFIG_DIR="${key.replace(/^~/, '$HOME')}" claude auth login`;
};

/** The accounts of OpenCode's config with their names, for the settings page; empty with fewer than two. */
export const listAccounts = (home, names = {}, files) => {
  const folders = readFolders(home, files);
  if (!folders || folders.length < 2) return [];
  return folders.map((folder) => ({ key: folder.key, name: names[folder.key] ?? '' }));
};

/**
 * Null with fewer than two Claude Agent accounts. Otherwise `own`, the key and
 * name for OpenChamber's own Claude reading when its folder (`~/.claude`) is
 * one of them, and `readings` for the others in the config's order, read from
 * OpenCode's database as of `now`: `short` asks for their 5-hour window too,
 * `restingSince` is the time of the account's newest reply, and `signIn` the
 * command for an account that may be signed out. With `ownToo` such a reading
 * comes for OpenChamber's account as well, as `own.reading`; `signedOut` says
 * that OpenChamber finds no login there. `known` keeps the newest replies from
 * one call to the next: a request counts as the last use of its account while
 * it runs, long before its own reply is there.
 */
export const claudeAgentAccounts = ({ home, now, names = {}, ownToo = false, signedOut = false, files, database = databaseFile(home), known = new Map() }) => {
  const folders = readFolders(home, files);
  if (!folders || folders.length < 2) return null;
  const homeClaude = realFolder(path.join(home, '.claude'));
  const own = folders.find((folder) => folder.real === homeClaude);
  const others = folders.filter((folder) => folder !== own);
  const wanted = own && ownToo ? folders : others;
  const replies = readNewest({ file: database, home, now, folders, wanted: wanted.map((folder) => folder.real) });
  const readingOf = (folder, id, name, out = false) => {
    const newest = replies && (replies.get(folder.real) ?? known.get(folder.real));
    if (newest) known.set(folder.real, newest);
    return {
      id,
      accountKey: folder.key,
      name,
      result: newest ? { providerName: name, usage: { windows: toUsageWindows(newest.windows, now) } } : null,
      sampledAt: now,
      failure: newest ? null : { code: replies ? 'unused' : 'database', detail: null },
      short: true,
      restingSince: newest?.at ?? null,
      passive: true,
      signIn: out || (replies && mayBeSignedOut(folder.real, newest?.at, now)) ? signInCommand(folder.key) : null,
    };
  };
  const ownName = own && displayName(own, names, true);
  const used = new Set();
  return {
    own: own ? { key: own.key, name: ownName, reading: ownToo ? readingOf(own, 'claude', ownName, signedOut) : null } : null,
    readings: others.map((folder) => {
      let id = `claude-agent:${slug(folder.key)}`;
      while (used.has(id)) id += '-';
      used.add(id);
      return readingOf(folder, id, displayName(folder, names, false));
    }),
  };
};
