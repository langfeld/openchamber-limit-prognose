import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  accountKey, activeAccount, claudeAgentAccounts, listAccounts, parseJsonc, readFolders, readNewest, signInCommand, switcherFile, toUsageWindows,
} from '../service/claude-agent.js';
import { unified, writeOpenCodeDatabase, writeSession } from './opencode-db.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = Date.UTC(2026, 11, 11, 10, 0);

let home;
let pro;
let max;
let alias;
let database;

const writeConfig = (configDir, name = 'opencode.json') => fs.writeFileSync(path.join(home, '.config', 'opencode', name), `{
  "$schema": "https://opencode.ai/config.json",
  // a comment, as OpenCode allows
  "providers": {
    "claude-agent": { "settings": { "configDir": ${JSON.stringify(configDir)}, }, },
  },
}`);

before(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'limit-prognose-claude-')));
  pro = path.join(home, '.claude');
  max = path.join(home, '.claude-2');
  alias = path.join(home, '.claude-2b');
  fs.mkdirSync(pro);
  fs.mkdirSync(max);
  fs.symlinkSync(max, alias);
  fs.mkdirSync(path.join(home, '.config', 'opencode'), { recursive: true });
  database = path.join(home, 'opencode.db');
  writeSession(pro, 'pro', now - HOUR);
  writeSession(pro, 'moved-pro', now - 30 * 60 * 1000);
  writeSession(max, 'max', now - 3 * HOUR);
  writeSession(max, 'moved-max', now - 2 * HOUR);
  // A chat on Pro, one on Max, one that moved from Max to Pro, one that left no trace.
  writeOpenCodeDatabase(database, {
    storage: { 'last-account': alias },
    replies: [
      { id: 'r1', chat: 'ses_pro', at: now - HOUR, windows: unified({ seven: [0.5, now + 2 * 24 * HOUR] }), claudeSession: 'pro' },
      { id: 'r2', chat: 'ses_max', at: now - 3 * HOUR, windows: unified({ five: [0.2, now + HOUR], seven: [0.1, now + 5 * 24 * HOUR] }), claudeSession: 'max' },
      { id: 'r3', chat: 'ses_moved', at: now - 30 * 60 * 1000, windows: unified({ seven: [0.9, now + 2 * 24 * HOUR] }), claudeSession: 'moved-pro' },
      { id: 'r4', chat: 'ses_moved', at: now - 2 * HOUR, windows: unified({ five: [0.4, now + 2 * HOUR], seven: [0.3, now + 5 * 24 * HOUR] }), claudeSession: 'moved-max' },
      { id: 'r5', chat: 'ses_unknown', at: now - 10 * 60 * 1000, windows: unified({ seven: [0.7, now + 2 * 24 * HOUR] }), claudeSession: 'gone' },
      { id: 'r6', chat: 'ses_max', at: now - 5 * 60 * 1000, windows: unified({ seven: [0.99, now + HOUR] }), claudeSession: 'max', provider: 'anthropic' },
      { id: 'r7', chat: 'ses_max', at: now - 9 * 24 * HOUR, windows: unified({ seven: [0.8, now - 2 * 24 * HOUR] }), claudeSession: 'max' },
    ],
  });
});

after(() => fs.rmSync(home, { recursive: true, force: true }));

describe('parseJsonc', () => {
  it('reads comments and trailing commas as OpenCode does, and leaves strings alone', () => {
    assert.deepEqual(parseJsonc('{ // c\n "a": "x // y, }", /* b */ "b": [1, 2,], }'), { a: 'x // y, }', b: [1, 2] });
    assert.deepEqual(parseJsonc('{"q": "say \\"hi\\", ]"}'), { q: 'say "hi", ]' });
    assert.throws(() => parseJsonc('{ nope }'));
  });
});

