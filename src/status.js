// The Work Status section's page. It asks the extension's service for the
// forecast while the section is open, redraws on every answer, and follows the
// extension's settings, which the service announces as they change.

import { connectHost } from '@openchamber/sdk';
import { applyHostReady } from '@openchamber/sdk/ui';

import { normalizeSettings } from '../service/settings.js';
import { messagesFor } from './i18n.js';
import { renderSection } from './render.js';
import { STYLE } from './style.js';
import { BASE_FONT_PX, barGeometry, hostRootPx, measureFrameWidth, spacingScaleFor } from './text-scale.js';

/** After a failed read the next one follows in 30 s, then each wait doubles up to the interval. */
const RETRY_MS = 30 * 1000;
/** A forecast that starts, a window that resets or a change of accounts is read this long after the moment. */
const EVENT_DELAY_MS = 60 * 1000;
/** A reading taken before its reset is read again after this long, not right away. */
const RESET_RETRY_MS = 5 * 60 * 1000;
/** Pause before waiting for settings again after the wait itself failed. */
const SETTINGS_RETRY_MS = 5 * 1000;
// Header controls carry text only; this character draws the two arrows of the
// Usage section's refresh icon. Like that icon it is disabled while a read runs.
const REFRESH_LABEL = '🗘';

const host = connectHost();
const root = document.getElementById('root');
const style = document.createElement('style');
style.textContent = STYLE;
document.head.append(style);

let messages = messagesFor('de');
let settings = normalizeSettings(null);
let settingsVersion = 0;
let accessVersion = 0;
/** The Claude account new requests run on, by its key. */
let activeAccount = null;
let data = null;
let problem = null;
let loading = true;
/** The first snapshot began loading; `started` once the first read is out. */
let booted = false;
let started = false;
let controlsSupported = false;
let controlsShown = false;
/** What the page measured and set, sent along with each reading for checking (`/health`). */
let frame = {};
/** The body text size the host passed, as it came. */
let hostFontSize = null;
/** The app's root in px, which the page's rem follows. */
let rootPx = BASE_FONT_PX;
let spaceScale = 1;
let inFlight = 0;
let requested = 0;
/** The latest request that settled decides whether a problem shows. */
let settled = 0;
let failures = 0;
let timer = null;

const render = () => {
  root.replaceChildren(renderSection({
    data,
    problem,
    loading,
    reading: inFlight > 0,
    messages,
    now: Date.now(),
    activeAccount,
    dayMarks: settings.dayMarks,
    onCopy: (command) => void copyCommand(command),
    onRefresh: controlsShown ? null : () => void load(true),
  }));
};

/** Text size from the host, spacing worked out from the frame's width, bar height from the settings. */
const applyScale = () => {
  const html = document.documentElement;
  html.style.fontSize = `${rootPx}px`;
  const width = measureFrameWidth();
  spaceScale = spacingScaleFor(width, rootPx);
  const dpr = window.devicePixelRatio || 1;
  const geometry = barGeometry({ barHeight: settings.barHeight, rootPx, spaceScale, dpr });
  html.style.setProperty('--lp-space', String(spaceScale));
  html.style.setProperty('--lp-bar-h', `${geometry.bar}px`);
  html.style.setProperty('--lp-mark-h', `${geometry.mark}px`);
  html.style.setProperty('--lp-mark-w', `${geometry.markWidth}px`);
  html.style.setProperty('--lp-mark-top', `${geometry.markTop}px`);
  html.style.setProperty('--lp-day-gap', `${geometry.dayGap}px`);
  frame = {
    width,
    inner: window.innerWidth,
    client: html.clientWidth,
    dpr,
    fontSize: hostFontSize,
    rootPx,
    spaceScale,
    bar: geometry.bar,
  };
};

const publishControls = () => {
  if (!controlsSupported) return;
  host.setStatusControls([{ kind: 'button', id: 'refresh', label: REFRESH_LABEL, disabled: inFlight > 0 }]).then(
    () => {
      if (controlsShown) return;
      controlsShown = true;
      render();
    },
    () => {
      if (!controlsShown) return;
      controlsShown = false;
      render();
    },
  );
};

/** Whether the service failed or could not read every provider. */
const troubled = () => Boolean(problem) || (data?.providers ?? []).some((provider) => provider.stale || provider.error);

/** How long the answer stays current: until a forecast starts or a window resets. */
const untilChange = () => {
  let wait = Infinity;
  const now = Date.now();
  for (const provider of data?.providers ?? []) {
    for (const window of provider.windows) {
      // A reading from before its reset: the provider has not caught up yet.
      if (window.status === 'reset') wait = Math.min(wait, RESET_RETRY_MS);
      for (const moment of [window.forecastFrom, window.resetAt]) {
        if (typeof moment === 'number' && moment > now) wait = Math.min(wait, moment - now + EVENT_DELAY_MS);
      }
    }
  }
  return wait;
};

