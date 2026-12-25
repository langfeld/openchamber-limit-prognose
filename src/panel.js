// The extension's panel in the right-hand rail: its settings. Every change is
// saved to the service at once; the section follows it from there, and this
// panel follows changes made elsewhere the same way.

import { connectHost } from '@openchamber/sdk';
import { applyHostReady, mountButton, mountCheckbox, mountSelect, mountSwitch, mountTextField } from '@openchamber/sdk/ui';

import { ACCOUNT_NAME_MAX, BAR_HEIGHTS, INTERVALS, normalizeSettings } from '../service/settings.js';
import { displayModelName } from './format.js';
import { messagesFor } from './i18n.js';
import { BODY_TEXT_REM, hostRootPx } from './text-scale.js';

const SETTINGS_RETRY_MS = 5 * 1000;
/** A name is saved this long after the last key, not on every key. */
const NAME_SAVE_MS = 700;

const STYLE = `
:root { color-scheme: light dark; }
html, body { margin: 0; padding: 0; background: transparent; }
body { font-family: var(--oc-font, system-ui, sans-serif); color: var(--oc-fg, CanvasText); font-size: 0.875rem; line-height: 1.45; }
.lp-panel { display: flex; flex-direction: column; gap: 1.5rem; max-width: 34rem; padding: 0.75rem 1rem 1.5rem; }
.lp-panel h2 { margin: 0 0 0.5rem; font-size: 0.875rem; font-weight: 600; }
.lp-muted { margin: 0; color: var(--oc-muted, GrayText); font-size: 0.8125rem; }
.lp-group { display: flex; flex-direction: column; gap: 0.625rem; }
.lp-group > .lp-muted { margin-top: -0.25rem; }
.lp-account { display: grid; gap: 0.25rem; overflow-wrap: anywhere; }
.lp-account > :last-child { padding-inline-start: 22px; }
.lp-error { margin: 0; color: var(--oc-error-text, #d33); font-size: 0.8125rem; }
.lp-legend { margin: 0; padding-inline-start: 1.1rem; display: grid; gap: 0.375rem; color: var(--oc-muted, GrayText); font-size: 0.8125rem; }
`;

const host = connectHost();
const root = document.getElementById('root');
const style = document.createElement('style');
style.textContent = STYLE;
document.head.append(style);

let messages = messagesFor('de');
let settings = normalizeSettings(null);
let version = 0;
/** `{ connected, following, providers, claudeAccounts, modelLimits }` from the service, or `{ error }`. */
let choices = null;
let note = null;
let connecting = false;
let accessError = null;
let booted = false;
let handles = [];
/** Account names typed but not saved yet, and the wait before saving them. */
let pendingNames = null;
let nameTimer = null;

