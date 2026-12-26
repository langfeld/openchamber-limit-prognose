// The section body: per provider a heading, per weekly window a row like the
// Usage section's, a bar and one line of forecast.
//
// The bar holds three readings: the solid part is what is used, the light part
// what the current pace adds until the reset, and the mark where an even pace
// would stand now. A fill left of the mark means the limit lasts. Optional
// gaps split it into the days since the reset (`day-marks.js`).

import { windowAt } from '../service/forecast.js';
import { DAY_MS, dayFractions, dayMaskImage, dayProgress } from './day-marks.js';
import { displayModelName, formatDuration, formatMoment, formatPercent, formatReset, formatStamp } from './format.js';
import { PROVIDER_LOGOS } from './logos.js';

const STATUS_TONE = { ok: 'success', tight: 'warning', over: 'error', exhausted: 'error' };
/** An account's values older than this say when its newest reply came. */
const RESTING_NOTE_MS = 15 * 60 * 1000;

// Further Claude Agent accounts (`claude-agent:…`) carry the Claude mark too.
const logoFor = (id) => PROVIDER_LOGOS[id] ?? (id.startsWith('claude-agent:') ? PROVIDER_LOGOS.claude : undefined);

// OpenChamber's `refresh` icon (Remix Icon `refresh-line`).
const REFRESH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5.46257 4.43262C7.21556 2.91688 9.5007 2 12 2C17.5228 2 22 6.47715 22 12C22 14.1361 21.3302 16.1158 20.1892 17.7406L17 12H20C20 7.58172 16.4183 4 12 4C9.84982 4 7.89777 4.84827 6.46023 6.22842L5.46257 4.43262ZM18.5374 19.5674C16.7844 21.0831 14.4993 22 12 22C6.47715 22 2 17.5228 2 12C2 9.86386 2.66979 7.88416 3.8108 6.25944L7 12H4C4 16.4183 7.58172 20 12 20C14.1502 20 16.1022 19.1517 17.5398 17.7716L18.5374 19.5674Z"/></svg>';

// Without a forecast there is no verdict to colour in; only the Usage
// section's own thresholds, 50% and 80% used, still apply.
const usageTone = (used) => (used >= 80 ? 'error' : used >= 50 ? 'warning' : 'neutral');

const el = (tag, className, ...children) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) {
    if (child !== null && child !== undefined) node.append(child);
  }
  return node;
};

const toned = (text, tone) => {
  const node = el('span', 'lp-toned', text);
  node.dataset.tone = tone;
  return node;
};

const windowLabel = (window, messages) => {
  const label = messages.windows[window.label] ?? window.label;
  return window.model ? `${displayModelName(window.model)} · ${label}` : label;
};

const caption = (window, now, messages) => {
  const node = el('div', 'lp-caption');
  if (window.status === 'ok' || window.status === 'tight') {
    node.append(`${messages.untilReset(formatPercent(window.projectedPercent))} · `, toned(messages[window.status], STATUS_TONE[window.status]));
  } else if (window.status === 'over') {
    node.append(
      `${messages.projected(formatPercent(window.projectedPercent))} · `,
      toned(messages.runsOut(formatMoment(window.exhaustAt, now, messages)), 'error'),
    );
  } else if (window.status === 'exhausted') {
    node.append(toned(messages.exhausted, 'error'));
  } else if (window.status === 'early') {
    node.append(messages.early(formatMoment(window.forecastFrom, now, messages)));
  } else if (window.status === 'reset') {
    node.append(messages.reset);
  } else if (window.status === 'idle') {
    node.append(messages.idle);
  } else {
    node.append(messages.unknown);
  }
  return node;
};

