import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildForecast, FIVE_HOURS_MS, forecastWindow, MIN_ELAPSED_MS, minElapsedFor, shortWindowLength, WEEK_MS, weeklyWindowLength, windowAt,
} from '../service/forecast.js';

const HOUR = 60 * 60 * 1000;
const now = Date.UTC(2026, 10, 5, 11, 36);
/** A window whose reset lies `elapsedHours` after the week began. */
const weekly = (usedPercent, elapsedHours) => ({ usedPercent, windowSeconds: 604800, resetAt: now + WEEK_MS - elapsedHours * HOUR });

describe('weeklyWindowLength', () => {
  it('takes the duration when there is one, with an hour of leeway', () => {
    assert.equal(weeklyWindowLength('7d', { windowSeconds: 604800 }), WEEK_MS);
    assert.equal(weeklyWindowLength('weekly', { windowSeconds: 604799 }), WEEK_MS - 1000);
    assert.equal(weeklyWindowLength('weekly', { windowSeconds: 604800 + 3600 }), WEEK_MS + HOUR);
    assert.equal(weeklyWindowLength('weekly', { windowSeconds: 604800 - 3601 }), null);
    assert.equal(weeklyWindowLength('5h', { windowSeconds: 18000 }), null);
    assert.equal(weeklyWindowLength('weekly', { windowSeconds: 18000 }), null);
  });

  it('falls back to the label without a duration, as OpenCode Go reports it', () => {
    assert.equal(weeklyWindowLength('weekly', { windowSeconds: null }), WEEK_MS);
    assert.equal(weeklyWindowLength('7d', {}), WEEK_MS);
    assert.equal(weeklyWindowLength('monthly', { windowSeconds: null }), null);
    assert.equal(weeklyWindowLength('credits_balance', {}), null);
  });
});

describe('forecastWindow', () => {
  it('projects the average pace since the reset to the next reset', () => {
    const result = forecastWindow(weekly(25, 84), now);
    assert.equal(result.status, 'ok');
    assert.equal(result.elapsedPercent, 50);
    assert.equal(result.projectedPercent, 50);
    assert.equal(result.exhaustAt, null);
  });

  it('calls a projection from 85% tight', () => {
    assert.equal(forecastWindow(weekly(42.5, 84), now).status, 'tight');
    assert.equal(forecastWindow(weekly(42, 84), now).status, 'ok');
    assert.equal(forecastWindow(weekly(50, 84), now).status, 'tight');
  });

  it('decides on the whole percent it shows', () => {
    // 100.4% shows as 100%: tight, not running out.
    assert.equal(forecastWindow(weekly(50.2, 84), now).status, 'tight');
    assert.equal(forecastWindow(weekly(50.3, 84), now).status, 'over');
    // 84.6% shows as 85%.
    assert.equal(forecastWindow(weekly(42.3, 84), now).status, 'tight');
  });

  it('says when the limit runs out ahead of the reset', () => {
    const result = forecastWindow(weekly(60, 84), now);
    assert.equal(result.status, 'over');
    assert.equal(result.projectedPercent, 120);
    // 60% in 84 hours leaves 40% for 56 hours.
    assert.equal(result.exhaustAt, now + 56 * HOUR);
    assert.ok(result.exhaustAt < result.resetAt);
  });

  it('counts with the length the provider reports', () => {
    const window = { usedPercent: 50, windowSeconds: 604800 - 3600, resetAt: now + (WEEK_MS - HOUR) / 2 };
    const result = forecastWindow(window, now, WEEK_MS - HOUR);
    assert.equal(result.elapsedPercent, 50);
    assert.equal(result.projectedPercent, 100);
    // The day marks divide the same length.
    assert.equal(result.windowMs, WEEK_MS - HOUR);
    assert.equal(forecastWindow(weekly(10, 30), now).windowMs, WEEK_MS);
  });

  it('gives no projection during the first day', () => {
    const result = forecastWindow(weekly(10, 6), now);
    assert.equal(result.status, 'early');
    assert.equal(result.projectedPercent, null);
    assert.equal(result.forecastFrom, now + 18 * HOUR);
    assert.equal(result.forecastFrom, result.resetAt - WEEK_MS + MIN_ELAPSED_MS);
  });

  it('projects from exactly one day on', () => {
    assert.equal(forecastWindow(weekly(1, 24), now).status, 'ok');
    assert.equal(forecastWindow(weekly(1, 24), now).projectedPercent, 7);
  });

  it('reports a used-up limit as exhausted, also early or without a reset time', () => {
    const usedUp = forecastWindow(weekly(100, 120), now);
    assert.equal(usedUp.status, 'exhausted');
    // The mark stays on a used-up bar and shows how far the week has run.
    assert.equal(usedUp.elapsedPercent, (120 / 168) * 100);
    assert.equal(forecastWindow(weekly(100, 3), now).status, 'exhausted');
    const noReset = forecastWindow({ usedPercent: 100, resetAt: null }, now);
    assert.equal(noReset.status, 'exhausted');
    assert.equal(noReset.elapsedPercent, null);
  });

  it('projects nothing from no use', () => {
    const result = forecastWindow(weekly(0, 100), now);
    assert.equal(result.status, 'ok');
    assert.equal(result.projectedPercent, 0);
  });

  it('marks a reading from before its reset', () => {
    assert.equal(forecastWindow({ usedPercent: 40, resetAt: now - HOUR }, now).status, 'reset');
    assert.equal(forecastWindow({ usedPercent: 100, resetAt: now - HOUR }, now).status, 'reset');
  });

  it('cannot forecast without a share or a reset time', () => {
    assert.equal(forecastWindow({ usedPercent: null, resetAt: now + HOUR }, now).status, 'unknown');
    assert.equal(forecastWindow({ usedPercent: 40, resetAt: null }, now).status, 'unknown');
  });
});

