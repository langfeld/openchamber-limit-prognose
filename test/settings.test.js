import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BAR_HEIGHTS, DEFAULT_SETTINGS, INTERVALS, normalizeSettings } from '../service/settings.js';

describe('normalizeSettings', () => {
  it('starts from the defaults: the Context meter\'s 4px, ten minutes, day marks, the Usage choice, every account and limit visible', () => {
    assert.deepEqual(normalizeSettings(null), { barHeight: 4, interval: 10, dayMarks: true, recordHistory: true, providers: null, accountNames: {}, hiddenAccounts: [], hiddenModels: [] });
    assert.deepEqual(normalizeSettings('nonsense'), normalizeSettings(undefined));
    assert.deepEqual(normalizeSettings([]), { ...DEFAULT_SETTINGS });
  });

  it('keeps allowed values and replaces the others with defaults', () => {
    assert.deepEqual(
      normalizeSettings({ barHeight: 6, interval: 30, dayMarks: false, recordHistory: false, providers: ['claude'], accountNames: { '~/.claude': 'Pro' } }),
      { barHeight: 6, interval: 30, dayMarks: false, recordHistory: false, providers: ['claude'], accountNames: { '~/.claude': 'Pro' }, hiddenAccounts: [], hiddenModels: [] },
    );
    assert.deepEqual(
      normalizeSettings({ barHeight: '4', interval: 1, dayMarks: 'off', recordHistory: 'false', providers: 'claude', accountNames: ['Pro'], hiddenAccounts: 'all', hiddenModels: 'Fable' }),
      DEFAULT_SETTINGS,
    );
  });

  it('drops the text size of version 1.1, which now follows OpenChamber', () => {
    assert.deepEqual(
      normalizeSettings({ textSize: 110, barHeight: 4, interval: 10, dayMarks: true, providers: null }),
      DEFAULT_SETTINGS,
    );
  });

  it('cleans the names of Claude Agent accounts', () => {
    const { accountNames } = normalizeSettings({
      accountNames: {
        '~/.claude': '  Pro ',
        '/opt/claude': 'Arbeit',
        '~/.claude-2': 'x'.repeat(60),
        '~/.claude-3': '   ',
        'relative/path': 'Nein',
        '~/.claude-4': 7,
      },
    });
    assert.deepEqual(accountNames, { '~/.claude': 'Pro', '/opt/claude': 'Arbeit', '~/.claude-2': 'x'.repeat(40) });
    const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`~/.claude-${i}`, `K${i}`]));
    assert.equal(Object.keys(normalizeSettings({ accountNames: many }).accountNames).length, 16);
  });

  it('keeps only distinct account folders in the hidden list', () => {
    const hiddenAccounts = ['~/.claude-2', 'Max', '~/.claude-2', 7, null, '/opt/claude', '~/bad\0path'];
    assert.deepEqual(normalizeSettings({ hiddenAccounts }).hiddenAccounts, ['~/.claude-2', '/opt/claude']);
  });

  it('keeps only distinct limits of single models in the hidden list, whatever the model is called', () => {
    const hiddenModels = ['claude/Fable', 'Fable', 'claude/Fable', 'google/gemini/pro', 'claude/', '/Fable', 7, 'claude/bad\0name'];
    assert.deepEqual(normalizeSettings({ hiddenModels }).hiddenModels, ['claude/Fable', 'google/gemini/pro']);
  });

  it('cleans the provider list', () => {
    assert.deepEqual(normalizeSettings({ providers: ['claude', 'claude', 'Codex', '../x', 'opencode-go', 7] }).providers, ['claude', 'opencode-go']);
    assert.deepEqual(normalizeSettings({ providers: [] }).providers, []);
  });

  it('offers what the panel can show', () => {
    for (const list of [BAR_HEIGHTS, INTERVALS]) assert.deepEqual([...list].sort((a, b) => a - b), list);
    assert.ok(BAR_HEIGHTS.includes(DEFAULT_SETTINGS.barHeight));
    assert.ok(INTERVALS.includes(DEFAULT_SETTINGS.interval));
  });
});