const request = async (method, path, body, query) => {
  const result = await host.serviceRequest({
    method,
    path,
    ...(query ? { query } : {}),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const parsed = JSON.parse(result.body);
  if (result.status !== 200) {
    const error = new Error('request failed');
    error.code = parsed?.error;
    throw error;
  }
  return parsed;
};

const accept = (answer) => {
  if (typeof answer?.version !== 'number' || answer.version <= version) return false;
  version = answer.version;
  settings = normalizeSettings(answer.settings);
  return true;
};

const loadProviders = async () => {
  try {
    choices = await request('GET', '/providers');
  } catch (error) {
    choices = { error: error.code ?? 'service' };
  }
};

/** While a name is typed, redrawing would take the field's focus away. */
const typing = () => document.activeElement instanceof HTMLInputElement && root.contains(document.activeElement);

const save = async (patch = {}) => {
  // A click right after typing saves the name and the new choice together.
  if (pendingNames) {
    clearTimeout(nameTimer);
    patch = { ...patch, accountNames: pendingNames };
    pendingNames = null;
  }
  try {
    accept(await request('PUT', '/settings', { ...settings, ...patch }));
    note = null;
  } catch {
    note = messages.panel.saveFailed;
  }
  if ('providers' in patch) await loadProviders();
  if (note || !typing()) render();
};

const queueName = (key, value) => {
  const names = { ...(pendingNames ?? settings.accountNames) };
  const name = value.trim().slice(0, ACCOUNT_NAME_MAX);
  if (name) names[key] = name;
  else delete names[key];
  pendingNames = names;
  clearTimeout(nameTimer);
  nameTimer = setTimeout(() => void save(), NAME_SAVE_MS);
};

/** `list` is the setting that holds what is hidden: `hiddenAccounts` or `hiddenModels`. */
const toggleHidden = (list, key, checked) => {
  const hidden = new Set(settings[list]);
  if (checked) hidden.delete(key);
  else hidden.add(key);
  void save({ [list]: [...hidden] });
};

const toggleProvider = (id, checked) => {
  const selected = new Set((choices?.providers ?? []).filter((provider) => provider.selected).map((provider) => provider.id));
  if (checked) selected.add(id);
  else selected.delete(id);
  // Kept in the order the Usage section lists them.
  void save({ providers: (choices?.providers ?? []).map((provider) => provider.id).filter((providerId) => selected.has(providerId)) });
};

const reason = (code) => messages.reasons[code] ?? messages.errors[code] ?? messages.panel.serviceDown;

const heading = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};

const muted = (text, className = 'lp-muted') => {
  const node = document.createElement('p');
  node.className = className;
  node.textContent = text;
  return node;
};

const mount = (parent, mountFn, props) => {
  const slot = document.createElement('div');
  parent.append(slot);
  const handle = mountFn(slot, props);
  handles.push(handle);
  return handle;
};

const changeAccess = async (path, body) => {
  if (connecting) return;
  connecting = true;
  accessError = null;
  render();
  try {
    if (path) accept(await request('POST', path, body));
    await loadProviders();
  } catch (error) {
    accessError = error.code ?? 'service';
  } finally {
    connecting = false;
    render();
  }
};

const accessSection = (text) => {
  const section = document.createElement('section');
  section.className = 'lp-group';
  section.append(heading('h2', 'OpenChamber'));
  if (choices.connected) {
    section.append(muted(text.connected));
    mount(section, mountButton, {
      label: text.disconnect, variant: 'outline', size: 'sm', loading: connecting,
      onClick: () => void changeAccess('/disconnect'),
    });
  } else {
    if (choices.error === 'denied') {
      section.append(muted(text.accessHint));
      // The value lives only in this field until submit. It never enters the
      // settings object, the name autosave or the settings change feed.
      const field = mount(section, mountTextField, {
        label: text.password, value: '', password: true, disabled: connecting,
        onChange: (value) => button.update({ disabled: !value }),
      });
      const input = section.querySelector('input');
      input.autocomplete = 'off';
      const submit = () => {
        const password = input.value;
        if (!password || connecting) return;
        field.update({ value: '' });
        void changeAccess('/connect', { password });
      };
      const button = mount(section, mountButton, {
        label: text.connect, size: 'sm', disabled: true, loading: connecting, onClick: submit,
      });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing) {
          event.preventDefault();
          submit();
        }
      });
    } else {
      section.append(muted(reason(choices.error), 'lp-error'));
    }
    mount(section, mountButton, {
      label: text.retry, size: 'sm', variant: 'outline', disabled: connecting, onClick: () => void changeAccess(),
    });
  }
  if (accessError) {
    const error = muted(reason(accessError), 'lp-error');
    error.setAttribute('role', 'alert');
    section.append(error);
  }
  return section;
};