describe('buildForecast', () => {
  const claude = {
    providerId: 'claude',
    providerName: 'Claude',
    ok: true,
    configured: true,
    usage: {
      windows: { '5h': { usedPercent: 30, windowSeconds: 18000, resetAt: now + HOUR }, '7d': weekly(25, 84) },
      models: {
        Fable: { windows: { '7d': weekly(60, 84) } },
        Opus: { windows: { '7d': weekly(10, 84) } },
      },
    },
  };
  const fresh = (result) => ({ id: result.providerId, name: result.providerName, result, sampledAt: now, failure: null });

  it('keeps only weekly windows and the models the user picked', () => {
    const { providers, fetchedAt } = buildForecast({ readings: [fresh(claude)], selectedModels: { claude: ['Fable'] }, now });
    assert.equal(fetchedAt, now);
    assert.deepEqual(providers.map((provider) => provider.id), ['claude']);
    assert.deepEqual(providers[0].windows.map((window) => window.key), ['window-7d', 'model-Fable-7d']);
    assert.equal(providers[0].windows[1].model, 'Fable');
    assert.equal(providers[0].windows[1].status, 'over');
    assert.equal(providers[0].stale, null);
    assert.equal(providers[0].sampledAt, now);
  });

  it('shows every model when none is picked', () => {
    const { providers } = buildForecast({ readings: [fresh(claude)], now });
    assert.deepEqual(providers[0].windows.map((window) => window.key), ['window-7d', 'model-Fable-7d', 'model-Opus-7d']);
  });

  it('leaves out providers without a weekly window, also when their latest read failed', () => {
    const copilot = { providerId: 'github-copilot', providerName: 'GitHub Copilot', ok: true, configured: true, usage: { windows: { monthly: { usedPercent: 5, windowSeconds: null, resetAt: now + HOUR } } } };
    const failing = { ...fresh(copilot), failure: { code: 'timeout', detail: null } };
    const { providers } = buildForecast({ readings: [fresh(copilot), failing, fresh(claude)], now });
    assert.deepEqual(providers.map((provider) => provider.id), ['claude']);
  });

  it('moves the marks after a failed read but keeps the pace of the last good reading', () => {
    const earlier = now - 2 * HOUR;
    const reading = { id: 'claude', name: 'Claude', result: claude, sampledAt: earlier, failure: { code: 'timeout', detail: null } };
    const { providers } = buildForecast({ readings: [reading], selectedModels: { claude: ['Fable'] }, now });
    assert.deepEqual(providers[0].stale, { code: 'timeout', detail: null });
    assert.equal(providers[0].sampledAt, earlier);
    const [account, model] = providers[0].windows;
    assert.equal(account.elapsedPercent, 50);
    assert.equal(model.elapsedPercent, 50);
    assert.equal(Math.round(account.projectedPercent), 51);
    assert.equal(Math.round(model.projectedPercent), 123);
    assert.equal(model.exhaustAt, earlier + (40 * 82 * HOUR) / 60);
  });

  it('keeps the error of a provider that was never read', () => {
    const never = { id: 'codex', name: 'Codex', result: null, sampledAt: null, failure: { code: 'provider', detail: 'Request failed (429)' } };
    const { providers } = buildForecast({ readings: [fresh(claude), never], now });
    assert.deepEqual(providers.map((provider) => [provider.id, provider.name, provider.error]), [
      ['claude', 'Claude', null],
      ['codex', 'Codex', { code: 'provider', detail: 'Request failed (429)' }],
    ]);
  });

  it('shows the five-hour window only where a reading asks for it', () => {
    const { providers } = buildForecast({ readings: [fresh(claude), { ...fresh(claude), id: 'claude-agent:claude-2', short: true }], selectedModels: { claude: [], 'claude-agent:claude-2': ['Fable'] }, now });
    assert.equal(providers[0].windows[0].key, 'window-7d');
    assert.deepEqual(providers[1].windows.map((window) => window.key), ['window-5h', 'window-7d', 'model-Fable-7d']);
    assert.equal(providers[1].windows[0].windowMs, FIVE_HOURS_MS);
  });

  it('takes a Claude Agent account\'s name and age, and how to sign it in', () => {
    const own = { ...fresh(claude), displayName: 'Claude Pro' };
    const other = { ...fresh(claude), id: 'claude-agent:claude-2', displayName: 'Claude Max', passive: true, restingSince: now - HOUR, signIn: 'claude auth login', short: true };
    const { providers } = buildForecast({ readings: [own, other, fresh(claude)], now });
    assert.deepEqual(providers.map((provider) => [provider.name, provider.passive, provider.restingSince, provider.signIn]), [
      ['Claude Pro', false, null, null],
      ['Claude Max', true, now - HOUR, 'claude auth login'],
      ['Claude', false, null, null],
    ]);
  });

  it('shows a five-hour window that has not begun as free', () => {
    const notBegun = { ...claude, usage: { windows: { '5h': { usedPercent: 0, windowSeconds: 18000, resetAt: null }, '7d': weekly(25, 84) } } };
    const { providers } = buildForecast({ readings: [{ ...fresh(notBegun), short: true }], now });
    assert.deepEqual(providers[0].windows.map((window) => [window.key, window.status]), [['window-5h', 'idle'], ['window-7d', 'ok']]);
    // A share without a reset time says nothing about when the window began.
    const odd = { ...claude, usage: { windows: { '5h': { usedPercent: 30, windowSeconds: 18000, resetAt: null } } } };
    assert.equal(buildForecast({ readings: [{ ...fresh(odd), short: true }], now }).providers[0].windows[0].status, 'unknown');
    // Weekly windows keep their own rules.
    const week = { ...claude, usage: { windows: { '7d': { usedPercent: 0, windowSeconds: 604800, resetAt: null } } } };
    assert.equal(buildForecast({ readings: [fresh(week)], now }).providers[0].windows[0].status, 'unknown');
  });
});