describe('readFolders', () => {
  it('lists the folders in order, once per real folder, named from the home folder', () => {
    writeConfig(['~/.claude', '~/.claude-2b', '~/.claude-2']);
    assert.deepEqual(readFolders(home), [
      { real: pro, key: '~/.claude', listed: [pro] },
      { real: max, key: '~/.claude-2', listed: [alias, max] },
    ]);
  });

  it('takes a single folder, and nothing without a list', () => {
    writeConfig('~/.claude-2');
    assert.deepEqual(readFolders(home), [{ real: max, key: '~/.claude-2', listed: [max] }]);
    fs.writeFileSync(path.join(home, '.config', 'opencode', 'opencode.json'), '{ "providers": {} }');
    assert.equal(readFolders(home), null);
    fs.writeFileSync(path.join(home, '.config', 'opencode', 'opencode.json'), '{ broken');
    assert.equal(readFolders(home), null);
  });

  it('names folders outside the home folder by their path', () => {
    assert.equal(accountKey(max, home), '~/.claude-2');
    assert.equal(accountKey('/opt/claude', home), '/opt/claude');
  });
});

describe('toUsageWindows', () => {
  it('turns shares into percent and resets into ms, five hours before the week', () => {
    const windows = toUsageWindows(unified({ five: [0.25, now + HOUR], seven: [0.5, now + 24 * HOUR] }), now);
    assert.deepEqual(Object.keys(windows), ['5h', '7d']);
    assert.deepEqual(windows['5h'], { usedPercent: 25, windowSeconds: 18000, resetAt: now + HOUR });
    assert.equal(windows['7d'].usedPercent, 50);
  });

  it('marks a window that reset since the reply as idle', () => {
    const windows = toUsageWindows(unified({ five: [0.9, now - HOUR], seven: [0.5, now + HOUR] }), now);
    assert.deepEqual(windows['5h'], { usedPercent: 0, windowSeconds: 18000, resetAt: null, idle: true });
    assert.equal(windows['7d'].idle, undefined);
  });

  it('knows when a week ends that began since, however many have passed', () => {
    for (const [reset, next] of [[now, now + 7 * DAY], [now - HOUR, now + 7 * DAY - HOUR], [now - 7 * DAY, now + 7 * DAY], [now - 16 * DAY, now + 5 * DAY]]) {
      assert.deepEqual(toUsageWindows(unified({ seven: [0.9, reset] }), now), { '7d': { usedPercent: 0, windowSeconds: 604800, resetAt: next, idle: true } });
    }
  });

  it('leaves out windows it does not know and keeps a missing share unknown', () => {
    const windows = toUsageWindows({ seven_day_overage_included: { utilization: 0.1 }, seven_day: { resetsAt: Math.floor((now + HOUR) / 1000) } }, now);
    assert.deepEqual(windows, { '7d': { usedPercent: null, windowSeconds: 604800, resetAt: Math.floor((now + HOUR) / 1000) * 1000 } });
  });
});