/** „Tag 2 von 7; verbraucht ist das Budget von 1,4 Tagen.“ for a window that is running. */
const dayLine = (window, messages) => {
  const progress = dayProgress(window);
  if (!progress) return null;
  const budget = new Intl.NumberFormat(messages.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    .format(progress.budgetDays);
  return messages.tooltip.day(progress.day, progress.days, budget);
};

const tooltip = (window, provider, now, messages, dayMarks) => {
  const text = messages.tooltip;
  // Windows shorter than a day (five hours) have no days to count and say so in their own words.
  const daily = window.windowMs >= DAY_MS;
  const reset = window.resetAt === null ? null : formatReset(window.resetAt, now, messages);
  const pace = window.elapsedPercent === null
    ? null
    : (daily ? text.pace : text.paceShort)(formatPercent(window.usedPercent), formatPercent(window.elapsedPercent));
  const day = dayMarks && daily ? dayLine(window, messages) : null;
  const lines = [];
  if (window.status === 'ok' || window.status === 'tight') {
    lines.push(pace, day, text.projection(formatPercent(window.projectedPercent), reset));
  } else if (window.status === 'over') {
    lines.push(pace, day, text.runsOut(
      formatMoment(window.exhaustAt, now, messages),
      formatDuration(window.resetAt - window.exhaustAt, messages),
    ));
  } else if (window.status === 'early') {
    lines.push(pace, day, (daily ? text.early : text.earlyShort)(formatMoment(window.forecastFrom, now, messages)));
  } else if (window.status === 'exhausted') {
    lines.push(pace, day, text.exhausted, reset === null ? null : text.resetAt(reset));
  } else if (window.status === 'reset') {
    lines.push(text.reset);
  } else if (window.status === 'idle') {
    lines.push(text.idle, reset === null ? text.idleShort : text.resetAt(reset));
  } else {
    lines.push(text.unknown);
  }
  if (pace) lines.push(text.mark);
  if (provider.passive && provider.restingSince !== null) lines.push(text.passive(formatStamp(provider.restingSince, now, messages)));
  return lines.filter(Boolean).join('\n');
};

/**
 * Track, forecast and fill sit in one layer, which the day marks cut; the mark
 * stands above it, so the gaps never cut through the mark. A used-up bar keeps
 * its mark too: there it shows how far the window has run until the reset.
 */
const bar = (window, dayMarks) => {
  const used = Math.max(0, Math.min(100, window.usedPercent ?? 0));
  const node = el('div', 'lp-bar');
  node.dataset.tone = STATUS_TONE[window.status] ?? usageTone(used);
  node.setAttribute('role', 'progressbar');
  node.setAttribute('aria-valuemin', '0');
  node.setAttribute('aria-valuemax', '100');
  node.setAttribute('aria-valuenow', String(Math.round(used)));
  const track = el('div', 'lp-track');
  const mask = dayMarks ? dayMaskImage(dayFractions(window.windowMs)) : null;
  if (mask) track.style.setProperty('mask-image', mask);
  if (window.projectedPercent !== null) {
    const forecast = el('span', 'lp-forecast');
    forecast.style.width = `${Math.min(100, window.projectedPercent)}%`;
    track.append(forecast);
  }
  const fill = el('span', 'lp-used');
  fill.style.width = `${used}%`;
  track.append(fill);
  node.append(track);
  if (window.elapsedPercent !== null) {
    const mark = el('span', 'lp-mark');
    mark.style.insetInlineStart = `${window.elapsedPercent}%`;
    node.append(mark);
  }
  return node;
};

const renderWindow = (snapshot, provider, now, messages, dayMarks) => {
  const window = windowAt(snapshot, now);
  const valueTone = window.status === 'tight' || window.status === 'over' || window.status === 'exhausted'
    ? STATUS_TONE[window.status]
    : window.status !== 'ok' && window.usedPercent !== null && window.usedPercent >= 50
      ? usageTone(window.usedPercent)
      : null;
  let value = null;
  if (window.usedPercent !== null) {
    const text = formatPercent(window.usedPercent);
    value = valueTone ? toned(text, valueTone) : el('span', null, text);
    value.classList.add('lp-value');
  }
  const row = el(
    'div',
    'lp-row',
    el(
      'span',
      'lp-label',
      el('span', 'lp-name', windowLabel(window, messages)),
      window.resetAt === null ? null : el('span', 'lp-reset', formatReset(window.resetAt, now, messages)),
    ),
    value,
  );
  const node = el('div', 'lp-window', row, bar(window, dayMarks), caption(window, now, messages));
  node.title = tooltip(window, provider, now, messages, dayMarks);
  return node;
};

/** Logo and name, and for one of several Claude Agent accounts whether new requests run on it. */
const providerHead = (provider, activeAccount, messages) => {
  const logo = el('span', 'lp-logo');
  const svg = logoFor(provider.id);
  if (svg) logo.innerHTML = svg;
  const head = el('div', 'lp-provider', logo, el('span', 'lp-provider-name', provider.name));
  if (provider.accountKey && provider.accountKey === activeAccount) {
    const badge = el('span', 'lp-badge', messages.active);
    badge.title = messages.activeHint;
    head.append(badge);
  }
  return head;
};

/** What to run in a terminal to sign an account in that may be signed out, with a button that copies it. */
const signInNote = (command, messages, onCopy) => {
  const text = messages.signIn;
  const copy = el('button', 'lp-pill', text.copy);
  copy.type = 'button';
  copy.title = text.copyHint;
  copy.addEventListener('click', () => onCopy(command));
  const node = el('div', 'lp-sign-in', el('span', null, text.again), copy, el('code', 'lp-command', command));
  node.title = text.hint;
  return node;
};

const reason = (failure, messages) => {
  if (!failure) return messages.reasons.failed;
  if ((failure.code === 'provider' || failure.code === 'failed') && failure.detail) return failure.detail;
  return messages.reasons[failure.code] ?? messages.reasons.failed;
};

/**
 * @param {{ data: object | null, problem: string | null, loading: boolean, reading: boolean,
 *   messages: object, now: number, activeAccount: string | null, dayMarks: boolean,
 *   onRefresh: (() => void) | null }} state
 * `data` is the service's newest answer and `problem` the message key of the
 * latest failed request; a failure after a good answer keeps that answer on
 * screen. `activeAccount` is the key of the Claude account in use. `dayMarks`
 * cuts the bars at the end of each day. `onRefresh` draws a refresh control of
 * its own, for a host that takes no header controls.
 */
export const renderSection = ({ data, problem, loading, reading, messages, now, activeAccount, dayMarks, onCopy, onRefresh }) => {
  const root = el('div', 'lp');
  if (!data) {
    root.append(el('p', 'lp-note', loading ? messages.loading : (messages.errors[problem] ?? messages.errors.failed)));
    return root;
  }
  if (data.providers.length === 0) root.append(el('p', 'lp-note', data.allHidden ? messages.allHidden : messages.none));
  for (const provider of data.providers) {
    root.append(providerHead(provider, activeAccount, messages));
    const signIn = provider.signIn ? signInNote(provider.signIn, messages, onCopy) : '';
    if (provider.error) {
      root.append(el('p', 'lp-note', messages.unavailable(reason(provider.error, messages))), signIn);
      continue;
    }
    if (provider.stale) {
      const note = el('p', 'lp-note', messages.stale(formatStamp(provider.sampledAt, now, messages)));
      note.title = reason(provider.stale, messages);
      root.append(note);
    }
    if (provider.passive && provider.restingSince !== null && now - provider.restingSince > RESTING_NOTE_MS) {
      root.append(el('p', 'lp-note', messages.resting(formatStamp(provider.restingSince, now, messages))));
    }
    root.append(signIn);
    for (const window of provider.windows) root.append(renderWindow(window, provider, now, messages, dayMarks));
  }
  const foot = el('p', 'lp-foot', messages.updated(formatStamp(data.fetchedAt, now, messages)));
  if (problem) {
    foot.append(' · ', toned(messages.refreshFailed, 'error'));
    foot.title = messages.errors[problem] ?? messages.errors.failed;
  }
  if (onRefresh) {
    const button = el('button', 'lp-refresh');
    // Inside the frame the app's own refresh icon can be drawn.
    button.innerHTML = REFRESH_ICON;
    button.type = 'button';
    button.title = messages.refresh;
    button.setAttribute('aria-label', messages.refresh);
    button.disabled = reading;
    button.addEventListener('click', onRefresh);
    foot.append(button);
  }
  root.append(foot);
  return root;
};