const render = () => {
  for (const handle of handles) handle.dispose();
  handles = [];
  const text = messages.panel;
  const panel = document.createElement('div');
  panel.className = 'lp-panel';
  const needsAccess = ['denied', 'keyring', 'packages', 'helper', 'desktop'].includes(choices?.error);
  if (needsAccess || choices?.connected) panel.append(accessSection(text));

  // The rail panel's own header already carries the name.
  const top = document.createElement('div');
  top.append(muted(text.intro));
  if (note) top.append(muted(note, 'lp-error'));
  panel.append(top);

  const providers = document.createElement('section');
  providers.className = 'lp-group';
  providers.append(heading('h2', text.providers), muted(text.providersHint));
  if (!choices) {
    providers.append(muted(messages.loading));
  } else if (choices.error) {
    providers.append(muted(text.providersUnavailable(reason(choices.error)), 'lp-error'));
  } else {
    for (const provider of choices.providers) {
      mount(providers, mountCheckbox, {
        label: provider.name,
        checked: provider.selected,
        description: provider.weekly === false ? text.noWeekly : undefined,
        onChange: (checked) => toggleProvider(provider.id, checked),
      });
    }
    if (choices.following) providers.append(muted(text.following));
    else mount(providers, mountButton, { label: text.followUsage, variant: 'outline', size: 'sm', onClick: () => void save({ providers: null }) });
  }
  if (!needsAccess) panel.append(providers);

  // Only when OpenCode runs Claude Agent on more than one login.
  const accounts = choices?.claudeAccounts ?? [];
  if (accounts.length > 1) {
    const names = pendingNames ?? settings.accountNames;
    const section = document.createElement('section');
    section.className = 'lp-group';
    section.append(heading('h2', text.accounts), muted(text.accountsHint));
    for (const { key } of accounts) {
      const group = document.createElement('div');
      group.className = 'lp-account';
      const label = (name) => name ? `Claude ${name}` : `Claude (${key})`;
      const checkbox = mount(group, mountCheckbox, {
        label: label(names[key]),
        checked: !settings.hiddenAccounts.includes(key),
        onChange: (checked) => toggleHidden('hiddenAccounts', key, checked),
      });
      mount(group, mountTextField, {
        label: key,
        value: names[key] ?? '',
        placeholder: text.accountPlaceholder,
        onChange: (value) => {
          queueName(key, value);
          checkbox.update({ label: label(pendingNames[key]) });
        },
      });
      section.append(group);
    }
    panel.append(section);
  }

  const limits = choices?.modelLimits ?? [];
  if (limits.length > 0) {
    const section = document.createElement('section');
    section.className = 'lp-group';
    section.append(heading('h2', text.modelLimits), muted(text.modelLimitsHint));
    for (const { key, provider, model } of limits) {
      mount(section, mountCheckbox, {
        label: `${provider} · ${displayModelName(model)}`,
        checked: !settings.hiddenModels.includes(key),
        onChange: (checked) => toggleHidden('hiddenModels', key, checked),
      });
    }
    panel.append(section);
  }

  const display = document.createElement('section');
  display.className = 'lp-group';
  display.append(heading('h2', text.display));
  mount(display, mountSelect, {
    label: text.barHeight,
    value: String(settings.barHeight),
    options: BAR_HEIGHTS.map((px) => ({ id: String(px), label: text.barHeightOption(px) })),
    onChange: (id) => void save({ barHeight: Number(id) }),
  });
  mount(display, mountSwitch, {
    label: text.dayMarks,
    description: text.dayMarksHint,
    checked: settings.dayMarks,
    onChange: (checked) => void save({ dayMarks: checked }),
  });
  panel.append(display);

  const reading = document.createElement('section');
  reading.className = 'lp-group';
  reading.append(heading('h2', text.reading));
  mount(reading, mountSelect, {
    label: text.interval,
    value: String(settings.interval),
    options: INTERVALS.map((minutes) => ({ id: String(minutes), label: text.intervalOption(minutes) })),
    onChange: (id) => void save({ interval: Number(id) }),
  });
  reading.append(muted(text.intervalHint));
  mount(reading, mountSwitch, {
    label: text.recordHistory,
    description: text.recordHistoryHint,
    checked: settings.recordHistory,
    onChange: (checked) => void save({ recordHistory: checked }),
  });
  panel.append(reading);

  const legend = document.createElement('section');
  legend.className = 'lp-group';
  const list = document.createElement('ul');
  list.className = 'lp-legend';
  for (const item of text.legendItems) {
    const entry = document.createElement('li');
    entry.textContent = item;
    list.append(entry);
  }
  legend.append(heading('h2', text.legend), list);
  panel.append(legend);

  root.replaceChildren(panel);
};

/** Follows settings changed in another frame, for as long as the panel lives. */
const followSettings = async () => {
  for (;;) {
    try {
      if (accept(await request('GET', '/settings/wait', undefined, { since: String(version) }))) {
        await loadProviders();
        if (!typing()) render();
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, SETTINGS_RETRY_MS));
    }
  }
};

host.onReady((context) => {
  applyHostReady(context, document.documentElement);
  messages = messagesFor(context.locale);
  document.documentElement.lang = messages.locale;
  // The SDK draws its controls for a 14px root, the app's body text at 100%.
  // The host's body text scales them as the app scales its own; a changed
  // interface size arrives as a new snapshot. `applyHostReady` resets the
  // root on every snapshot, so this follows it.
  document.documentElement.style.fontSize = `${hostRootPx(context.theme?.tokens?.fontSize) * BODY_TEXT_REM}px`;
  render();
  if (booted) return;
  booted = true;
  void (async () => {
    try {
      accept(await request('GET', '/settings'));
    } catch {
      note = messages.panel.serviceDown;
    }
    await loadProviders();
    render();
    void followSettings();
  })();
});
