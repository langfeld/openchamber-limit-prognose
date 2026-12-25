// A stand-in for OpenCode's database with the tables and columns the extension
// reads, and the claude-agent plugin's storage keys as OpenCode writes them.

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PLUGIN = 'opencode.provider.claude-agent';
export const STORAGE_PREFIX = `plugin:${[...PLUGIN].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('')}:`;

/** Limits as a reply carries them: shares as fractions, resets in seconds. */
export const unified = ({ five, seven }) => ({
  ...(five ? { five_hour: { utilization: five[0], resetsAt: Math.floor(five[1] / 1000), status: 'allowed' } } : {}),
  ...(seven ? { seven_day: { utilization: seven[0], resetsAt: Math.floor(seven[1] / 1000), status: 'allowed' } } : {}),
});

/** Claude Code's file for a session, in the folder of the account it ran on, last written at `at`. */
export const writeSession = (folder, session, at) => {
  const project = path.join(folder, 'projects', '-home-me-project');
  const file = path.join(project, `${session}.jsonl`);
  fs.mkdirSync(project, { recursive: true });
  fs.writeFileSync(file, '');
  fs.utimesSync(file, at / 1000, at / 1000);
};

/**
 * `storage` maps the plugin's keys (`last-account`, `accounts/<chat>`,
 * `sessions/<chat>[:<folder>]`) to their values; each reply is
 * `{ id, chat, at, windows, claudeSession?, provider? }`.
 */
export const writeOpenCodeDatabase = (file, { storage = {}, replies = [] } = {}) => {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, time_created INTEGER, time_updated INTEGER);
    CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, type TEXT NOT NULL, seq INTEGER,
      time_created INTEGER NOT NULL, time_updated INTEGER, data TEXT NOT NULL);
    CREATE INDEX session_message_time_created_idx ON session_message (time_created);
    CREATE TABLE session_part (message_id TEXT NOT NULL, session_id TEXT NOT NULL, ordinal INTEGER NOT NULL, type TEXT,
      call_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT NOT NULL, PRIMARY KEY (message_id, ordinal));
  `);
  const kv = db.prepare('INSERT INTO kv (key, value, time_created, time_updated) VALUES (?, ?, 0, 0)');
  for (const [key, value] of Object.entries(storage)) kv.run(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
  // Another plugin's entry with the same name must not count.
  kv.run('plugin:0078:last-account', JSON.stringify('/elsewhere'));
  const message = db.prepare(`INSERT INTO session_message (id, session_id, type, seq, time_created, time_updated, data)
    VALUES (?, ?, 'assistant', 0, ?, ?, ?)`);
  const part = db.prepare(`INSERT INTO session_part (message_id, session_id, ordinal, type, data) VALUES (?, ?, 0, 'text', ?)`);
  for (const { id, chat, at, windows, claudeSession, provider = 'claude-agent' } of replies) {
    message.run(id, chat, at, at, JSON.stringify({
      time: { created: at },
      agent: 'build',
      model: { id: 'opus', providerID: provider },
      content: [],
      native: { rateLimit: { status: 'allowed', unifiedWindows: windows } },
    }));
    if (claudeSession) part.run(id, chat, JSON.stringify({ type: 'text', text: '…', native: { sessionID: claudeSession, messageID: `${id}-claude` } }));
  }
  db.close();
};