describe('readNewest', () => {
  const both = () => [{ real: pro }, { real: max }];

  it('finds each account\'s newest reply by the folder its Claude session is in', () => {
    const newest = readNewest({ file: database, home, now, folders: both(), wanted: [pro, max] });
    // r5 left no trace, r6 is not Claude Agent's, r7 is too old.
    assert.deepEqual([...newest.keys()], [pro, max]);
    assert.equal(newest.get(pro).at, now - 30 * 60 * 1000);
    assert.equal(newest.get(max).at, now - 2 * HOUR);
    assert.equal(newest.get(max).windows.five_hour.utilization, 0.4);
    // The same when only the account at rest is wanted.
    assert.deepEqual(readNewest({ file: database, home, now, folders: both(), wanted: [max] }), new Map([[max, newest.get(max)]]));
  });

  it('looks for each account from its own last use back', () => {
    const rest = path.join(home, 'rest');
    const folders = ['one', 'two', 'three', 'four'].map((name) => path.join(rest, name));
    const [one, two, three, four] = folders;
    // In use all the time. The search for the others leaves it out.
    writeSession(one, 's1', now - HOUR);
    writeSession(two, 's2', now - 20 * DAY);
    writeSession(three, 's3', now - 40 * DAY);
    // Used elsewhere since its last reply in OpenCode.
    writeSession(four, 's4', now - 15 * DAY);
    writeSession(four, 's5', now - 2 * DAY);
    const file = path.join(rest, 'opencode.db');
    const reply = (id, days, claudeSession) => ({ id, chat: `ses_${id}`, at: now - days * DAY, windows: unified({ seven: [0.5, now] }), claudeSession });
    writeOpenCodeDatabase(file, {
      replies: [reply('r1', 1 / 24, 's1'), reply('r2', 20, 's2'), reply('r3', 21, 's2'), reply('r4', 40, 's3'), reply('r5', 15, 's4'), reply('r6', 30, 's1')],
    });
    const newest = readNewest({ file, home: rest, now, folders: folders.map((real) => ({ real })), wanted: [three, four, two] });
    assert.deepEqual([...newest].map(([folder, { at }]) => [path.basename(folder), (now - at) / DAY]), [['two', 20], ['three', 40]]);
  });

  it('asks OpenCode\'s storage when the accounts share their session files', () => {
    const shared = path.join(home, 'shared');
    const [one, two] = [path.join(shared, '.claude'), path.join(shared, '.claude-2')];
    ['one', 'two', 'both'].forEach((session, index) => writeSession(one, session, now - (3 - index) * HOUR));
    fs.mkdirSync(two);
    fs.symlinkSync(path.join(one, 'projects'), path.join(two, 'projects'));
    const file = path.join(shared, 'opencode.db');
    const windows = unified({ seven: [0.5, now + HOUR] });
    writeOpenCodeDatabase(file, {
      storage: {
        'sessions/ses_a': { claudeSessionID: 'one' },
        [`sessions/ses_a:${two}`]: { claudeSessionID: 'two' },
        // A chat that changed accounts during a tool call is filed under both.
        'sessions/ses_b': { claudeSessionID: 'both' },
        [`sessions/ses_b:${two}`]: { claudeSessionID: 'both' },
      },
      replies: [
        { id: 'r1', chat: 'ses_a', at: now - 3 * HOUR, windows, claudeSession: 'one' },
        { id: 'r2', chat: 'ses_a', at: now - 2 * HOUR, windows, claudeSession: 'two' },
        { id: 'r3', chat: 'ses_b', at: now - HOUR, windows, claudeSession: 'both' },
      ],
    });
    const newest = readNewest({ file, home: shared, now, folders: [{ real: one }, { real: two }], wanted: [one, two] });
    assert.deepEqual([...newest].map(([folder, { at }]) => [folder, at]), [[two, now - 2 * HOUR], [one, now - 3 * HOUR]]);
  });

  it('reports a database it cannot read', () => {
    assert.equal(readNewest({ file: path.join(home, 'missing.db'), home, now, folders: both(), wanted: [max] }), null);
    const empty = path.join(home, 'empty.db');
    fs.writeFileSync(empty, '');
    assert.equal(readNewest({ file: empty, home, now, folders: both(), wanted: [max] }), null);
  });
});

describe('activeAccount', () => {
  const switchTo = (folder, pid = process.pid) => {
    fs.mkdirSync(path.dirname(switcherFile(home)), { recursive: true });
    fs.writeFileSync(switcherFile(home), JSON.stringify({ accounts: [pro, max], folder, choiceAt: 0, pid }));
  };
  afterEach(() => fs.rmSync(switcherFile(home), { force: true }));

  it('is the one that worked last, when the config still has it under that name', () => {
    writeConfig(['~/.claude', '~/.claude-2b']);
    assert.equal(activeAccount({ home, database }), '~/.claude-2');
    // OpenCode compares the names, so another one for the same folder starts it on the first.
    writeConfig(['~/.claude', '~/.claude-2']);
    assert.equal(activeAccount({ home, database }), '~/.claude');
  });

  it('is the one Claude-Konto has set, as long as that runs', () => {
    writeConfig(['~/.claude', '~/.claude-2']);
    switchTo(max);
    assert.equal(activeAccount({ home, database }), '~/.claude-2');
    assert.equal(activeAccount({ home, database: path.join(home, 'missing.db') }), '~/.claude-2');
    const { pid } = spawnSync(process.execPath, ['--version']);
    switchTo(max, pid);
    assert.equal(activeAccount({ home, database }), '~/.claude');
  });

  it('stays unknown without a database, and with a single account', () => {
    writeConfig(['~/.claude', '~/.claude-2']);
    assert.equal(activeAccount({ home, database: path.join(home, 'missing.db') }), null);
    writeConfig(['~/.claude']);
    assert.equal(activeAccount({ home, database }), null);
  });
});

