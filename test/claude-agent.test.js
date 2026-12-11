import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import {
  accountKey, claudeAgentAccounts, listAccounts, parseJsonc, readAccounts, readFolders, toUsageWindows,
} from '../service/claude-agent.js';
import { unified, writeOpenCodeDatabase } from './opencode-db.js';

const HOUR = 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 11, 10, 0);

let home;
let ultra;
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
  ultra = path.join(home, '.claude');
  max = path.join(home, '.claude-2');
  alias = path.join(home, '.claude-2b');
  fs.mkdirSync(ultra);
  fs.mkdirSync(max);
  fs.symlinkSync(max, alias);
  fs.mkdirSync(path.join(home, '.config', 'opencode'), { recursive: true });
  database = path.join(home, 'opencode.db');
  // A chat on Ultra, one on Max (under the alias), one that moved from Ultra to Max, one the storage does not know.
  writeOpenCodeDatabase(database, {
    storage: {
      'last-account': alias,
      'accounts/ses_ultra': ultra,
      'sessions/ses_ultra': { claudeSessionID: 'claude-u' },
      'accounts/ses_max': alias,
      [`sessions/ses_max:${alias}`]: { claudeSessionID: 'claude-m' },
      'accounts/ses_moved': max,
      'sessions/ses_moved': { claudeSessionID: 'claude-moved-u' },
      [`sessions/ses_moved:${max}`]: { claudeSessionID: 'claude-moved-m' },
    },
    replies: [
      { id: 'r1', chat: 'ses_ultra', at: now - HOUR, windows: unified({ seven: [0.5, now + 2 * 24 * HOUR] }) },
      { id: 'r2', chat: 'ses_max', at: now - 3 * HOUR, windows: unified({ five: [0.2, now + HOUR], seven: [0.1, now + 5 * 24 * HOUR] }) },
      // Newer than r2, in a chat that moved: its Claude session tells it was Ultra's.
      { id: 'r3', chat: 'ses_moved', at: now - 30 * 60 * 1000, windows: unified({ seven: [0.9, now + 2 * 24 * HOUR] }), claudeSession: 'claude-moved-u' },
      { id: 'r4', chat: 'ses_moved', at: now - 2 * HOUR, windows: unified({ five: [0.4, now + 2 * HOUR], seven: [0.3, now + 5 * 24 * HOUR] }), claudeSession: 'claude-moved-m' },
      { id: 'r5', chat: 'ses_unknown', at: now - 10 * 60 * 1000, windows: unified({ seven: [0.7, now + 2 * 24 * HOUR] }) },
      { id: 'r6', chat: 'ses_max', at: now - 5 * 60 * 1000, windows: unified({ seven: [0.99, now + HOUR] }), provider: 'anthropic' },
      { id: 'r7', chat: 'ses_max', at: now - 9 * 24 * HOUR, windows: unified({ seven: [0.8, now - 2 * 24 * HOUR] }) },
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
    assert.deepEqual(readFolders(home), [{ real: ultra, key: '~/.claude' }, { real: max, key: '~/.claude-2' }]);
  });

  it('takes a single folder, and nothing without a list', () => {
    writeConfig('~/.claude-2');
    assert.deepEqual(readFolders(home), [{ real: max, key: '~/.claude-2' }]);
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

  it('leaves out windows it does not know and keeps a missing share unknown', () => {
    const windows = toUsageWindows({ seven_day_overage_included: { utilization: 0.1 }, seven_day: { resetsAt: Math.floor((now + HOUR) / 1000) } }, now);
    assert.deepEqual(windows, { '7d': { usedPercent: null, windowSeconds: 604800, resetAt: Math.floor((now + HOUR) / 1000) * 1000 } });
  });
});

describe('readAccounts', () => {
  it('finds each account\'s newest reply, also in a chat that moved, and where new chats start', async () => {
    const { newest, last, error } = await readAccounts({ file: database, home, now, wanted: [max] });
    assert.equal(error, undefined);
    assert.equal(last, max);
    // r3 is newer but was Ultra's; r6 is not Claude Agent's; r7 is too old.
    assert.equal(newest.get(max).at, now - 2 * HOUR);
    assert.equal(newest.get(max).windows.five_hour.utilization, 0.4);
  });

  it('counts replies the storage does not know for the plain folder', async () => {
    const { newest } = await readAccounts({ file: database, home, now, wanted: [ultra, max] });
    assert.equal(newest.get(ultra).at, now - 10 * 60 * 1000);
  });

  it('reports a database it cannot read', async () => {
    assert.deepEqual(await readAccounts({ file: path.join(home, 'missing.db'), home, now }), { error: 'database' });
    const empty = path.join(home, 'empty.db');
    fs.writeFileSync(empty, '');
    assert.deepEqual(await readAccounts({ file: empty, home, now }), { error: 'database' });
  });
});

describe('claudeAgentAccounts', () => {
  const names = { '~/.claude': 'Ultra', '~/.claude-2': 'Max' };

  it('names OpenChamber\'s account and reads the others, the one new chats start on marked', async () => {
    writeConfig(['~/.claude', '~/.claude-2b']);
    const accounts = await claudeAgentAccounts({ home, now, names, database });
    assert.deepEqual(accounts.own, { key: '~/.claude', name: 'Claude Ultra', active: false });
    assert.equal(accounts.readings.length, 1);
    const [reading] = accounts.readings;
    assert.equal(reading.id, 'claude-agent:claude-2');
    assert.equal(reading.accountKey, '~/.claude-2');
    assert.equal(reading.name, 'Claude Max');
    assert.equal(reading.active, true);
    assert.equal(reading.short, true);
    assert.equal(reading.passive, true);
    assert.equal(reading.restingSince, now - 2 * HOUR);
    assert.equal(reading.failure, null);
    assert.deepEqual(Object.keys(reading.result.usage.windows), ['5h', '7d']);
    assert.equal(Math.round(reading.result.usage.windows['5h'].usedPercent), 40);
  });

  it('names an account by its folder without a name of its own', async () => {
    writeConfig(['~/.claude', '~/.claude-2']);
    const accounts = await claudeAgentAccounts({ home, now, database });
    assert.equal(accounts.own.name, 'Claude');
    assert.equal(accounts.readings[0].name, 'Claude (~/.claude-2)');
  });

  it('says what is missing instead of values', async () => {
    writeConfig(['~/.claude', '~/.claude-2']);
    const broken = await claudeAgentAccounts({ home, now, database: path.join(home, 'missing.db') });
    assert.deepEqual(broken.readings[0].failure, { code: 'database', detail: null });
    assert.equal(broken.readings[0].result, null);
    assert.equal(broken.own.active, false);
    // A week later nothing of Max is recent enough.
    const later = await claudeAgentAccounts({ home, now: now + 9 * 24 * HOUR, database });
    assert.deepEqual(later.readings[0].failure, { code: 'unused', detail: null });
  });

  it('stays out of the way with a single account', async () => {
    writeConfig(['~/.claude']);
    assert.equal(await claudeAgentAccounts({ home, now, database }), null);
    assert.deepEqual(listAccounts(home, names), []);
  });

  it('lists the accounts with their names for the settings page', () => {
    writeConfig(['~/.claude', '~/.claude-2b']);
    assert.deepEqual(listAccounts(home, { '~/.claude-2': 'Max' }), [{ key: '~/.claude', name: '' }, { key: '~/.claude-2', name: 'Max' }]);
  });
});