/** Every scheduled read skips the service's five-minute cache: the interval is the user's. */
const schedule = (soon = Infinity) => {
  clearTimeout(timer);
  const interval = settings.interval * 60 * 1000;
  let delay = troubled() ? Math.min(interval, RETRY_MS * 2 ** Math.max(0, failures - 1)) : interval;
  delay = Math.min(delay, untilChange(), soon);
  timer = setTimeout(() => void load(true), delay);
};

const load = async (refresh) => {
  const seq = ++requested;
  const access = accessVersion;
  inFlight += 1;
  publishControls();
  render();
  let answer = null;
  let failure = null;
  try {
    const query = { frame: JSON.stringify(frame) };
    if (refresh) query.refresh = '1';
    const result = await host.serviceRequest({ method: 'GET', path: '/forecast', query });
    let body = null;
    try {
      body = JSON.parse(result.body);
    } catch {
      // Answered below as a failed read.
    }
    if (result.status === 200 && Array.isArray(body?.providers)) answer = body;
    else failure = typeof body?.error === 'string' && body.error in messages.errors ? body.error : 'failed';
  } catch {
    // The host could not reach the service: stopped, starting, or rebuilt.
    failure = 'service';
  }
  inFlight -= 1;
  if (access !== accessVersion) {
    publishControls();
    return;
  }
  // Two views of the same cached reading can show different accounts.
  if (answer && (!data || answer.fetchedAt > data.fetchedAt || (answer.fetchedAt === data.fetchedAt && seq > settled))) data = answer;
  if (seq > settled) {
    settled = seq;
    problem = failure;
    if (['denied', 'keyring', 'packages', 'desktop', 'helper'].includes(failure)) data = null;
    failures = troubled() ? failures + 1 : 0;
  }
  loading = false;
  publishControls();
  render();
  schedule();
};

const applySettings = (version, next, access = 0, active = null) => {
  if (version <= settingsVersion) return;
  const accountChanged = active !== activeAccount;
  activeAccount = active;
  const previous = settings;
  const accessChanged = access !== accessVersion;
  accessVersion = access;
  settingsVersion = version;
  settings = normalizeSettings(next);
  applyScale();
  if (!started) return;
  if (accessChanged) {
    data = problem = null;
    loading = true;
    void load(true);
    return;
  }
  const changed = (key) => JSON.stringify(previous[key]) !== JSON.stringify(settings[key]);
  const readingChanged = changed('providers') || changed('accountNames');
  if (readingChanged || changed('hiddenAccounts') || changed('hiddenModels')) {
    void load(readingChanged);
    return;
  }
  if (accountChanged) {
    // An account that rested for long has no values until its first reply.
    failures = 0;
    schedule(EVENT_DELAY_MS);
  } else if (previous.interval !== settings.interval) {
    schedule();
  }
  render();
};

const readSettings = async (path, query) => {
  const result = await host.serviceRequest({ method: 'GET', path, query });
  const body = JSON.parse(result.body);
  if (result.status !== 200 || typeof body?.version !== 'number') throw new Error('settings unavailable');
  applySettings(body.version, body.settings, body.accessVersion, body.activeAccount);
};

/** Puts the command that signs an account in on the clipboard. */
const copyCommand = async (command) => {
  const { copied, copyFailed } = messages.signIn;
  const toast = await host.writeClipboard(command).then(() => ({ kind: 'success', message: copied }), () => ({ kind: 'error', message: copyFailed }));
  await host.toast(toast).catch(() => {});
};

/** Waits on the service for changed settings for as long as the frame lives. */
const followSettings = async () => {
  for (;;) {
    try {
      await readSettings('/settings/wait', { since: String(settingsVersion) });
    } catch {
      await new Promise((resolve) => setTimeout(resolve, SETTINGS_RETRY_MS));
    }
  }
};

// Registered before the host is ready, as the SDK asks.
host.onStatusControl((event) => {
  if (event.id === 'refresh') void load(true);
});

// A project change clears the section's header controls.
host.onDirectory(() => publishControls());

host.onReady((context) => {
  // `applyHostReady` sets the root to 0.875rem on every snapshot; the app's
  // root replaces it. A changed interface size arrives as a new snapshot.
  applyHostReady(context, document.documentElement);
  hostFontSize = context.theme?.tokens?.fontSize ?? null;
  rootPx = hostRootPx(hostFontSize);
  applyScale();
  messages = messagesFor(context.locale);
  document.documentElement.lang = messages.locale;
  controlsSupported = Boolean(context.features?.statusControls);
  publishControls();
  render();
  if (booted) return;
  booted = true;
  // The settings first, so the forecast is not drawn at 100% and then jumps.
  void readSettings('/settings').catch(() => {}).finally(() => {
    started = true;
    void load(false);
    void followSettings();
  });
});

window.addEventListener('resize', applyScale);

// Keep the clock moving between readings, without asking the providers again.
const tick = () => {
  if (data && !document.hidden) render();
};
setInterval(tick, 60 * 1000);
document.addEventListener('visibilitychange', tick);

// The section's frame follows the content, up to the host's limit.
new ResizeObserver(() => {
  void host.setHeight(Math.ceil(root.getBoundingClientRect().height)).catch(() => {});
}).observe(root);