describe('claudeAgentAccounts', () => {
  const names = { '~/.claude': 'Pro', '~/.claude-2': 'Max' };

  it('names OpenChamber\'s account and reads the others', () => {
    writeConfig(['~/.claude', '~/.claude-2b']);
    const accounts = claudeAgentAccounts({ home, now, names, database });
    assert.deepEqual(accounts.own, { key: '~/.claude', name: 'Claude Pro', reading: null });
    assert.equal(accounts.readings.length, 1);
    const [reading] = accounts.readings;
    assert.equal(reading.id, 'claude-agent:claude-2');
    assert.equal(reading.accountKey, '~/.claude-2');
    assert.equal(reading.name, 'Claude Max');
    assert.equal(reading.short, true);
    assert.equal(reading.passive, true);
    assert.equal(reading.restingSince, now - 2 * HOUR);
    assert.equal(reading.failure, null);
    assert.deepEqual(Object.keys(reading.result.usage.windows), ['5h', '7d']);
    assert.equal(Math.round(reading.result.usage.windows['5h'].usedPercent), 40);
  });

  it('reads OpenChamber\'s account the same way when asked to, as the provider it is', () => {
    writeConfig(['~/.claude', '~/.claude-2b']);
    const { own, readings: [other] } = claudeAgentAccounts({ home, now, names, ownToo: true, database });
    const { result, ...reading } = own.reading;
    assert.deepEqual(reading, {
      id: 'claude', accountKey: '~/.claude', name: 'Claude Pro', sampledAt: now, failure: null, short: true, restingSince: now - 30 * 60 * 1000, passive: true, signIn: null,
    });
    assert.equal(result.usage.windows['7d'].usedPercent, 90);
    assert.deepEqual([other.id, other.restingSince], ['claude-agent:claude-2', now - 2 * HOUR]);
  });

  it('knows an account by its last reply also after a long rest', () => {
    writeConfig(['~/.claude', '~/.claude-2']);
    const [reading] = claudeAgentAccounts({ home, now: now + 20 * DAY, names, database }).readings;
    assert.equal(reading.restingSince, now - 2 * HOUR);
    assert.deepEqual(reading.result.usage.windows, {
      '5h': { usedPercent: 0, windowSeconds: 18000, resetAt: null, idle: true },
      '7d': { usedPercent: 0, windowSeconds: 604800, resetAt: now + 26 * DAY, idle: true },
    });
  });

  it('keeps the last reply of an account while its next request runs', (t) => {
    writeConfig(['~/.claude', '~/.claude-2']);
    const later = now + 20 * DAY;
    const read = (known) => claudeAgentAccounts({ home, now: later, names, database, known }).readings[0];
    const known = new Map();
    const before = read(known);
    // Its session grows from the start, but the reply with the limits comes at the end.
    writeSession(max, 'next', later);
    t.after(() => fs.rmSync(path.join(max, 'projects', '-home-me-project', 'next.jsonl')));
    assert.equal(before.restingSince, now - 2 * HOUR);
    assert.deepEqual(read(known), before);
    assert.equal(read(new Map()).failure.code, 'unused');
  });

  it('says how to sign in an account whose login may have run out unnoticed', (t) => {
    const other = path.join(home, 'long-rest');
    const COMMAND = 'CLAUDE_CONFIG_DIR="$HOME/.claude-2" claude auth login';
    const second = path.join(other, '.claude-2');
    const login = path.join(second, '.credentials.json');
    const files = [path.join(other, 'opencode.json')];
    fs.mkdirSync(path.join(other, '.claude'), { recursive: true });
    fs.writeFileSync(files[0], JSON.stringify({ providers: { 'claude-agent': { settings: { configDir: ['~/.claude', '~/.claude-2'] } } } }));
    writeSession(second, 's1', now - DAY);
    writeOpenCodeDatabase(path.join(other, 'opencode.db'), { replies: [{ id: 'r1', chat: 'ses_1', at: now - DAY, windows: unified({ seven: [0.5, now + DAY] }), claudeSession: 's1' }] });
    t.after(() => fs.rmSync(other, { recursive: true }));
    const signIn = (at, more = {}) => claudeAgentAccounts({ home: other, now: at, files, database: path.join(other, 'opencode.db'), ...more }).readings[0].signIn;
    const loginAt = (at) => {
      fs.writeFileSync(login, 'nobody reads this');
      fs.utimesSync(login, at / 1000, at / 1000);
    };
    // Eight days without a reply, also where the login is kept elsewhere.
    assert.deepEqual([signIn(now + 6.9 * DAY), signIn(now + 7.1 * DAY)], [null, COMMAND]);
    loginAt(now - DAY);
    assert.deepEqual([signIn(now + 6.9 * DAY), signIn(now + 7.1 * DAY)], [null, COMMAND]);
    // Signed in since: a new login and no session after it. That does not last for ever either.
    const later = now + 20 * DAY;
    loginAt(later - 9 * DAY);
    assert.equal(signIn(later), COMMAND);
    loginAt(later - HOUR);
    assert.equal(signIn(later), null);
    // Claude Code empties a login that has run out, and then writes that into the session.
    writeSession(second, 's2', later - HOUR + 300);
    assert.equal(signIn(later), COMMAND);
    // An unreadable database says nothing about any login.
    assert.equal(signIn(later, { database: path.join(other, 'missing.db') }), null);
  });

  it('says so for an account that has never replied, unless it was signed in lately, and for OpenChamber\'s own one at once', (t) => {
    writeConfig(['~/.claude', '~/.claude-3']);
    const third = path.join(home, '.claude-3');
    fs.mkdirSync(third);
    t.after(() => fs.rmSync(third, { recursive: true }));
    const read = (more) => claudeAgentAccounts({ home, now, database, ownToo: true, ...more });
    assert.deepEqual([read().own.reading.signIn, read().readings[0].signIn], [null, 'CLAUDE_CONFIG_DIR="$HOME/.claude-3" claude auth login']);
    fs.writeFileSync(path.join(third, '.credentials.json'), 'nobody reads this');
    fs.utimesSync(path.join(third, '.credentials.json'), now / 1000, now / 1000);
    assert.deepEqual([read({ signedOut: true }).own.reading.signIn, read().readings[0].signIn], ['claude auth login', null]);
  });

  it('signs in the right folder, on Windows in PowerShell', () => {
    assert.equal(signInCommand('~/.claude'), 'claude auth login');
    assert.equal(signInCommand('/work/claude', 'darwin'), 'CLAUDE_CONFIG_DIR="/work/claude" claude auth login');
    assert.equal(signInCommand('~/.claude-2', 'win32'), '$env:CLAUDE_CONFIG_DIR = "$HOME/.claude-2"; claude auth login');
  });

  it('names an account by its folder without a name of its own', () => {
    writeConfig(['~/.claude', '~/.claude-2']);
    const accounts = claudeAgentAccounts({ home, now, database });
    assert.equal(accounts.own.name, 'Claude');
    assert.equal(accounts.readings[0].name, 'Claude (~/.claude-2)');
  });

  it('says what is missing instead of values', (t) => {
    writeConfig(['~/.claude', '~/.claude-2', '~/.claude-3']);
    fs.mkdirSync(path.join(home, '.claude-3'));
    t.after(() => fs.rmSync(path.join(home, '.claude-3'), { recursive: true }));
    const { readings } = claudeAgentAccounts({ home, now, database });
    assert.deepEqual(readings.map(({ failure }) => failure), [null, { code: 'unused', detail: null }]);
    const broken = claudeAgentAccounts({ home, now, database: path.join(home, 'missing.db') });
    for (const { failure, result } of broken.readings) assert.deepEqual([failure, result], [{ code: 'database', detail: null }, null]);
  });

  it('stays out of the way with a single account', () => {
    writeConfig(['~/.claude']);
    assert.equal(claudeAgentAccounts({ home, now, database }), null);
    assert.deepEqual(listAccounts(home, names), []);
  });

  it('lists the accounts with their names for the settings page', () => {
    writeConfig(['~/.claude', '~/.claude-2b']);
    assert.deepEqual(listAccounts(home, { '~/.claude-2': 'Max' }), [{ key: '~/.claude', name: '' }, { key: '~/.claude-2', name: 'Max' }]);
  });
});