describe('five-hour windows', () => {
  const five = (usedPercent, elapsedMinutes) => ({ usedPercent, windowSeconds: 18000, resetAt: now + FIVE_HOURS_MS - elapsedMinutes * 60 * 1000 });

  it('knows a five-hour window by its length or label', () => {
    assert.equal(shortWindowLength('5h', { windowSeconds: 18000 }), FIVE_HOURS_MS);
    assert.equal(shortWindowLength('5h', {}), FIVE_HOURS_MS);
    assert.equal(shortWindowLength('7d', { windowSeconds: 604800 }), null);
    assert.equal(shortWindowLength('session', { windowSeconds: 3600 }), null);
  });

  it('projects after the window\'s first seventh, as a week after its first day', () => {
    assert.equal(minElapsedFor(WEEK_MS), MIN_ELAPSED_MS);
    assert.equal(minElapsedFor(FIVE_HOURS_MS), FIVE_HOURS_MS / 7);
    const early = forecastWindow(five(10, 30), now, FIVE_HOURS_MS);
    assert.equal(early.status, 'early');
    assert.equal(early.forecastFrom, early.resetAt - FIVE_HOURS_MS + FIVE_HOURS_MS / 7);
    const half = forecastWindow(five(30, 150), now, FIVE_HOURS_MS);
    assert.equal(half.status, 'ok');
    assert.equal(half.projectedPercent, 60);
    const over = forecastWindow(five(60, 150), now, FIVE_HOURS_MS);
    assert.equal(over.status, 'over');
    // 60% in 150 minutes leaves 40% for 100 minutes.
    assert.equal(over.exhaustAt, now + 100 * 60 * 1000);
  });

  it('shows a window that reset since the account\'s last reply as idle', () => {
    const idle = forecastWindow({ usedPercent: 0, windowSeconds: 18000, resetAt: null, idle: true }, now, FIVE_HOURS_MS);
    assert.equal(idle.status, 'idle');
    assert.equal(idle.usedPercent, 0);
    assert.equal(idle.projectedPercent, null);
    assert.equal(idle.elapsedPercent, null);
  });

  it('knows how far an idle week has run, for it goes on without any use', () => {
    const day = 24 * HOUR;
    const week = forecastWindow({ usedPercent: 0, windowSeconds: 604800, resetAt: now + 3.5 * day, idle: true }, now, WEEK_MS);
    assert.deepEqual([week.status, week.usedPercent, week.elapsedPercent, week.projectedPercent], ['idle', 0, 50, null]);
    assert.equal(windowAt(week, now + day).elapsedPercent > 60, true);
    assert.equal(windowAt(week, now + 4 * day).status, 'reset');
  });

  it('advances a cached short window only until the reset', () => {
    const reading = forecastWindow(five(60, 150), now, FIVE_HOURS_MS);
    assert.equal(windowAt(reading, now + HOUR).elapsedPercent, 70);
    const reset = windowAt(reading, reading.resetAt);
    assert.equal(reset.status, 'reset');
    assert.equal(reset.elapsedPercent, null);
    assert.equal(reset.projectedPercent, null);
    assert.equal(reset.exhaustAt, null);
  });
});
