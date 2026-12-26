(() => {
  // node_modules/@openchamber/sdk/dist/api-version.js
  var OPENCHAMBER_SDK_CHANNEL = "openchamber.sdk";
  var OPENCHAMBER_SDK_API_VERSION = 1;

  // node_modules/@openchamber/sdk/dist/scrollbar-style.js
  var GUEST_SCROLLING_ATTRIBUTE = "data-oc-scrolling";
  var GUEST_SCROLLBAR_CSS = `
:root {
  /* Quiet at rest like the app's own thumbs; hover gives a clear grab target. */
  --oc-scrollbar-thumb: color-mix(in srgb, var(--oc-muted, currentColor) 18%, transparent);
  --oc-scrollbar-thumb-hover: color-mix(in srgb, var(--oc-muted, currentColor) 36%, transparent);
  scrollbar-gutter: stable;
}
* {
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}
:hover, [${GUEST_SCROLLING_ATTRIBUTE}] {
  scrollbar-color: var(--oc-scrollbar-thumb) transparent;
}
/* Chromium's standard scrollbar properties otherwise override its pseudo-elements. */
@supports selector(::-webkit-scrollbar) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-width: auto; scrollbar-color: auto; }
  ::-webkit-scrollbar { width: 6px; height: 6px; background: transparent; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb {
    background: transparent;
    border-radius: 999px;
    min-width: 24px;
    min-height: 24px;
  }
  :hover::-webkit-scrollbar-thumb, [${GUEST_SCROLLING_ATTRIBUTE}]::-webkit-scrollbar-thumb { background: var(--oc-scrollbar-thumb); }
  ::-webkit-scrollbar-thumb:hover { background: var(--oc-scrollbar-thumb-hover); }
  ::-webkit-scrollbar-corner { background: transparent; }
  ::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
}
@media (forced-colors: active) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-color: auto; }
  ::-webkit-scrollbar-thumb, ::-webkit-scrollbar-thumb:hover { background: CanvasText; }
}
`;
  function installGuestScrollbarActivity(doc) {
    const root2 = doc.documentElement;
    if (root2.hasAttribute("data-oc-scrollbar-activity"))
      return;
    root2.setAttribute("data-oc-scrollbar-activity", "");
    const timers = /* @__PURE__ */ new WeakMap();
    doc.addEventListener("scroll", (event) => {
      const target = event.target === doc ? root2 : event.target;
      if (!(target instanceof Element))
        return;
      if (!target.hasAttribute("data-oc-scrolling"))
        target.setAttribute("data-oc-scrolling", "");
      const pending = timers.get(target);
      if (pending !== void 0)
        clearTimeout(pending);
      timers.set(target, setTimeout(() => {
        timers.delete(target);
        target.removeAttribute("data-oc-scrolling");
      }, 1e3));
    }, { capture: true, passive: true });
  }
  var GUEST_SCROLLBAR_SCRIPT = `(${installGuestScrollbarActivity.toString()})(document);`;

  // node_modules/@openchamber/sdk/dist/workspace.js
  var GUEST_STORAGE_KEY_MAX = 128;
  var GUEST_STORAGE_VALUE_BYTES = 65536;

  // node_modules/@openchamber/sdk/dist/shells.js
  var GUEST_SHELL_ID_MAX = 128;
  var GUEST_SHELL_OUTPUT_TAIL_MAX = 65536;

  // node_modules/@openchamber/sdk/dist/status-controls.js
  var GUEST_STATUS_CONTROLS_MAX = 4;
  var GUEST_STATUS_CONTROL_ID = /^[a-z][a-z0-9-]{0,39}$/;
  var GUEST_STATUS_CONTROL_LABEL_MAX = 60;
  var GUEST_STATUS_CONTROL_OPTIONS_MAX = 16;
  var GUEST_STATUS_CONTROL_VALUE_MAX = 80;
  var isControlObject = (value) => Object(value) === value && !Array.isArray(value);
  var hasOnlyKeys = (value, keys) => Object.keys(value).every((key) => keys.includes(key));
  var isLabel = (value) => String(value) === value && value.length >= 1 && value.length <= GUEST_STATUS_CONTROL_LABEL_MAX;
  var isValue = (value) => String(value) === value && value.length >= 1 && value.length <= GUEST_STATUS_CONTROL_VALUE_MAX;
  var isGuestStatusControls = (controls) => {
    if (!Array.isArray(controls) || controls.length > GUEST_STATUS_CONTROLS_MAX)
      return false;
    const ids = /* @__PURE__ */ new Set();
    for (const control of controls) {
      if (!isControlObject(control) || !GUEST_STATUS_CONTROL_ID.test(control.id) || !isLabel(control.label))
        return false;
      if (control.disabled !== void 0 && control.disabled !== true && control.disabled !== false)
        return false;
      if (ids.has(control.id))
        return false;
      ids.add(control.id);
      if (control.kind === "button") {
        if (!hasOnlyKeys(control, ["kind", "id", "label", "disabled"]))
          return false;
        continue;
      }
      if (control.kind !== "select" || !hasOnlyKeys(control, ["kind", "id", "label", "value", "options", "disabled"]))
        return false;
      if (!isValue(control.value) || !Array.isArray(control.options) || control.options.length < 1 || control.options.length > GUEST_STATUS_CONTROL_OPTIONS_MAX)
        return false;
      const values = /* @__PURE__ */ new Set();
      for (const option of control.options) {
        if (!isControlObject(option) || !hasOnlyKeys(option, ["value", "label"]) || !isValue(option.value) || !isLabel(option.label) || values.has(option.value))
          return false;
        values.add(option.value);
      }
      if (!values.has(control.value))
        return false;
    }
    return true;
  };

  // node_modules/@openchamber/sdk/dist/manifest.js
  var TRACKER_URL_TOKENS = ["{id}", "{segment}", "{segments+}"];
  var TRACKER_URL_TOKEN_SET = new Set(TRACKER_URL_TOKENS);

  // node_modules/@openchamber/sdk/dist/session-events.js
  var GUEST_SESSION_EVENT_TYPES = ["turn-finished", "turn-failed", "permission-asked", "question-asked"];
  var SESSION_EVENTS_IDLE_MS = 10 * 6e4;
  var EVENT_TYPES = new Set(GUEST_SESSION_EVENT_TYPES);

  // node_modules/@openchamber/sdk/dist/file-editor.js
  var GUEST_FILE_EDITOR_CONTENT_MAX = 2e7;
  var GUEST_FILE_EDITOR_VERSION_MAX = 256;
  var fileEditorPayloadSize = (value) => "bytes" in value ? value.bytes.byteLength : value.content.length;
  var sameFileEditorDocument = (left, right) => {
    if (left.path !== right.path || left.readOnly !== right.readOnly)
      return false;
    if (left.encoding === "text" || right.encoding === "text") {
      return left.encoding === "text" && right.encoding === "text" && left.content === right.content;
    }
    if (left.bytes.byteLength !== right.bytes.byteLength)
      return false;
    for (let index = 0; index < left.bytes.byteLength; index += 1) {
      if (left.bytes[index] !== right.bytes[index])
        return false;
    }
    return true;
  };

  // node_modules/@openchamber/sdk/dist/popover.js
  var GUEST_POPOVER_ID = /^[A-Za-z0-9_-]{1,80}$/;
  var GUEST_POPOVER_COORDINATE_MAX = 1e5;
  var GUEST_POPOVER_WIDTH_MIN = 160;
  var GUEST_POPOVER_WIDTH_MAX = 640;
  var GUEST_POPOVER_HEIGHT_MIN = 48;
  var GUEST_POPOVER_HEIGHT_MAX = 480;
  var GUEST_POPOVER_DATA_MAX = 16e3;
  var GUEST_POPOVER_DATA_DEPTH_MAX = 32;
  var GUEST_POPOVER_SIDES = ["left", "right", "top", "bottom"];
  var hasBoundedJsonTree = (value, depth = 0, budget = { remaining: GUEST_POPOVER_DATA_MAX }) => {
    if (--budget.remaining < 0 || depth >= GUEST_POPOVER_DATA_DEPTH_MAX)
      return false;
    if (value === null)
      return true;
    const children = Array.isArray(value) ? value : Object(value) === value ? Object.values(value) : [];
    for (const item of children) {
      if (!hasBoundedJsonTree(item, depth + 1, budget))
        return false;
    }
    return true;
  };
  var isFiniteJson = (value) => {
    if (value === null || value === true || value === false)
      return true;
    if (Array.isArray(value))
      return Object.keys(value).every((key) => /^(0|[1-9]\d*)$/.test(key) && Number(key) < value.length) && value.every(isFiniteJson);
    if (Object(value) === value) {
      const prototype = Object.getPrototypeOf(value);
      return (prototype === null || prototype === Object.prototype) && Object.values(value).every(isFiniteJson);
    }
    return String(value) === value || Number.isFinite(value);
  };
  var isGuestPopoverRequest = (request) => {
    try {
      if (String(request.id) !== request.id || !GUEST_POPOVER_ID.test(request.id) || !Number.isFinite(request.anchor.x) || Math.abs(request.anchor.x) > GUEST_POPOVER_COORDINATE_MAX || !Number.isFinite(request.anchor.y) || Math.abs(request.anchor.y) > GUEST_POPOVER_COORDINATE_MAX || !Number.isFinite(request.anchor.width) || !Number.isFinite(request.anchor.height) || request.anchor.width <= 0 || request.anchor.height <= 0 || request.anchor.width > GUEST_POPOVER_COORDINATE_MAX || request.anchor.height > GUEST_POPOVER_COORDINATE_MAX || !Number.isInteger(request.width) || request.width < GUEST_POPOVER_WIDTH_MIN || request.width > GUEST_POPOVER_WIDTH_MAX || !Number.isInteger(request.height) || request.height < GUEST_POPOVER_HEIGHT_MIN || request.height > GUEST_POPOVER_HEIGHT_MAX || request.side !== void 0 && !GUEST_POPOVER_SIDES.includes(request.side) || request.focus !== void 0 && request.focus !== true && request.focus !== false || !hasBoundedJsonTree(request.data) || !isFiniteJson(request.data))
        return false;
      return JSON.stringify(request.data).length <= GUEST_POPOVER_DATA_MAX;
    } catch {
      return false;
    }
  };

  // node_modules/@openchamber/sdk/dist/contract.js
  var GUEST_FILE_STAT_KINDS = ["file", "directory", "other", "missing"];
  var isStartSessionResult = (value) => Boolean(value && "sessionId" in value);
  var isPromptResult = (value) => Boolean(value && "sent" in value && !("sessionId" in value));
  var GUEST_COMMIT_SHA = /^[0-9a-f]{7,64}$/i;
  var isGuestCommitSha = (value) => GUEST_COMMIT_SHA.test(value);
  var GUEST_TOAST_MAX = 500;
  var GUEST_CLIPBOARD_TEXT_MAX = 32e3;
  var GUEST_COMPOSE_TEXT_MAX = 16e3;
  var GUEST_ATTACH_ID_MAX = 128;
  var GUEST_ATTACH_TITLE_MAX = 200;
  var GUEST_ATTACH_URL_MAX = 2e3;
  var GUEST_ATTACH_TEXT_MAX = 16e3;
  var GUEST_ATTACH_AUTHOR_MAX = 80;
  var GUEST_ATTACH_BRANCH_MAX = 200;
  var GUEST_ATTACH_DATA_MAX = 16e3;
  var GUEST_REQUEST_PATH_MAX = 2e3;
  var GUEST_REQUEST_TIMEOUT_MS = 2e4;
  var GUEST_FILE_PATH_MAX = 1024;
  var GUEST_FILE_CONTENT_MAX = 2e6;
  var GUEST_GENERATE_PROMPT_MAX = 64e3;
  var GUEST_GENERATE_SYSTEM_MAX = 8e3;
  var GUEST_GENERATE_OUTPUT_TOKENS_MAX = 4e3;
  var GUEST_GENERATE_TIMEOUT_MS = 96e4;
  var GUEST_GENERATE_LATE_KEEP_MS = 60 * 6e4;
  var GUEST_BADGE_MAX = 999;
  var GUEST_FRAME_HEIGHT_MAX = 1e4;
  var GUEST_RESOLVE_ERROR_MAX = 500;
  var HOST_REQUEST_ERROR_CODES = [
    "HOST_UNAVAILABLE",
    "HOST_TIMEOUT",
    "HOST_REJECTED",
    "DISCONNECTED",
    "DISABLED",
    "BAD_PATH",
    "NO_INTEGRATION",
    "NO_SERVICE",
    "SERVICE_FAILED",
    "REQUEST_FAILED",
    "RESPONSE_TOO_LARGE",
    "NO_SESSION",
    "SESSION_BUSY",
    "NOT_GRANTED",
    "NO_DIRECTORY",
    "NOT_FOUND",
    "FILE_TOO_LARGE",
    "DENIED",
    "NO_MODEL",
    "MODEL_FAILED",
    "UNSUPPORTED"
  ];
  var SERVICE_STATUS_VALUES = ["stopped", "starting", "ready", "failed"];
  var hostRequestErrorCodeSet = new Set(HOST_REQUEST_ERROR_CODES);
  var isHostRequestErrorCode = (value) => hostRequestErrorCodeSet.has(value);
  var resolveHostRequestErrorCode = (value) => value && isHostRequestErrorCode(value) ? value : "HOST_REJECTED";
  var isJsonValue = (value) => {
    if (value === void 0)
      return false;
    if (value === null || value === true || value === false)
      return true;
    if (String(value) === value)
      return true;
    if (Number(value) === value)
      return Number.isFinite(value);
    if (Array.isArray(value))
      return value.every(isJsonValue);
    if (Object(value) === value)
      return Object.values(value).every(isJsonValue);
    return false;
  };
  var isAttachData = (value) => isJsonValue(value) && JSON.stringify(value).length <= GUEST_ATTACH_DATA_MAX;
  var clampBranch = (value) => value?.trim().slice(0, GUEST_ATTACH_BRANCH_MAX) ?? "";
  var clampAttachRequest = (request) => {
    const id = request.id.trim().slice(0, GUEST_ATTACH_ID_MAX);
    const title = request.title.trim().slice(0, GUEST_ATTACH_TITLE_MAX);
    const url = request.url.trim().slice(0, GUEST_ATTACH_URL_MAX);
    const text = request.text?.trim().slice(0, GUEST_ATTACH_TEXT_MAX);
    const author = request.author?.trim().slice(0, GUEST_ATTACH_AUTHOR_MAX);
    const kind = request.kind === "pull" ? "pull" : "issue";
    const next = {
      providerId: request.providerId.trim(),
      id,
      title: title || id,
      url,
      kind
    };
    if (text) {
      next.text = text;
    }
    if (author) {
      next.author = author;
    }
    if (kind === "pull") {
      const head = clampBranch(request.branches?.head);
      const base = clampBranch(request.branches?.base);
      if (head && base) {
        next.branches = { head, base };
      }
    }
    if (isAttachData(request.data)) {
      next.data = request.data;
    }
    return next;
  };
  var clampStartSessionRequest = (request) => {
    const next = clampAttachRequest(request);
    if (request.projectId)
      next.projectId = request.projectId;
    if (request.navigation)
      next.navigation = request.navigation;
    if (request.worktree) {
      next.worktree = request.worktree;
    }
    return next;
  };
  var clampPromptRequest = (request) => {
    const next = {
      text: request.text.trim().slice(0, GUEST_COMPOSE_TEXT_MAX)
    };
    if (request.send) {
      next.send = true;
    }
    return next;
  };
  var clampBadgeCount = (count) => {
    if (count === null || !Number.isFinite(count))
      return null;
    return Math.min(GUEST_BADGE_MAX, Math.max(0, Math.round(count)));
  };
  var clampFrameHeight = (height) => {
    if (!Number.isFinite(height))
      return 0;
    return Math.min(GUEST_FRAME_HEIGHT_MAX, Math.max(0, Math.ceil(height)));
  };
  var isGuestFilePath = (value) => value.length > 0 && value.length <= GUEST_FILE_PATH_MAX && !value.includes("\0") && !value.includes("\\");
  var isGuestRequestPath = (value) => {
    if (!value.startsWith("/") || value.includes("\0") || value.includes("\\") || value.includes("://")) {
      return false;
    }
    if (value.length > GUEST_REQUEST_PATH_MAX) {
      return false;
    }
    const segments = value.split("/");
    return !segments.some((segment) => segment === "." || segment === "..");
  };
  var serviceStatusSet = new Set(SERVICE_STATUS_VALUES);
  var isServiceStatusResult = (value) => Boolean(value && "status" in value && serviceStatusSet.has(String(value.status)) && !("body" in value));
  var isGuestRequestResult = (value) => Boolean(value && "status" in value && "body" in value && Number.isInteger(value.status));
  var isFileReadResult = (value) => Boolean(value && "content" in value && String(value.content) === value.content);
  var isFileWriteResult = (value) => Boolean(value && "written" in value && value.written === true);
  var isFileListResult = (value) => Boolean(value && "entries" in value && Array.isArray(value.entries));
  var fileStatKindSet = new Set(GUEST_FILE_STAT_KINDS);
  var isFileStatResult = (value) => Boolean(value && "kind" in value && "size" in value && fileStatKindSet.has(String(value.kind)) && Number.isFinite(value.size));
  var isGenerateResult = (value) => Boolean(value && "text" in value && String(value.text) === value.text && !("status" in value));
  var HOST_PUSH_TYPES = /* @__PURE__ */ new Set([
    "workspace",
    "shells",
    "ready",
    "directory",
    "session",
    "connection",
    "settings",
    "session-lifecycle",
    "item",
    "resolve",
    "action",
    "status-control-event",
    "popover-closed",
    "file-open",
    "file-snapshot",
    "file-saved",
    "generate-late"
  ]);
  var asWireRecord = (data2) => Object(data2) === data2 ? data2 : null;
  var isNonEmptyString = (value) => String(value) === value && value.length > 0;
  var readResultMessage = (wire) => {
    if (!isNonEmptyString(wire.id))
      return null;
    if (wire.ok === true) {
      const message = {
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "result",
        id: wire.id,
        ok: true
      };
      if (Object(wire.payload) === wire.payload) {
        message.payload = wire.payload;
      }
      return message;
    }
    if (wire.ok === false && isNonEmptyString(wire.error)) {
      return {
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "result",
        id: wire.id,
        ok: false,
        error: wire.error,
        code: resolveHostRequestErrorCode(isNonEmptyString(wire.code) ? wire.code : void 0)
      };
    }
    return null;
  };
  var readHostMessage = (data2) => {
    const wire = asWireRecord(data2);
    if (!wire || wire.channel !== OPENCHAMBER_SDK_CHANNEL || wire.v !== OPENCHAMBER_SDK_API_VERSION)
      return null;
    if (wire.type === "result")
      return readResultMessage(wire);
    if (!HOST_PUSH_TYPES.has(String(wire.type)) || Object(wire.payload) !== wire.payload)
      return null;
    return wire;
  };

  // node_modules/@openchamber/sdk/dist/host.js
  var isKeyEvent = (event) => "key" in event && "metaKey" in event && "ctrlKey" in event;
  var isSaveShortcut = (event) => (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s";
  var HostRequestError = class extends Error {
    code;
    constructor(code, message) {
      super(message);
      this.name = "HostRequestError";
      this.code = code;
    }
  };
  var rejectBadPath = () => Promise.reject(new HostRequestError("BAD_PATH", 'Request path must start with "/" and stay on the declared origin.'));
  var rejectBadFilePath = () => Promise.reject(new HostRequestError("BAD_PATH", `File path must be 1 to ${GUEST_FILE_PATH_MAX} characters without NUL or backslash.`));
  var deviceStorageScope = (options) => {
    if (options === void 0)
      return void 0;
    if (Object(options) !== options || Array.isArray(options) || options.scope !== void 0 && options.scope !== "instance" && options.scope !== "device") {
      throw new HostRequestError("HOST_REJECTED", 'Storage scope must be "instance" or "device".');
    }
    return options.scope === "device" ? "device" : void 0;
  };
  var nextId = (n) => {
    n.value += 1;
    return `oc-${n.value}`;
  };
  var connectHost = (options = {}) => {
    const target = options.target ?? ("window" in globalThis ? window : null);
    if (!target) {
      throw new HostRequestError("HOST_UNAVAILABLE", "No window. connectHost runs in a browser frame.");
    }
    const acceptSource = options.acceptSource ?? ((source) => source === target.parent);
    const requestTimeoutMs = options.requestTimeoutMs ?? GUEST_REQUEST_TIMEOUT_MS;
    const readyListeners = /* @__PURE__ */ new Set();
    const directoryListeners = /* @__PURE__ */ new Set();
    const sessionListeners = /* @__PURE__ */ new Set();
    const lifecycleListeners = /* @__PURE__ */ new Set();
    const connectionListeners = /* @__PURE__ */ new Set();
    const settingsListeners = /* @__PURE__ */ new Set();
    const itemListeners = /* @__PURE__ */ new Set();
    const statusControlListeners = /* @__PURE__ */ new Set();
    const popoverClosedListeners = /* @__PURE__ */ new Set();
    const lateGenerateListeners = /* @__PURE__ */ new Set();
    const unclaimedLateGenerate = [];
    let resolveHandler = null;
    let actionHandler = null;
    const fileOpenListeners = /* @__PURE__ */ new Set();
    const fileSavedListeners = /* @__PURE__ */ new Set();
    let fileSnapshotHandler = null;
    let lastFile = null;
    let saveShortcutInstalled = false;
    const pending = /* @__PURE__ */ new Map();
    const workspaceListeners = /* @__PURE__ */ new Map();
    const shellsListeners = /* @__PURE__ */ new Map();
    let disposed = false;
    const ids = { value: 0 };
    let lastReady = null;
    let lastLifecycle = null;
    let popoverPointerActive = false;
    let popoverFocusActive = false;
    let popoverActivityReported = null;
    const lifecycleFromSession = (session) => {
      if (!session)
        return null;
      return {
        sessionId: session.id,
        phase: session.busy ? "started" : "completed"
      };
    };
    const post = (message) => {
      target.parent.postMessage(message, "*");
    };
    const listenForLateGenerate = () => {
      if (disposed || target.parent === target || lateGenerateListeners.size === 0 || lastReady?.features?.lateGenerateResults !== true)
        return;
      post({ channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION, type: "generate-late-listen" });
    };
    const emit = (listeners, value) => {
      for (const listener of listeners) {
        try {
          listener(value);
        } catch (error) {
          console.error(error);
        }
      }
    };
    const onMessage = (event) => {
      if (!(event instanceof MessageEvent))
        return;
      if (!acceptSource(event.source))
        return;
      const message = readHostMessage(event.data);
      if (!message)
        return;
      if (message.type === "workspace") {
        const listener = workspaceListeners.get(message.payload.subscriptionId);
        if (listener)
          emit([listener], message.payload.snapshot);
        return;
      }
      if (message.type === "shells") {
        const listener = shellsListeners.get(message.payload.subscriptionId);
        if (listener)
          emit([listener], message.payload.snapshot);
        return;
      }
      if (message.type === "ready") {
        lastReady = message.payload;
        lastLifecycle = lifecycleFromSession(message.payload.session);
        emit(readyListeners, message.payload);
        emit(directoryListeners, message.payload.directory);
        emit(sessionListeners, message.payload.session);
        if (lastLifecycle) {
          emit(lifecycleListeners, lastLifecycle);
        }
        emit(connectionListeners, message.payload.connection);
        emit(settingsListeners, message.payload.settings);
        emit(itemListeners, message.payload.item);
        listenForLateGenerate();
        return;
      }
      if (message.type === "generate-late") {
        if (lateGenerateListeners.size === 0)
          unclaimedLateGenerate.push(message.payload);
        else
          emit(lateGenerateListeners, message.payload);
        return;
      }
      if (message.type === "directory") {
        if (lastReady) {
          lastReady = { ...lastReady, directory: message.payload.directory };
        }
        emit(directoryListeners, message.payload.directory);
        return;
      }
      if (message.type === "session") {
        if (lastReady) {
          lastReady = { ...lastReady, session: message.payload.session };
        }
        if (!message.payload.session) {
          lastLifecycle = null;
        } else if (lastLifecycle?.sessionId !== message.payload.session.id) {
          lastLifecycle = lifecycleFromSession(message.payload.session);
        }
        emit(sessionListeners, message.payload.session);
        return;
      }
      if (message.type === "session-lifecycle") {
        lastLifecycle = message.payload;
        emit(lifecycleListeners, message.payload);
        return;
      }
      if (message.type === "connection") {
        if (lastReady) {
          lastReady = { ...lastReady, connection: message.payload.connection };
        }
        emit(connectionListeners, message.payload.connection);
        return;
      }
      if (message.type === "settings") {
        if (lastReady) {
          lastReady = { ...lastReady, settings: message.payload.settings };
        }
        emit(settingsListeners, message.payload.settings);
        return;
      }
      if (message.type === "item") {
        if (lastReady) {
          lastReady = { ...lastReady, item: message.payload.item };
        }
        emit(itemListeners, message.payload.item);
        return;
      }
      if (message.type === "status-control-event") {
        emit(statusControlListeners, message.payload);
        return;
      }
      if (message.type === "popover-closed") {
        emit(popoverClosedListeners, message.payload);
        return;
      }
      if (message.type === "action") {
        const answer = (payload) => {
          if (!disposed)
            post({
              channel: OPENCHAMBER_SDK_CHANNEL,
              v: OPENCHAMBER_SDK_API_VERSION,
              type: "action-result",
              id: message.id,
              payload
            });
        };
        const handler = actionHandler;
        if (!handler) {
          answer({ ok: false, error: "This extension does not handle background actions." });
          return;
        }
        Promise.resolve().then(() => handler(message.payload)).then(() => answer({ ok: true }), (error) => {
          const text = (error instanceof Error ? error.message : String(error)).trim();
          answer({ ok: false, error: (text || "Action failed.").slice(0, GUEST_RESOLVE_ERROR_MAX) });
        });
        return;
      }
      if (message.type === "file-open") {
        const next = message.payload;
        if (lastFile && sameFileEditorDocument(lastFile, next))
          return;
        lastFile = next;
        emit(fileOpenListeners, message.payload);
        return;
      }
      if (message.type === "file-saved") {
        emit(fileSavedListeners, message.payload.version);
        return;
      }
      if (message.type === "file-snapshot") {
        const answer = (payload) => {
          if (!disposed)
            post({
              channel: OPENCHAMBER_SDK_CHANNEL,
              v: OPENCHAMBER_SDK_API_VERSION,
              type: "file-snapshot-result",
              id: message.id,
              payload
            });
        };
        const fail = (text) => answer({ error: (text.trim() || "Could not read the edited file.").slice(0, GUEST_RESOLVE_ERROR_MAX) });
        const handler = fileSnapshotHandler;
        if (!handler) {
          fail("This extension does not edit files.");
          return;
        }
        Promise.resolve().then(() => handler(message.payload.purpose)).then((snapshot) => {
          if (fileEditorPayloadSize(snapshot) > GUEST_FILE_EDITOR_CONTENT_MAX) {
            fail(`The file is over ${GUEST_FILE_EDITOR_CONTENT_MAX} ${"bytes" in snapshot ? "bytes" : "characters"}.`);
            return;
          }
          if (snapshot.version.length > GUEST_FILE_EDITOR_VERSION_MAX) {
            fail(`The snapshot version is over ${GUEST_FILE_EDITOR_VERSION_MAX} characters.`);
            return;
          }
          answer({ snapshot: "bytes" in snapshot ? { bytes: snapshot.bytes, version: snapshot.version } : { content: snapshot.content, version: snapshot.version } });
        }, (error) => fail(error instanceof Error ? error.message : String(error)));
        return;
      }
      if (message.type === "resolve") {
        const answer = (payload) => {
          post({
            channel: OPENCHAMBER_SDK_CHANNEL,
            v: OPENCHAMBER_SDK_API_VERSION,
            type: "resolve-result",
            id: message.id,
            payload
          });
        };
        const handler = resolveHandler;
        if (!handler) {
          answer({ error: "This extension does not resolve commands." });
          return;
        }
        Promise.resolve().then(() => handler(message.payload)).then((item) => answer({ item: item ? clampAttachRequest(item) : null }), (error) => {
          const text = (error instanceof Error ? error.message : String(error)).trim();
          answer({ error: (text || "Command failed.").slice(0, GUEST_RESOLVE_ERROR_MAX) });
        });
        return;
      }
      const waiter = pending.get(message.id);
      if (!waiter)
        return;
      clearTimeout(waiter.timer);
      pending.delete(message.id);
      if (message.ok) {
        waiter.resolve(message.payload);
        return;
      }
      waiter.reject(new HostRequestError(message.code, message.error));
    };
    target.addEventListener("message", onMessage);
    post({
      channel: OPENCHAMBER_SDK_CHANNEL,
      v: OPENCHAMBER_SDK_API_VERSION,
      type: "hello"
    });
    const send = (message, timeoutMs = requestTimeoutMs) => {
      if (disposed || target.parent === target) {
        return Promise.reject(new HostRequestError("HOST_UNAVAILABLE", "No host frame. This page is not in an iframe."));
      }
      return new Promise((resolve, reject) => {
        const timer2 = setTimeout(() => {
          pending.delete(message.id);
          reject(new HostRequestError("HOST_TIMEOUT", "Host did not answer in time."));
        }, timeoutMs);
        pending.set(message.id, { resolve, reject, timer: timer2 });
        post(message);
      });
    };
    const request = (message) => send(message).then(() => void 0);
    const envelope = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
    const notify = (message) => {
      if (!disposed && target.parent !== target)
        post(message);
    };
    const requestFileSave = () => notify({ ...envelope, type: "file-save" });
    const onSaveShortcut = (event) => {
      if (!isKeyEvent(event) || !isSaveShortcut(event))
        return;
      event.preventDefault();
      requestFileSave();
    };
    const onPopoverEscape = (event) => {
      if (!isKeyEvent(event) || event.key !== "Escape" || lastReady?.surface !== "popover" || !lastReady.popover)
        return;
      event.preventDefault();
      void closePopover(lastReady.popover.id, "escape").catch(() => void 0);
    };
    const reportPopoverActivity = () => {
      const popover = lastReady?.surface === "popover" ? lastReady.popover : void 0;
      if (!popover)
        return;
      const active2 = popoverPointerActive || popoverFocusActive;
      if (popoverActivityReported === active2)
        return;
      popoverActivityReported = active2;
      void setPopoverAnchorActive(popover.id, active2).catch(() => void 0);
    };
    const onPopoverPointerOver = () => {
      if (lastReady?.surface !== "popover" || popoverPointerActive)
        return;
      popoverPointerActive = true;
      reportPopoverActivity();
    };
    const onPopoverPointerOut = (event) => {
      if (lastReady?.surface !== "popover" || event.relatedTarget !== null || !popoverPointerActive)
        return;
      popoverPointerActive = false;
      reportPopoverActivity();
    };
    const onPopoverFocus = () => {
      if (lastReady?.surface !== "popover" || popoverFocusActive)
        return;
      popoverFocusActive = true;
      reportPopoverActivity();
    };
    const onPopoverBlur = () => {
      if (lastReady?.surface !== "popover" || !popoverFocusActive)
        return;
      popoverFocusActive = false;
      reportPopoverActivity();
    };
    const requireIdentity = (value, maximum = 1024) => {
      if (!value.trim() || value.length > maximum)
        throw new HostRequestError("HOST_REJECTED", `Identity must contain 1 to ${maximum} characters.`);
    };
    const readWorkspace = async (query) => {
      if (query.kind !== "projects")
        requireIdentity(query.projectId);
      const result = await send({ ...envelope, type: "workspace-read", id: nextId(ids), payload: query });
      if (!result || !("kind" in result) || !("state" in result) || result.kind !== query.kind) {
        throw new HostRequestError("HOST_REJECTED", "Host did not return workspace data.");
      }
      return result;
    };
    const subscribeWorkspace = async (query, listener) => {
      if (query.kind !== "projects")
        requireIdentity(query.projectId);
      const subscriptionId = nextId(ids);
      workspaceListeners.set(subscriptionId, listener);
      try {
        await request({ ...envelope, type: "workspace-subscribe", id: nextId(ids), payload: { subscriptionId, query } });
      } catch (error) {
        workspaceListeners.delete(subscriptionId);
        if (!disposed)
          post({ ...envelope, type: "workspace-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
        throw error;
      }
      return () => {
        if (!workspaceListeners.delete(subscriptionId) || disposed)
          return;
        post({ ...envelope, type: "workspace-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
      };
    };
    const subscribeShells = async (scope, listener) => {
      if (scope.kind === "session")
        requireIdentity(scope.sessionId);
      if (scope.kind === "project")
        requireIdentity(scope.projectId);
      const subscriptionId = nextId(ids);
      shellsListeners.set(subscriptionId, listener);
      try {
        await request({ ...envelope, type: "shells-subscribe", id: nextId(ids), payload: { subscriptionId, scope } });
      } catch (error) {
        shellsListeners.delete(subscriptionId);
        if (!disposed)
          post({ ...envelope, type: "shells-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
        throw error;
      }
      return () => {
        if (!shellsListeners.delete(subscriptionId) || disposed)
          return;
        post({ ...envelope, type: "shells-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
      };
    };
    const storage = async (payload) => {
      if ("key" in payload && (payload.key.length === 0 || payload.key.length > GUEST_STORAGE_KEY_MAX)) {
        throw new HostRequestError("HOST_REJECTED", "Storage key must contain 1 to 128 characters.");
      }
      if (payload.op === "set" && !isJsonValue(payload.value)) {
        throw new HostRequestError("HOST_REJECTED", "Storage values must be JSON.");
      }
      if (payload.op === "set" && new TextEncoder().encode(JSON.stringify(payload.value)).length > GUEST_STORAGE_VALUE_BYTES) {
        throw new HostRequestError("HOST_REJECTED", "Storage value exceeds 64 KiB.");
      }
      if (payload.scope === "device" && lastReady?.features?.deviceStorage !== true) {
        throw new HostRequestError("UNSUPPORTED", "This host does not support device storage.");
      }
      const result = await send({ ...envelope, type: "storage", id: nextId(ids), payload });
      if (!result || !("storage" in result) || result.op !== payload.op)
        throw new HostRequestError("HOST_REJECTED", "Host did not return storage data.");
      return result;
    };
    const closePopover = (id, reason2) => lastReady?.features?.popovers !== true && !(lastReady?.surface === "popover" && lastReady.popover?.id === id) ? Promise.reject(new HostRequestError("UNSUPPORTED", "This host does not support popovers.")) : request({ ...envelope, type: "popover-close", id: nextId(ids), payload: reason2 ? { id, reason: reason2 } : { id } });
    const setPopoverAnchorActive = (id, active2) => lastReady?.features?.popovers !== true && !(lastReady?.surface === "popover" && lastReady.popover?.id === id) ? Promise.reject(new HostRequestError("UNSUPPORTED", "This host does not support popovers.")) : request({ ...envelope, type: "popover-anchor", id: nextId(ids), payload: { id, active: active2 } });
    target.addEventListener("keydown", onPopoverEscape, true);
    target.addEventListener("pointerover", onPopoverPointerOver);
    target.addEventListener("pointermove", onPopoverPointerOver);
    target.addEventListener("pointerout", onPopoverPointerOut);
    target.addEventListener("focus", onPopoverFocus);
    target.addEventListener("blur", onPopoverBlur);
    return {
      onAction: (handler) => {
        actionHandler = handler;
        return () => {
          if (actionHandler === handler)
            actionHandler = null;
        };
      },
      listProjects: async () => {
        const result = await readWorkspace({ kind: "projects" });
        if (result.kind !== "projects")
          throw new HostRequestError("HOST_REJECTED", "Expected projects.");
        return result;
      },
      listWorktrees: async (projectId) => {
        const result = await readWorkspace({ kind: "worktrees", projectId });
        if (result.kind !== "worktrees")
          throw new HostRequestError("HOST_REJECTED", "Expected worktrees.");
        return result;
      },
      listSessions: async (projectId) => {
        const result = await readWorkspace({ kind: "sessions", projectId });
        if (result.kind !== "sessions")
          throw new HostRequestError("HOST_REJECTED", "Expected sessions.");
        return result;
      },
      onProjects: (listener) => subscribeWorkspace({ kind: "projects" }, (snapshot) => {
        if (snapshot.kind === "projects")
          listener(snapshot);
      }),
      onWorktrees: (projectId, listener) => subscribeWorkspace({ kind: "worktrees", projectId }, (snapshot) => {
        if (snapshot.kind === "worktrees")
          listener(snapshot);
      }),
      onSessions: (projectId, listener) => subscribeWorkspace({ kind: "sessions", projectId }, (snapshot) => {
        if (snapshot.kind === "sessions")
          listener(snapshot);
      }),
      onRunningShells: (scope, listener) => subscribeShells(scope, listener),
      readShellOutput: async (shellId, options2) => {
        requireIdentity(shellId, GUEST_SHELL_ID_MAX);
        const cursor = options2?.cursor;
        if (cursor !== void 0 && (!Number.isInteger(cursor) || cursor < 0)) {
          throw new HostRequestError("HOST_REJECTED", "Shell output cursor must be a non-negative integer.");
        }
        const tailBytes = options2?.tailBytes;
        if (tailBytes !== void 0 && (!Number.isInteger(tailBytes) || tailBytes < 1 || tailBytes > GUEST_SHELL_OUTPUT_TAIL_MAX)) {
          throw new HostRequestError("HOST_REJECTED", `Shell output tailBytes must be an integer between 1 and ${GUEST_SHELL_OUTPUT_TAIL_MAX}.`);
        }
        const result = await send({ ...envelope, type: "shell-output", id: nextId(ids), payload: { shellId, cursor, tailBytes } });
        const output = result;
        if (!output || typeof output.output !== "string" || !Number.isFinite(output.cursor)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return shell output.");
        }
        return output;
      },
      stopShell: async (shellId) => {
        requireIdentity(shellId, GUEST_SHELL_ID_MAX);
        const result = await send({ ...envelope, type: "shell-stop", id: nextId(ids), payload: { shellId } });
        if (result?.stopped !== true)
          throw new HostRequestError("HOST_REJECTED", "Host did not stop the shell.");
        return { stopped: true };
      },
      openSession: async (sessionId) => {
        requireIdentity(sessionId);
        await request({ ...envelope, type: "open-session", id: nextId(ids), payload: { sessionId } });
      },
      storage: {
        get: async (key, options2) => {
          const scope = deviceStorageScope(options2);
          const payload = { op: "get", key };
          if (scope)
            payload.scope = scope;
          const result = await storage(payload);
          return result.op === "get" && result.found ? result.value : void 0;
        },
        set: async (key, value, options2) => {
          const scope = deviceStorageScope(options2);
          const payload = { op: "set", key, value };
          if (scope)
            payload.scope = scope;
          await storage(payload);
        },
        delete: async (key, options2) => {
          const scope = deviceStorageScope(options2);
          const payload = { op: "delete", key };
          if (scope)
            payload.scope = scope;
          await storage(payload);
        },
        keys: async (options2) => {
          const scope = deviceStorageScope(options2);
          const payload = { op: "keys" };
          if (scope)
            payload.scope = scope;
          const result = await storage(payload);
          if (result.op !== "keys")
            throw new HostRequestError("HOST_REJECTED", "Expected storage keys.");
          return result.keys;
        }
      },
      onReady: (listener) => {
        readyListeners.add(listener);
        if (lastReady)
          listener(lastReady);
        return () => {
          readyListeners.delete(listener);
        };
      },
      onDirectory: (listener) => {
        directoryListeners.add(listener);
        if (lastReady)
          listener(lastReady.directory);
        return () => {
          directoryListeners.delete(listener);
        };
      },
      onSession: (listener) => {
        sessionListeners.add(listener);
        if (lastReady)
          listener(lastReady.session);
        return () => {
          sessionListeners.delete(listener);
        };
      },
      onSessionLifecycle: (listener) => {
        lifecycleListeners.add(listener);
        if (lastLifecycle)
          listener(lastLifecycle);
        return () => {
          lifecycleListeners.delete(listener);
        };
      },
      onConnection: (listener) => {
        connectionListeners.add(listener);
        if (lastReady)
          listener(lastReady.connection);
        return () => {
          connectionListeners.delete(listener);
        };
      },
      onSettings: (listener) => {
        settingsListeners.add(listener);
        if (lastReady)
          listener(lastReady.settings);
        return () => {
          settingsListeners.delete(listener);
        };
      },
      onItem: (listener) => {
        itemListeners.add(listener);
        if (lastReady)
          listener(lastReady.item);
        return () => {
          itemListeners.delete(listener);
        };
      },
      onStatusControl: (listener) => {
        statusControlListeners.add(listener);
        return () => {
          statusControlListeners.delete(listener);
        };
      },
      onPopoverClosed: (listener) => {
        popoverClosedListeners.add(listener);
        return () => {
          popoverClosedListeners.delete(listener);
        };
      },
      setStatusControls: (controls) => {
        if (lastReady?.features?.statusControls !== true) {
          return Promise.reject(new HostRequestError("UNSUPPORTED", "This host does not support status controls."));
        }
        if (!isGuestStatusControls(controls)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", "Status controls must have unique bounded ids and valid selected options."));
        }
        return request({ ...envelope, type: "status-controls", id: nextId(ids), payload: { controls } });
      },
      openPopover: (payload) => {
        if (lastReady?.features?.popovers !== true) {
          return Promise.reject(new HostRequestError("UNSUPPORTED", "This host does not support popovers."));
        }
        if (!isGuestPopoverRequest(payload)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", "Popover requests need bounded geometry and JSON data."));
        }
        return request({ ...envelope, type: "popover-open", id: nextId(ids), payload });
      },
      closePopover,
      setPopoverAnchorActive,
      onResolve: (handler) => {
        resolveHandler = handler;
        return () => {
          if (resolveHandler === handler)
            resolveHandler = null;
        };
      },
      toast: (payload) => {
        const message = payload.message.trim();
        if (!message || message.length > GUEST_TOAST_MAX) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", `Toast message must contain 1 to ${GUEST_TOAST_MAX} characters.`));
        }
        if (payload.copy && payload.copy !== true && (!payload.copy.text.length || payload.copy.text.length > GUEST_CLIPBOARD_TEXT_MAX)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", `Toast copy text must contain 1 to ${GUEST_CLIPBOARD_TEXT_MAX} characters.`));
        }
        return request({
          channel: OPENCHAMBER_SDK_CHANNEL,
          v: OPENCHAMBER_SDK_API_VERSION,
          type: "toast",
          id: nextId(ids),
          payload: { ...payload, message }
        });
      },
      openUrl: (url) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "open-url",
        id: nextId(ids),
        payload: { url }
      }),
      openCommit: (sha) => isGuestCommitSha(sha) ? request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "open-commit",
        id: nextId(ids),
        payload: { sha }
      }) : Promise.reject(new HostRequestError("HOST_REJECTED", "Commit id must be 7 to 64 hex characters.")),
      openSurface: (surfaceId) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "open-surface",
        id: nextId(ids),
        payload: { surfaceId }
      }),
      writeClipboard: (text) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "clipboard-write",
        id: nextId(ids),
        payload: { text }
      }),
      compose: (payload) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "compose",
        id: nextId(ids),
        payload
      }),
      attach: (payload) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "attach",
        id: nextId(ids),
        payload: clampAttachRequest(payload)
      }),
      startSession: async (payload) => {
        if (payload.projectId !== void 0)
          requireIdentity(payload.projectId);
        const worktree = payload.worktree;
        if (worktree && worktree !== true) {
          if (worktree.kind === "existing")
            requireIdentity(worktree.directory);
          else {
            if (worktree.name !== void 0)
              requireIdentity(worktree.name, 200);
            if (worktree.baseBranch !== void 0)
              requireIdentity(worktree.baseBranch, 200);
          }
        }
        const result = await send({
          channel: OPENCHAMBER_SDK_CHANNEL,
          v: OPENCHAMBER_SDK_API_VERSION,
          type: "start-session",
          id: nextId(ids),
          payload: clampStartSessionRequest(payload)
        }, options.requestTimeoutMs ?? 18e4);
        if (!isStartSessionResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return a session.");
        }
        return result;
      },
      prompt: (payload) => send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "prompt",
        id: nextId(ids),
        payload: clampPromptRequest(payload)
      }).then((result) => {
        if (!isPromptResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return a prompt result.");
        }
        return result;
      }),
      sessionLink: (payload) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "session-link",
        id: nextId(ids),
        payload: clampAttachRequest(payload)
      }),
      close: () => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "close",
        id: nextId(ids)
      }),
      oauthStart: () => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "oauth-start",
        id: nextId(ids)
      }),
      oauthDisconnect: () => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "oauth-disconnect",
        id: nextId(ids)
      }),
      request: (payload) => (isGuestRequestPath(payload.path) ? send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "request",
        id: nextId(ids),
        payload
      }) : rejectBadPath()).then((result) => {
        if (!isGuestRequestResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host request result was empty.");
        }
        return result;
      }),
      serviceRequest: (payload) => (isGuestRequestPath(payload.path) ? send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "service-request",
        id: nextId(ids),
        payload
      }) : rejectBadPath()).then((result) => {
        if (!isGuestRequestResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host service request result was empty.");
        }
        return result;
      }),
      serviceStatus: () => send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "service-status",
        id: nextId(ids)
      }).then((result) => {
        if (!isServiceStatusResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return service status.");
        }
        return result;
      }),
      readFile: (path) => (isGuestFilePath(path) ? send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "file-read",
        id: nextId(ids),
        payload: { path }
      }) : rejectBadFilePath()).then((result) => {
        if (!isFileReadResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return file content.");
        }
        return result;
      }),
      writeFile: (path, content) => {
        if (!isGuestFilePath(path)) {
          return rejectBadFilePath();
        }
        if (content.length > GUEST_FILE_CONTENT_MAX) {
          return Promise.reject(new HostRequestError("FILE_TOO_LARGE", `Content is over ${GUEST_FILE_CONTENT_MAX} characters.`));
        }
        return send({
          channel: OPENCHAMBER_SDK_CHANNEL,
          v: OPENCHAMBER_SDK_API_VERSION,
          type: "file-write",
          id: nextId(ids),
          payload: { path, content }
        }).then((result) => {
          if (!isFileWriteResult(result)) {
            throw new HostRequestError("HOST_REJECTED", "Host did not confirm the write.");
          }
          return result;
        });
      },
      listDir: (path) => (isGuestFilePath(path) ? send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "file-list",
        id: nextId(ids),
        payload: { path }
      }) : rejectBadFilePath()).then((result) => {
        if (!isFileListResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return directory entries.");
        }
        return result;
      }),
      stat: (path) => (isGuestFilePath(path) ? send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "file-stat",
        id: nextId(ids),
        payload: { path }
      }) : rejectBadFilePath()).then((result) => {
        if (!isFileStatResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return file status.");
        }
        return result;
      }),
      generate: (input) => {
        const prompt = input.prompt.trim();
        const system = input.system?.trim();
        if (prompt.length === 0 || prompt.length > GUEST_GENERATE_PROMPT_MAX) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", `Prompt must be 1 to ${GUEST_GENERATE_PROMPT_MAX} characters.`));
        }
        if (system !== void 0 && (system.length === 0 || system.length > GUEST_GENERATE_SYSTEM_MAX)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", `System prompt must be 1 to ${GUEST_GENERATE_SYSTEM_MAX} characters.`));
        }
        const maxOutputTokens = input.maxOutputTokens === void 0 ? void 0 : Math.min(GUEST_GENERATE_OUTPUT_TOKENS_MAX, Math.max(1, Math.floor(input.maxOutputTokens)));
        if (maxOutputTokens !== void 0 && !Number.isFinite(maxOutputTokens)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", "maxOutputTokens must be a number."));
        }
        const payload = { prompt };
        if (system !== void 0)
          payload.system = system;
        if (maxOutputTokens !== void 0)
          payload.maxOutputTokens = maxOutputTokens;
        return send({
          channel: OPENCHAMBER_SDK_CHANNEL,
          v: OPENCHAMBER_SDK_API_VERSION,
          type: "generate",
          id: nextId(ids),
          payload
        }, options.requestTimeoutMs ?? GUEST_GENERATE_TIMEOUT_MS).then((result) => {
          if (!isGenerateResult(result)) {
            throw new HostRequestError("HOST_REJECTED", "Host did not return generated text.");
          }
          return result;
        });
      },
      onLateGenerateResult: (listener) => {
        lateGenerateListeners.add(listener);
        for (const result of unclaimedLateGenerate.splice(0))
          emit([listener], result);
        listenForLateGenerate();
        return () => {
          lateGenerateListeners.delete(listener);
        };
      },
      setBadge: (count) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "badge",
        id: nextId(ids),
        payload: { count: clampBadgeCount(count) }
      }),
      setHeight: (height) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "resize",
        id: nextId(ids),
        payload: { height: clampFrameHeight(height) }
      }),
      onFileOpen: (listener) => {
        fileOpenListeners.add(listener);
        if (!saveShortcutInstalled) {
          saveShortcutInstalled = true;
          target.addEventListener("keydown", onSaveShortcut, true);
        }
        if (lastFile)
          listener(lastFile);
        return () => {
          fileOpenListeners.delete(listener);
        };
      },
      onFileSnapshot: (handler) => {
        fileSnapshotHandler = handler;
        return () => {
          if (fileSnapshotHandler === handler)
            fileSnapshotHandler = null;
        };
      },
      onFileSaved: (listener) => {
        fileSavedListeners.add(listener);
        return () => {
          fileSavedListeners.delete(listener);
        };
      },
      reportFileChange: (change) => notify({ ...envelope, type: "file-change", payload: { dirty: change.dirty, edited: change.edited } }),
      requestFileSave,
      reportFileUnsupported: () => notify({ ...envelope, type: "file-unsupported" }),
      dispose: () => {
        for (const subscriptionId of workspaceListeners.keys()) {
          post({ ...envelope, type: "workspace-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
        }
        workspaceListeners.clear();
        for (const subscriptionId of shellsListeners.keys()) {
          post({ ...envelope, type: "shells-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
        }
        shellsListeners.clear();
        disposed = true;
        resolveHandler = null;
        actionHandler = null;
        fileSnapshotHandler = null;
        fileOpenListeners.clear();
        fileSavedListeners.clear();
        if (saveShortcutInstalled)
          target.removeEventListener("keydown", onSaveShortcut, true);
        target.removeEventListener("message", onMessage);
        target.removeEventListener("keydown", onPopoverEscape, true);
        target.removeEventListener("pointerover", onPopoverPointerOver);
        target.removeEventListener("pointermove", onPopoverPointerOver);
        target.removeEventListener("pointerout", onPopoverPointerOut);
        target.removeEventListener("focus", onPopoverFocus);
        target.removeEventListener("blur", onPopoverBlur);
        for (const waiter of pending.values()) {
          clearTimeout(waiter.timer);
          waiter.reject(new HostRequestError("HOST_UNAVAILABLE", "Host client was disposed."));
        }
        pending.clear();
        readyListeners.clear();
        directoryListeners.clear();
        sessionListeners.clear();
        lifecycleListeners.clear();
        connectionListeners.clear();
        settingsListeners.clear();
        itemListeners.clear();
        statusControlListeners.clear();
        popoverClosedListeners.clear();
        lateGenerateListeners.clear();
        unclaimedLateGenerate.length = 0;
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/service-providers.js
  var BROWSER_CONTROL_ACTIONS = [
    "browser.open",
    "browser.snapshot",
    "browser.click",
    "browser.type",
    "browser.select",
    "browser.scroll",
    "browser.back",
    "browser.forward",
    "browser.inspect",
    "browser.capture",
    "browser.resize",
    "browser.close"
  ];
  var BROWSER_PROVIDER_IDLE_MS = 10 * 6e4;
  var CONTROL_ACTIONS = new Set(BROWSER_CONTROL_ACTIONS);
  var SOURCE_CONTROL_PROVIDER_IDLE_MS = 10 * 6e4;
  var NOTIFICATIONS_PROVIDER_IDLE_MS = 10 * 6e4;
  var TRACKER_PROVIDER_IDLE_MS = 10 * 6e4;

  // node_modules/@openchamber/sdk/dist/service-surface.js
  var SURFACE_CONTROLLERS = ["none", "agent", "user"];
  var CONTROLLERS = new Set(SURFACE_CONTROLLERS);

  // node_modules/@openchamber/sdk/dist/ui/theme.js
  var TOKEN_VARS = [
    ["--oc-bg", "background"],
    ["--oc-elevated", "elevated"],
    ["--oc-fg", "foreground"],
    ["--oc-muted", "muted"],
    ["--oc-subtle", "subtle"],
    ["--oc-border", "border"],
    ["--oc-hover", "hover"],
    ["--oc-selection", "selection"],
    ["--oc-focus", "focus"],
    ["--oc-primary", "primary"],
    ["--oc-muted-surface", "mutedSurface"],
    ["--oc-elevated-fg", "elevatedForeground"],
    ["--oc-active", "active"],
    ["--oc-selection-fg", "selectionForeground"],
    ["--oc-primary-fg", "primaryForeground"],
    ["--oc-primary-text", "primaryText"],
    ["--oc-success-text", "successText"],
    ["--oc-warning-text", "warningText"],
    ["--oc-error-text", "errorText"],
    ["--oc-info-text", "infoText"],
    ["--oc-success", "success"],
    ["--oc-warning", "warning"],
    ["--oc-error", "error"],
    ["--oc-info", "info"],
    ["--oc-font", "font"],
    ["--oc-mono", "mono"],
    ["--oc-radius", "radius"],
    ["--surface-background", "background"],
    ["--surface-elevated", "elevated"],
    ["--surface-foreground", "foreground"],
    ["--surface-muted-foreground", "muted"],
    ["--surface-subtle", "subtle"],
    ["--interactive-border", "border"],
    ["--interactive-hover", "hover"],
    ["--interactive-selection", "selection"],
    ["--interactive-focus-ring", "focus"],
    ["--primary", "primary"],
    ["--surface-muted", "mutedSurface"],
    ["--surface-elevated-foreground", "elevatedForeground"],
    ["--interactive-active", "active"],
    ["--interactive-selection-foreground", "selectionForeground"],
    ["--primary-foreground", "primaryForeground"],
    ["--primary-text", "primaryText"],
    ["--success-text", "successText"],
    ["--warning-text", "warningText"],
    ["--error-text", "errorText"],
    ["--info-text", "infoText"],
    ["--status-success", "success"],
    ["--status-warning", "warning"],
    ["--status-error", "error"],
    ["--status-info", "info"],
    ["--font-sans", "font"],
    ["--font-mono", "mono"],
    ["--radius", "radius"]
  ];
  var SYNTAX_TOKEN_VARS = [
    ["--oc-syntax-keyword", "--syntax-keyword", "syntaxKeyword"],
    ["--oc-syntax-string", "--syntax-string", "syntaxString"],
    ["--oc-syntax-number", "--syntax-number", "syntaxNumber"],
    ["--oc-syntax-function", "--syntax-function", "syntaxFunction"],
    ["--oc-syntax-type", "--syntax-type", "syntaxType"],
    ["--oc-syntax-comment", "--syntax-comment", "syntaxComment"],
    ["--oc-syntax-variable", "--syntax-variable", "syntaxVariable"],
    ["--oc-syntax-operator", "--syntax-operator", "syntaxOperator"]
  ];
  var applyHostTheme = (theme, root2) => {
    root2.style.colorScheme = theme.mode;
    for (const [name, key] of TOKEN_VARS) {
      root2.style.setProperty(name, theme.tokens[key]);
    }
    for (const [alias, hostName, key] of SYNTAX_TOKEN_VARS) {
      const value = theme.tokens[key] ?? "";
      root2.style.setProperty(alias, value);
      root2.style.setProperty(hostName, value);
    }
    root2.style.setProperty("font-family", theme.tokens.font);
    root2.style.setProperty("font-size", "0.875rem");
    root2.style.setProperty("line-height", "1.45");
    root2.style.setProperty("color", theme.tokens.foreground);
  };
  var applyHostReady = (ctx, root2) => {
    applyHostTheme(ctx.theme, root2);
    if (root2.dataset) {
      root2.dataset.ocSurface = ctx.surface;
      root2.dataset.ocTheme = ctx.theme.mode;
    }
  };

  // node_modules/@openchamber/sdk/dist/ui/style.js
  var OC_ALIAS = {
    "surface-background": "bg",
    "surface-elevated": "elevated",
    "surface-elevated-foreground": "elevated-fg",
    "surface-foreground": "fg",
    "surface-muted-foreground": "muted",
    "surface-muted": "muted-surface",
    "surface-subtle": "subtle",
    "interactive-border": "border",
    "interactive-hover": "hover",
    "interactive-active": "active",
    "interactive-selection": "selection",
    "interactive-selection-foreground": "selection-fg",
    "interactive-focus-ring": "focus",
    "primary": "primary",
    "primary-foreground": "primary-fg",
    "primary-text": "primary-text",
    "success-text": "success-text",
    "warning-text": "warning-text",
    "error-text": "error-text",
    "info-text": "info-text",
    "status-success": "success",
    "status-warning": "warning",
    "status-error": "error",
    "status-info": "info",
    "font-sans": "font",
    "font-mono": "mono",
    "radius": "radius"
  };
  var v = (name, fallback) => `var(--${name}, var(--oc-${OC_ALIAS[name]}, ${fallback}))`;
  var bg = v("surface-background", "transparent");
  var elevated = v("surface-elevated", "transparent");
  var elevatedFg = v("surface-elevated-foreground", "inherit");
  var fg = v("surface-foreground", "inherit");
  var muted = v("surface-muted-foreground", "gray");
  var secondary = v("surface-muted", "transparent");
  var border = v("interactive-border", "currentColor");
  var hover = v("interactive-hover", "transparent");
  var active = v("interactive-active", "transparent");
  var selection = v("interactive-selection", "transparent");
  var selectionFg = v("interactive-selection-foreground", "inherit");
  var primary = v("primary", "currentColor");
  var primaryText = v("primary-text", "inherit");
  var errorText = v("error-text", "inherit");
  var font = v("font-sans", "inherit");
  var mono = v("font-mono", "monospace");
  var radius = v("radius", "9px");
  var controlRadius = `calc(${radius} - 2px)`;
  var smallRadius = `calc(${radius} - 4px)`;
  var mix = (color, pct, base = "transparent") => `color-mix(in srgb, ${color} ${pct}%, ${base})`;
  var focusFill = `background-image: linear-gradient(${hover}, ${hover});`;
  var field = (edge, width = "0.5px") => `box-shadow: inset 0 0 0 ${width} ${edge}, var(--oc-sdk-field-lift);`;
  var raised = "border-color: var(--oc-sdk-edge); box-shadow: var(--oc-sdk-raised-lift);";
  var litButton = "box-shadow: var(--oc-sdk-lit);";
  var darkLift = `inset 0 0.5px 0 0 ${mix(fg, 8)}, 0 1px 2px 0 rgb(0 0 0 / 0.4)`;
  var THEME_VARS = `
:root {
  --oc-sdk-edge: ${mix(fg, 16)};
  --oc-sdk-field-bg: ${elevated};
  --oc-sdk-raised-bg: ${bg};
  --oc-sdk-field-lift: inset 0 1px 2px 0 rgb(0 0 0 / 0.04);
  --oc-sdk-raised-lift: 0 1px 1.5px 0 rgb(0 0 0 / 0.08);
  --oc-sdk-lit: inset 0 1px 0 0 rgb(255 255 255 / 0.2), 0 1px 1.5px 0 rgb(0 0 0 / 0.1);
  --oc-sdk-float-edge: rgb(0 0 0 / 0.14);
  --oc-sdk-float: inset 0 1px 0 0 rgb(255 255 255 / 0.7), 0 1px 2px -0.5px rgb(0 0 0 / 0.06), 0 4px 8px -2px rgb(0 0 0 / 0.08), 0 12px 20px -4px rgb(0 0 0 / 0.06);
}
:root[data-oc-theme="dark"] {
  --oc-sdk-edge: ${mix(fg, 14)};
  --oc-sdk-field-bg: ${mix(bg, 50, elevated)};
  --oc-sdk-raised-bg: ${elevated};
  --oc-sdk-field-lift: ${darkLift};
  --oc-sdk-raised-lift: ${darkLift};
  --oc-sdk-lit: ${darkLift};
  --oc-sdk-float-edge: rgb(0 0 0 / 0.55);
  --oc-sdk-float: inset 0 1px 0 0 rgb(255 255 255 / 0.04), inset 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 8px 16px 0 rgb(0 0 0 / 0.25), 0 4px 8px 0 rgb(0 0 0 / 0.25);
}`;
  var tone = (name) => {
    const color = v(`status-${name}`, "currentColor");
    return `
.oc-sdk[data-tone="${name}"], .oc-sdk [data-tone="${name}"] { --oc-sdk-tone: ${color}; --oc-sdk-tone-text: ${v(`${name}-text`, "inherit")}; }`;
  };
  var UI_SIZE_CSS = `
.oc-sdk { box-sizing: border-box; font-size: 0.875rem; line-height: 1.45; }
.oc-sdk *, .oc-sdk *::before, .oc-sdk *::after { box-sizing: border-box; }
/* :where() keeps the reset at zero specificity so every primitive class below overrides it. */
:where(.oc-sdk) :where(button, input, textarea), :where(button.oc-sdk, input.oc-sdk, textarea.oc-sdk) { font: inherit; color: inherit; margin: 0; }
:where(.oc-sdk) :where(button), :where(button.oc-sdk) { cursor: pointer; background: none; border: 0; padding: 0; }
.oc-sdk button:disabled, button.oc-sdk:disabled, .oc-sdk[aria-disabled="true"], .oc-sdk [aria-disabled="true"] { opacity: .5; pointer-events: none; }

.oc-sdk-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 32px; padding: 0 12px; border: 1px solid transparent; font-size: 0.875rem; font-weight: 500; line-height: 1; white-space: nowrap; }
.oc-sdk-btn[data-size="sm"] { gap: 6px; height: 28px; padding: 0 10px; font-size: 0.8125rem; }
.oc-sdk-btn[data-size="xs"] { gap: 4px; height: 24px; padding: 0 8px; font-size: 0.75rem; }
.oc-sdk-btn[data-loading="true"] { opacity: .5; pointer-events: none; }
.oc-sdk-btn > .oc-sdk-spinner-ring { width: 14px; height: 14px; }

.oc-sdk-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.oc-sdk-field-label { font-size: 0.8125rem; font-weight: 500; }
.oc-sdk-field-note { font-size: 0.75rem; }
.oc-sdk-input { display: block; width: 100%; min-width: 0; height: 32px; padding: 0 10px; border: 0; font-size: 0.875rem; line-height: 1.45; appearance: none; }
textarea.oc-sdk-input { height: auto; padding: 8px 10px; resize: vertical; }

.oc-sdk-search { position: relative; min-width: 0; }
.oc-sdk-search .oc-sdk-input { padding-left: 34px; padding-right: 34px; }
.oc-sdk-search-icon { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); pointer-events: none; }
.oc-sdk-search-clear { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); display: none; align-items: center; justify-content: center; width: 24px; height: 24px; }
.oc-sdk-search[data-active="true"] .oc-sdk-search-clear { display: inline-flex; }

.oc-sdk-select { position: relative; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.oc-sdk-trigger { display: inline-flex; align-items: center; gap: 6px; align-self: flex-start; width: auto; max-width: 100%; min-width: 0; height: 28px; padding: 0 10px; border: 1px solid transparent; font-size: 0.8125rem; text-align: left; }
.oc-sdk-trigger-value { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oc-sdk-trigger-chevron { flex: 0 0 auto; }
.oc-sdk-popup { position: fixed; z-index: 50; display: flex; flex-direction: column; gap: 2px; min-width: 160px; max-width: calc(100vw - 16px); max-height: min(320px, calc(100vh - 16px)); overflow: auto; padding: 4px; border: 1px solid transparent; }
.oc-sdk-popup-search { flex: 0 0 auto; padding: 2px 2px 4px; }
.oc-sdk-popup-search .oc-sdk-input { height: 28px; font-size: 0.8125rem; }
.oc-sdk-option { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; font-size: 0.8125rem; text-align: left; }
.oc-sdk-option-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oc-sdk-option-hint { flex: 0 0 auto; font-size: 0.75rem; }
.oc-sdk-option-check { flex: 0 0 auto; display: inline-flex; width: 14px; visibility: hidden; }
.oc-sdk-option[aria-selected="true"] > .oc-sdk-option-check { visibility: visible; }
.oc-sdk-popup-empty { padding: 8px; font-size: 0.8125rem; }

.oc-sdk-check { display: inline-flex; align-items: flex-start; gap: 8px; width: 100%; text-align: left; }
.oc-sdk-check-box { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; margin-top: 3px; border: 1px solid transparent; }
.oc-sdk-check-box > svg { display: none; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-box > svg { display: block; }
.oc-sdk-check-thumb { flex: 0 0 auto; position: relative; width: 36px; height: 20px; }
.oc-sdk-check-thumb::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; }
.oc-sdk-check-text { display: flex; flex-direction: column; min-width: 0; }
.oc-sdk-check-label { font-size: 0.875rem; }
.oc-sdk-check-desc { font-size: 0.75rem; }

.oc-sdk-tabs { display: inline-flex; gap: 2px; padding: 2px; max-width: 100%; overflow: auto; }
.oc-sdk-tab { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border: 1px solid transparent; font-size: 0.8125rem; font-weight: 500; white-space: nowrap; }
.oc-sdk-tab-count { font-size: 0.75rem; font-variant-numeric: tabular-nums; }

.oc-sdk-badge { display: inline-flex; align-items: center; padding: 1px 6px; font-size: 11px; font-weight: 500; line-height: 16px; white-space: nowrap; }

.oc-sdk-list { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.oc-sdk-row { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; text-align: left; }
.oc-sdk-row-lead { flex: 0 0 auto; width: 64px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.75rem; }
.oc-sdk-row-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.oc-sdk-row-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oc-sdk-row-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.75rem; }
.oc-sdk-row-meta { flex: 0 0 auto; font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.oc-sdk-list-empty { padding: 16px 8px; text-align: center; font-size: 0.8125rem; }

.oc-sdk-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 40px 16px; text-align: center; }
.oc-sdk-empty-title { margin: 0; font-size: 0.8125rem; font-weight: 600; }
.oc-sdk-empty-body { margin: 0; max-width: 32rem; font-size: 0.8125rem; }
.oc-sdk-empty-action { margin-top: 12px; }

@keyframes oc-sdk-spin { to { transform: rotate(360deg); } }
.oc-sdk-spinner { display: inline-flex; align-items: center; gap: 8px; font-size: 0.8125rem; }
.oc-sdk-spinner-ring { width: 16px; height: 16px; border: 2px solid transparent; animation: oc-sdk-spin .8s linear infinite; }
.oc-sdk-spinner[data-size="sm"] .oc-sdk-spinner-ring { width: 12px; height: 12px; }

.oc-sdk-banner { display: flex; align-items: flex-start; gap: 12px; padding: 8px 12px; border: 1px solid transparent; }
.oc-sdk-banner-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.oc-sdk-banner-title { font-size: 0.8125rem; font-weight: 500; }
.oc-sdk-banner-body { font-size: 0.8125rem; }
.oc-sdk-banner-action { flex: 0 0 auto; }

.oc-sdk-separator { display: flex; align-items: center; gap: 8px; width: 100%; margin: 8px 0; font-size: 0.75rem; }
.oc-sdk-separator::before, .oc-sdk-separator::after { content: ""; flex: 1 1 auto; height: 1px; }
.oc-sdk-separator[data-labeled="false"]::after { display: none; }
.oc-sdk-popup > .oc-sdk-separator { margin: 4px 0; }

.oc-sdk-progress { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.oc-sdk-progress-label { display: flex; justify-content: space-between; font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.oc-sdk-progress-track { height: 6px; overflow: hidden; }
.oc-sdk-progress-fill { height: 100%; transform-origin: left; transition: transform 200ms ease-out; }
.oc-sdk-progress-value { display: inline-flex; align-items: center; gap: 2px; }
.oc-sdk-progress[data-done="true"] .oc-sdk-progress-value { font-weight: 600; }

.oc-sdk-menu { position: relative; display: inline-flex; }

.oc-sdk-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.oc-sdk-text img { display: block; max-width: 100%; margin: 8px 0; }
`;
  var GUEST_UI_LOOK_CSS = `${THEME_VARS}
.oc-sdk { color: ${fg}; font-family: ${font}; }
.oc-sdk :focus-visible, .oc-sdk:focus-visible { outline: none; }
.oc-sdk :where(button, a[href], [role="button"], [role="tab"], [role="option"]):focus-visible, button.oc-sdk:focus-visible { ${focusFill} }
.oc-sdk-mono { font-family: ${mono}; }
.oc-sdk-muted { color: ${muted}; }
${tone("success")}${tone("warning")}${tone("error")}${tone("info")}
.oc-sdk[data-tone="primary"], .oc-sdk [data-tone="primary"] { --oc-sdk-tone: ${primary}; --oc-sdk-tone-text: ${primaryText}; }

.oc-sdk-btn { border-radius: ${controlRadius}; transition: background 150ms ease-out, color 150ms ease-out; }
.oc-sdk-btn[data-size="xs"] { border-radius: ${smallRadius}; }
.oc-sdk-btn[data-variant="default"] { color: ${primaryText}; background: ${mix(primary, 10, bg)}; border-color: ${mix(primary, 12)}; ${litButton} }
.oc-sdk-btn[data-variant="default"]:hover { background: ${mix(primary, 16, bg)}; }
.oc-sdk-btn[data-variant="default"]:active { background: ${mix(primary, 22, bg)}; box-shadow: none; }
.oc-sdk-btn[data-variant="secondary"] { background: ${secondary}; color: var(--oc-fg); }
.oc-sdk-btn[data-variant="secondary"]:hover { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-btn[data-variant="secondary"]:active { background-image: linear-gradient(${active}, ${active}); }
.oc-sdk-btn[data-variant="outline"] { background: var(--oc-sdk-raised-bg); color: ${elevatedFg}; ${raised} }
.oc-sdk-btn[data-variant="outline"]:hover { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-btn[data-variant="outline"]:active { background-image: linear-gradient(${active}, ${active}); box-shadow: none; }
.oc-sdk-btn[data-variant="ghost"] { background: transparent; }
.oc-sdk-btn[data-variant="ghost"]:hover { background: ${hover}; }
.oc-sdk-btn[data-variant="ghost"]:active { background: ${active}; }
.oc-sdk-btn[data-variant="destructive"] { --oc-sdk-tone: ${v("status-error", "red")}; color: ${errorText}; background: ${mix("var(--oc-sdk-tone)", 7, bg)}; border-color: ${mix("var(--oc-sdk-tone)", 12)}; ${litButton} }
.oc-sdk-btn[data-variant="destructive"]:hover { background: ${mix("var(--oc-sdk-tone)", 9, bg)}; }
.oc-sdk-btn[data-variant="destructive"]:active { background: ${mix("var(--oc-sdk-tone)", 11, bg)}; box-shadow: none; }

.oc-sdk-field-note { color: ${muted}; }
.oc-sdk-field[data-invalid="true"] .oc-sdk-field-note { color: ${errorText}; }
.oc-sdk-input { border-radius: ${controlRadius}; background: var(--oc-sdk-field-bg); color: ${elevatedFg}; ${field("var(--oc-sdk-edge)")} transition: background 150ms ease-out; }
.oc-sdk-input::placeholder { color: ${muted}; }
.oc-sdk-input:hover:not(:focus) { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-input:focus, .oc-sdk-input:focus-visible { ${field(mix(fg, 26), "1px")} }
.oc-sdk-field[data-invalid="true"] .oc-sdk-input, .oc-sdk-field[data-invalid="true"] .oc-sdk-input:focus { ${field(v("status-error", "red"), "1px")} }
.oc-sdk-input[data-mono="true"] { font-family: ${mono}; }

.oc-sdk-search-icon { color: ${muted}; }
.oc-sdk-search[data-active="true"] .oc-sdk-search-icon { color: ${primary}; }
.oc-sdk-search-clear { border-radius: ${smallRadius}; color: ${muted}; }
.oc-sdk-search-clear:hover { background: ${hover}; color: ${fg}; }

.oc-sdk-trigger { border-radius: ${controlRadius}; background: var(--oc-sdk-raised-bg); color: ${elevatedFg}; ${raised} transition: background 150ms ease-out; }
.oc-sdk-trigger:hover { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-trigger[aria-expanded="true"] { background-image: linear-gradient(${active}, ${active}); }
.oc-sdk-trigger-value[data-empty="true"] { color: ${muted}; }
.oc-sdk-trigger-chevron { color: ${muted}; }
/* The app's floating level: the glass edge (a hairline ring and a lit top line, dark outside and light inside in dark themes) over soft shadows. The outer ring is the border, over the page like the app's. */
.oc-sdk-popup { --surface-foreground: ${elevatedFg}; border-color: var(--oc-sdk-float-edge); border-radius: 12px; background: ${elevated}; background-clip: padding-box; color: ${elevatedFg}; box-shadow: var(--oc-sdk-float); }
.oc-sdk-option { border-radius: 8px; }
.oc-sdk-option[data-active="true"] { background: ${hover}; }
/* A selected option shows a check mark in the text colour, like the app's own pickers. Options without the mark come
   from bundles built before it existed and keep the selection fill as their only sign of the choice. */
.oc-sdk-option[aria-selected="true"]:not([data-mark]) { background: ${selection}; color: ${selectionFg}; }
.oc-sdk-option-check { color: ${fg}; }
.oc-sdk-option[data-destructive="true"] { color: ${errorText}; }
.oc-sdk-option[data-destructive="true"][data-active="true"] { background: ${mix(v("status-error", "red"), 10)}; }
.oc-sdk-option-hint { color: ${muted}; }
.oc-sdk-popup-empty { color: ${muted}; }

/* Checked stays neutral: the mark carries the state, and the primary colour stays with primary actions. */
.oc-sdk-check-box { border-color: ${border}; border-radius: 4px; color: ${fg}; transition: border-color 150ms ease-out; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-box { border-color: ${mix(fg, 60, border)}; }
.oc-sdk-check-thumb { border-radius: 9999px; background: ${border}; transition: background 150ms ease-out; }
.oc-sdk-check-thumb::after { border-radius: 9999px; background: ${bg}; transition: transform 150ms ease-out; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-thumb { background: ${primary}; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-thumb::after { transform: translateX(16px); }
.oc-sdk-check:focus-visible { box-shadow: none; }
.oc-sdk-check:focus-visible .oc-sdk-check-box, .oc-sdk-check:focus-visible .oc-sdk-check-thumb { ${focusFill} }
.oc-sdk-check-desc { color: ${muted}; }

.oc-sdk-tabs { border-radius: 10px; }
.oc-sdk-tabs[data-track="true"] { background: ${mix(fg, 4)}; box-shadow: inset 0 1px 2px 0 rgb(0 0 0 / 0.16); }
.oc-sdk-tab { border-radius: 8px; color: ${muted}; transition: color 150ms ease-out, background 150ms ease-out; }
.oc-sdk-tab:hover { color: ${fg}; }
.oc-sdk-tab[aria-selected="true"] { color: ${selectionFg}; background: ${selection}; border-color: ${border}; }
.oc-sdk-tabs[data-track="true"] .oc-sdk-tab[aria-selected="true"] { color: ${elevatedFg}; background: var(--oc-sdk-raised-bg); ${raised} }
.oc-sdk-tab-count { color: ${muted}; }

/* The app's neutral badge: a step of the text colour, the same in every theme. */
.oc-sdk-badge { border-radius: 9999px; background: ${mix(fg, 6)}; color: ${muted}; }
.oc-sdk-badge[data-tone] { color: var(--oc-sdk-tone-text, var(--oc-sdk-tone)); background: ${mix("var(--oc-sdk-tone)", 15)}; }

.oc-sdk-row { border-radius: 6px; transition: background 120ms ease-out; }
.oc-sdk-row:hover, .oc-sdk-row[data-active="true"] { background: ${hover}; }
.oc-sdk-row[aria-selected="true"] { background: ${selection}; color: ${selectionFg}; }
.oc-sdk-row-lead { font-family: ${mono}; color: ${muted}; }
.oc-sdk-row-sub { color: ${muted}; }
.oc-sdk-row-meta { color: ${muted}; }
.oc-sdk-row[aria-selected="true"] .oc-sdk-row-lead, .oc-sdk-row[aria-selected="true"] .oc-sdk-row-sub, .oc-sdk-row[aria-selected="true"] .oc-sdk-row-meta { color: inherit; opacity: .75; }
.oc-sdk-list-empty { color: ${muted}; }

.oc-sdk-empty-body { color: ${muted}; }

.oc-sdk-spinner { color: ${muted}; }
.oc-sdk-spinner-ring { border-color: ${border}; border-top-color: ${primary}; border-radius: 9999px; }

/* Set apart by its tint alone, like the app's banners. */
.oc-sdk-banner { border-color: transparent; border-radius: 8px; background: ${mix("var(--oc-sdk-tone)", 10)}; }
.oc-sdk-banner-title { color: var(--oc-sdk-tone-text, var(--oc-sdk-tone)); }
.oc-sdk-banner-body { color: ${muted}; }

.oc-sdk-separator { color: ${muted}; }
.oc-sdk-separator::before, .oc-sdk-separator::after { background: ${mix(border, 40)}; }

.oc-sdk-progress-label { color: ${muted}; }
/* The app's progress: a groove a step of the text colour, green once done. Older bundles mark done only through aria-valuenow. */
.oc-sdk-progress-track { border-radius: 9999px; background: ${mix(fg, 6)}; }
.oc-sdk-progress-fill { border-radius: 9999px; background: var(--oc-sdk-tone, ${primary}); }
.oc-sdk-progress-track[aria-valuenow="100"] > .oc-sdk-progress-fill:not([data-tone]) { background: ${v("status-success", "currentColor")}; }
.oc-sdk-progress[data-done="true"] .oc-sdk-progress-value { color: ${v("success-text", "inherit")}; }

.oc-sdk-text a { color: ${primaryText}; text-decoration: underline; text-underline-offset: 2px; }
.oc-sdk-text img { border-radius: 8px; border: 1px solid ${mix(border, 60)}; }
`;
  var UI_CSS = `
${GUEST_SCROLLBAR_CSS}
${UI_SIZE_CSS}
${GUEST_UI_LOOK_CSS}`;

  // service/settings.js
  var BAR_HEIGHTS = [3, 4, 5, 6, 8];
  var INTERVALS = [5, 10, 15, 30, 60];
  var DEFAULT_SETTINGS = Object.freeze({
    barHeight: 4,
    interval: 10,
    /** Gaps in the bar where each day since the reset ends. */
    dayMarks: true,
    /** Append fresh quota samples to the local history. */
    recordHistory: true,
    /** Provider ids to show; null follows the choice in OpenChamber's Usage section. */
    providers: null,
    /** Names of Claude Agent accounts by folder (`~/.claude`), shown after "Claude". */
    accountNames: Object.freeze({}),
    /** Hidden Claude accounts by the same real folder, independent of the provider choice. */
    hiddenAccounts: Object.freeze([]),
    /** Hidden limits of single models, by `modelKey`. The history keeps them. */
    hiddenModels: Object.freeze([])
  });
  var PROVIDER_ID = /^[a-z0-9][a-z0-9.-]{0,63}$/;
  var PROVIDERS_MAX = 64;
  var ACCOUNT_KEY = /^(~\/|\/)[^\0]{0,255}$/;
  var ACCOUNT_NAME_MAX = 40;
  var ACCOUNTS_MAX = 16;
  var MODEL_KEY = /^[a-z0-9][a-z0-9.-]{0,63}\/[^\0]{1,128}$/;
  var MODELS_MAX = 64;
  var pick = (value, allowed, fallback) => allowed.includes(value) ? value : fallback;
  var uniqueIds = (values, pattern, max) => [...new Set(values.filter((id) => typeof id === "string" && pattern.test(id)))].slice(0, max);
  var normalizeNames = (value) => {
    const names = {};
    if (!value || typeof value !== "object" || Array.isArray(value)) return names;
    for (const [key, name] of Object.entries(value)) {
      if (Object.keys(names).length >= ACCOUNTS_MAX) break;
      if (!ACCOUNT_KEY.test(key) || typeof name !== "string") continue;
      const trimmed = name.trim().slice(0, ACCOUNT_NAME_MAX).trim();
      if (trimmed) names[key] = trimmed;
    }
    return names;
  };
  var normalizeSettings = (value) => {
    const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    return {
      barHeight: pick(source.barHeight, BAR_HEIGHTS, DEFAULT_SETTINGS.barHeight),
      interval: pick(source.interval, INTERVALS, DEFAULT_SETTINGS.interval),
      dayMarks: typeof source.dayMarks === "boolean" ? source.dayMarks : DEFAULT_SETTINGS.dayMarks,
      recordHistory: typeof source.recordHistory === "boolean" ? source.recordHistory : DEFAULT_SETTINGS.recordHistory,
      providers: Array.isArray(source.providers) ? uniqueIds(source.providers, PROVIDER_ID, PROVIDERS_MAX) : null,
      accountNames: normalizeNames(source.accountNames),
      hiddenAccounts: Array.isArray(source.hiddenAccounts) ? uniqueIds(source.hiddenAccounts, ACCOUNT_KEY, ACCOUNTS_MAX) : [],
      hiddenModels: Array.isArray(source.hiddenModels) ? uniqueIds(source.hiddenModels, MODEL_KEY, MODELS_MAX) : []
    };
  };

  // src/i18n.js
  var plural = (count, one, other) => count === 1 ? one : other;
  var de = {
    locale: "de",
    loading: "Lade Nutzungswerte \u2026",
    none: "Keiner deiner Anbieter meldet ein 7-Tage-Limit.",
    allHidden: "Alle Eintr\xE4ge sind ausgeblendet. In den Einstellungen der Erweiterung kannst du sie wieder einblenden.",
    windows: { "5h": "5-Stunden-Limit", "7d": "7-Tage-Limit", weekly: "W\xF6chentlich" },
    active: "aktiv",
    activeHint: "Neue Anfragen von OpenCode laufen gerade \xFCber dieses Konto.",
    idle: "frei, seit dem Reset unbenutzt",
    resting: (time) => `Stand der letzten Antwort: ${time}`,
    signIn: {
      again: "Neu anmelden, falls n\xF6tig:",
      hint: "Eine Anmeldung bei Claude l\xE4uft nach einiger Zeit ab. Bei einem Konto, das ruht, f\xE4llt das erst mit der n\xE4chsten Anfrage auf. Der Befehl geh\xF6rt ins Terminal.",
      copy: "kopieren",
      copyHint: "Den Befehl kopieren. Im Terminal ausgef\xFChrt, meldet er dieses Konto wieder an.",
      copied: "Befehl kopiert. F\xFChre ihn im Terminal aus.",
      copyFailed: "Kopieren hat nicht geklappt. Markiere den Befehl und kopiere ihn von Hand."
    },
    today: "heute",
    tomorrow: "morgen",
    ok: "reicht",
    tight: "wird knapp",
    untilReset: (percent) => `Prognose ${percent} bis zum Reset`,
    projected: (percent) => `Prognose ${percent}`,
    runsOut: (when) => `leer ab ${when}`,
    exhausted: "Limit erreicht",
    early: (when) => `Prognose ab ${when}`,
    reset: "Zur\xFCckgesetzt, neue Werte folgen",
    unknown: "Keine Prognose m\xF6glich",
    updated: (time) => `Stand ${time}`,
    refresh: "Neu laden",
    refreshFailed: "Neu laden fehlgeschlagen",
    stale: (time) => `Werte von ${time}, neu laden fehlgeschlagen`,
    unavailable: (reason2) => `Werte nicht abrufbar: ${reason2}`,
    duration: (hours) => {
      const days = Math.floor(hours / 24);
      const rest = hours % 24;
      if (days === 0) return `${rest} Std.`;
      const dayText = `${days} ${plural(days, "Tag", "Tage")}`;
      return rest === 0 ? dayText : `${dayText} ${rest} Std.`;
    },
    tooltip: {
      pace: (used, elapsed) => `${used} verbraucht, ${elapsed} der Woche sind vorbei.`,
      paceShort: (used, elapsed) => `${used} verbraucht, ${elapsed} der f\xFCnf Stunden sind vorbei.`,
      projection: (projected, reset) => `Im selben Tempo sind es ${projected} beim Reset (${reset}).`,
      runsOut: (when, gap) => `Im selben Tempo ist das Limit ab ${when} leer, ${gap} vor dem Reset.`,
      early: (when) => `Die Prognose beginnt ${when}, einen Tag nach dem Reset. Vorher sagt das Tempo zu wenig \xFCber die Woche.`,
      earlyShort: (when) => `Die Prognose beginnt ${when}. Vorher sagt das Tempo zu wenig \xFCber die f\xFCnf Stunden.`,
      exhausted: "Das Limit ist aufgebraucht.",
      resetAt: (reset) => `Reset: ${reset}.`,
      reset: "Die Woche hat neu begonnen. Die n\xE4chste Abfrage zeigt die neuen Werte.",
      idle: "Seit dem letzten Reset lief nichts \xFCber dieses Konto.",
      idleShort: "Das neue Fenster beginnt mit der n\xE4chsten Anfrage.",
      unknown: "OpenChamber meldet f\xFCr dieses Limit keinen Anteil oder keinen Reset-Zeitpunkt.",
      mark: "Der Strich zeigt, wie viel bei gleichm\xE4\xDFiger Nutzung bis jetzt dran w\xE4re.",
      day: (day, days, budget) => `Tag ${day} von ${days}; verbraucht ist das Budget von ${budget} Tagen.`,
      passive: (time) => `Aus der letzten Antwort \xFCber dieses Konto in OpenCode (${time}). Nutzung au\xDFerhalb von OpenCode zeigt erst die n\xE4chste Antwort.`
    },
    reasons: {
      timeout: "keine Antwort in 15 Sekunden",
      unreachable: "OpenChamber antwortet nicht",
      denied: "OpenChamber verlangt eine Anmeldung",
      provider: "Fehler beim Anbieter",
      database: "die Datenbank von OpenCode ist nicht lesbar",
      unused: "keine Antwort \xFCber dieses Konto gefunden",
      failed: "unbekannter Fehler"
    },
    errors: {
      service: "Der Dienst der Erweiterung antwortet gerade nicht. Ein neuer Versuch folgt.",
      settings: "Die Einstellungen von OpenChamber sind nicht lesbar.",
      port: "Der lokale Port von OpenChamber ist unbekannt.",
      unreachable: "OpenChamber antwortet nicht. Ein neuer Versuch folgt.",
      timeout: "OpenChamber antwortet zu langsam. Ein neuer Versuch folgt.",
      denied: "\xD6ffne rechts \u201ELimit-Prognose\u201C und verbinde OpenChamber mit deinem Desktop-Passwort.",
      unsupported: "OpenChamber verlangt eine Anmeldung. Ist ein Passwort f\xFCr die Oberfl\xE4che gesetzt? Anmelden kann sich die Erweiterung nur unter Linux.",
      password: "OpenChamber hat das Desktop-Passwort abgelehnt. Bitte erneut eingeben.",
      keyring: "Der Linux-Schl\xFCsselbund ist gesperrt oder nicht verf\xFCgbar. Bitte entsperren und erneut pr\xFCfen.",
      packages: "F\xFCr die Anmeldung fehlen Pakete: python3-gi und gir1.2-secret-1.",
      desktop: "Der lokale OpenChamber-Desktop konnte nicht best\xE4tigt werden. Bitte OpenChamber neu starten.",
      helper: "Die Anmeldehilfe der Erweiterung startet nicht. Ist Python 3 installiert?",
      busy: "Die Verbindung wird gerade ge\xE4ndert.",
      rate: "Zu viele Anfragen. Bitte etwas warten und erneut versuchen.",
      failed: "Die Nutzungswerte sind nicht abrufbar. Ein neuer Versuch folgt."
    },
    panel: {
      password: "Desktop-Passwort",
      connect: "Verbinden",
      disconnect: "Zugang trennen",
      retry: "Verbindung pr\xFCfen",
      accessHint: "Mit Desktop-Passwort braucht die Prognose einmal eine Anmeldung. Im Linux-Schl\xFCsselbund bleibt nur der widerrufbare Ger\xE4teschl\xFCssel. Er gilt f\xFCr OpenChamber insgesamt.",
      connected: "Die Prognose ist \xFCber den Linux-Schl\xFCsselbund verbunden.",
      intro: "Einstellungen f\xFCr den Abschnitt \u201ELimit-Prognose\u201C im Arbeitsstatus-Panel. \xC4nderungen gelten sofort.",
      providers: "Anbieter",
      providersHint: "Der Abschnitt zeigt davon nur Anbieter, die ein 7-Tage-Limit melden.",
      following: "Zurzeit dieselbe Auswahl wie im Abschnitt \u201ENutzung\u201C.",
      followUsage: "Auswahl aus \u201ENutzung\u201C \xFCbernehmen",
      noWeekly: "meldet kein 7-Tage-Limit",
      providersUnavailable: (reason2) => `Anbieter nicht abrufbar: ${reason2}`,
      accounts: "Claude-Konten",
      accountsHint: "Ist \u201EClaude\u201C oben ausgew\xE4hlt, erscheinen hier angehakte Konten in der Prognose. OpenCode kann weiterhin alle Konten nutzen.",
      accountPlaceholder: "Name, etwa Max",
      modelLimits: "Modell-Limits",
      modelLimitsHint: "Eigene Wochenlimits einzelner Modelle. Ohne H\xE4kchen fehlen sie in der Prognose, der Verlauf l\xE4uft weiter.",
      display: "Darstellung",
      barHeight: "Leistenh\xF6he",
      barHeightOption: (px) => px === 4 ? `${px} px, wie \u201EKontext\u201C` : `${px} px`,
      dayMarks: "Tagesmarken",
      dayMarksHint: "L\xFCcken teilen die Leiste in die sieben Tage seit dem Reset.",
      reading: "Aktualisierung",
      interval: "Neu laden alle",
      intervalOption: (minutes) => `${minutes} Minuten`,
      intervalHint: "Jede Abfrage geht bis zum Anbieter durch. K\xFCrzere Abst\xE4nde bedeuten mehr Anfragen dort.",
      recordHistory: "Verlauf dauerhaft speichern",
      recordHistoryHint: "Speichert Verbrauch, Reset und Prognose lokal bei \xC4nderungen, sonst etwa st\xFCndlich. Ausschalten beendet die Aufzeichnung und beh\xE4lt bisherige Eintr\xE4ge.",
      legend: "So liest du die Leiste",
      legendItems: [
        "Volle Farbe: schon verbraucht.",
        "Helle Verl\xE4ngerung: was bis zum Reset noch dazukommt, wenn du im bisherigen Tempo weiterarbeitest. Das Tempo ist der Durchschnitt seit dem letzten Reset, N\xE4chte und Pausen eingerechnet.",
        "Strich: wie viel bei gleichm\xE4\xDFiger Nutzung bis jetzt dran w\xE4re. Liegt die F\xFCllung links davon, reicht das Limit. Er steht auch auf einer vollen Leiste: Was rechts davon liegt, ist die Zeit bis zum Reset.",
        "L\xFCcken (Tagesmarken): teilen die Leiste in die sieben Tage seit dem Reset, jeder Abschnitt ist das Budget eines Tages. Der Strich steht im Abschnitt des laufenden Tages. Reicht die F\xFCllung \xFCber dessen Ende hinaus, nutzt du schon das Budget der folgenden Tage.",
        "Gr\xFCn reicht (Prognose unter 85 %), Gelb wird knapp (85 bis 100 %), Rot reicht nicht. Am ersten Tag nach einem Reset gibt es noch keine Prognose, die Leiste ist dann grau."
      ],
      saveFailed: "Speichern fehlgeschlagen. W\xE4hl den Wert noch einmal, um es erneut zu versuchen.",
      serviceDown: "Der Dienst der Erweiterung antwortet nicht."
    }
  };
  var en = {
    locale: "en",
    loading: "Loading usage \u2026",
    none: "None of your providers reports a 7-day limit.",
    allHidden: "All entries are hidden. Show them again in the extension settings.",
    windows: { "5h": "5-Hour Limit", "7d": "7-Day Limit", weekly: "Weekly" },
    active: "active",
    activeHint: "New requests from OpenCode run on this account right now.",
    idle: "free, unused since the reset",
    resting: (time) => `As of its last reply: ${time}`,
    signIn: {
      again: "Sign in again if needed:",
      hint: "A Claude login runs out after some time. On an account at rest this shows only with its next request. The command is for a terminal.",
      copy: "copy",
      copyHint: "Copy the command. Run in a terminal, it signs this account in again.",
      copied: "Command copied. Run it in a terminal.",
      copyFailed: "Copying did not work. Select the command and copy it yourself."
    },
    today: "today",
    tomorrow: "tomorrow",
    ok: "lasts",
    tight: "gets tight",
    untilReset: (percent) => `Forecast ${percent} at reset`,
    projected: (percent) => `Forecast ${percent}`,
    runsOut: (when) => `runs out ${when}`,
    exhausted: "Limit reached",
    early: (when) => `Forecast from ${when}`,
    reset: "Reset, new values follow",
    unknown: "No forecast possible",
    updated: (time) => `As of ${time}`,
    refresh: "Refresh",
    refreshFailed: "Refresh failed",
    stale: (time) => `Values from ${time}, refresh failed`,
    unavailable: (reason2) => `Usage unavailable: ${reason2}`,
    duration: (hours) => {
      const days = Math.floor(hours / 24);
      const rest = hours % 24;
      if (days === 0) return `${rest} h`;
      return rest === 0 ? `${days} d` : `${days} d ${rest} h`;
    },
    tooltip: {
      pace: (used, elapsed) => `${used} used, ${elapsed} of the week has passed.`,
      paceShort: (used, elapsed) => `${used} used, ${elapsed} of the five hours have passed.`,
      projection: (projected, reset) => `At this pace it reaches ${projected} at the reset (${reset}).`,
      runsOut: (when, gap) => `At this pace the limit runs out ${when}, ${gap} before the reset.`,
      early: (when) => `The forecast starts ${when}, one day after the reset. Before that the pace says too little about the week.`,
      earlyShort: (when) => `The forecast starts ${when}. Before that the pace says too little about the five hours.`,
      exhausted: "The limit is used up.",
      resetAt: (reset) => `Reset: ${reset}.`,
      reset: "A new week has begun. The next reading shows its values.",
      idle: "Nothing has run on this account since the last reset.",
      idleShort: "The new window begins with its next request.",
      unknown: "OpenChamber reports no share or no reset time for this limit.",
      mark: "The mark shows how much an even pace would have used by now.",
      day: (day, days, budget) => `Day ${day} of ${days}; the use equals ${budget} days of budget.`,
      passive: (time) => `From this account's last reply in OpenCode (${time}). Use outside OpenCode shows with its next reply.`
    },
    reasons: {
      timeout: "no answer within 15 seconds",
      unreachable: "OpenChamber does not answer",
      denied: "OpenChamber asks for a sign-in",
      provider: "provider error",
      database: "OpenCode's database cannot be read",
      unused: "no reply through this account found",
      failed: "unknown error"
    },
    errors: {
      service: "The extension service does not answer right now. It will try again.",
      settings: "OpenChamber settings cannot be read.",
      port: "The local port of OpenChamber is unknown.",
      unreachable: "OpenChamber does not answer. It will try again.",
      timeout: "OpenChamber answers too slowly. It will try again.",
      denied: "Open \u201CLimit-Prognose\u201D in the right sidebar and connect with your OpenChamber desktop password.",
      unsupported: "OpenChamber asks for a sign-in. Is a UI password set? The extension can only sign in on Linux.",
      password: "OpenChamber rejected the desktop password. Please enter it again.",
      keyring: "The Linux keyring is locked or unavailable. Unlock it and check the connection again.",
      packages: "Signing in needs two missing packages: python3-gi and gir1.2-secret-1.",
      desktop: "Could not verify the local OpenChamber desktop. Please restart OpenChamber.",
      helper: "The sign-in helper of the extension does not start. Is Python 3 installed?",
      busy: "Another connection change is in progress.",
      rate: "Too many requests. Please wait a while and try again.",
      failed: "The usage cannot be read. It will try again."
    },
    panel: {
      password: "Desktop password",
      connect: "Connect",
      disconnect: "Disconnect",
      retry: "Check connection",
      accessHint: "With a desktop password the forecast needs to sign in once. Only the revocable device key stays in the Linux keyring. It grants access to all of OpenChamber.",
      connected: "The forecast is connected through the Linux keyring.",
      intro: "Settings for the Limit-Prognose section in the Work Status panel. Changes apply at once.",
      providers: "Providers",
      providersHint: "The section shows only those that report a 7-day limit.",
      following: "Currently the same choice as in the Usage section.",
      followUsage: "Use the choice from Usage",
      noWeekly: "reports no 7-day limit",
      providersUnavailable: (reason2) => `Providers unavailable: ${reason2}`,
      accounts: "Claude accounts",
      accountsHint: "When Claude is selected above, checked accounts appear in the forecast. OpenCode can still use all accounts.",
      accountPlaceholder: "Name, such as Max",
      modelLimits: "Model limits",
      modelLimitsHint: "Separate weekly limits of single models. Unchecked ones leave the forecast, the history keeps them.",
      display: "Display",
      barHeight: "Bar height",
      barHeightOption: (px) => px === 4 ? `${px} px, like Context` : `${px} px`,
      dayMarks: "Day marks",
      dayMarksHint: "Gaps split the bar into the seven days since the reset.",
      reading: "Updates",
      interval: "Refresh every",
      intervalOption: (minutes) => `${minutes} minutes`,
      intervalHint: "Every reading reaches the provider. Shorter intervals mean more requests there.",
      recordHistory: "Keep usage history",
      recordHistoryHint: "Saves usage, reset times and forecasts locally when limits change, otherwise about once an hour. Turning this off stops recording and keeps existing entries.",
      legend: "Reading the bar",
      legendItems: [
        "Solid colour: used so far.",
        "Light extension: what the current pace adds until the reset. The pace is the average since the last reset, nights and breaks included.",
        "Mark: how much an even pace would have used by now. A fill left of it means the limit lasts. It stands on a full bar too: what lies right of it is the time until the reset.",
        "Gaps (day marks): split the bar into the seven days since the reset; each part is one day's budget. The mark stands in the part of the current day. A fill past its end already uses the budget of the days ahead.",
        "Green lasts (forecast below 85%), yellow gets tight (85 to 100%), red runs out. The first day after a reset has no forecast yet, and the bar is grey."
      ],
      saveFailed: "Saving failed. Choose again to retry.",
      serviceDown: "The extension service does not answer."
    }
  };
  var messagesFor = (locale) => String(locale ?? "").toLowerCase().startsWith("de") ? de : en;

  // src/refresh-label.js
  var SYMBOLS = ["\u{1F5D8}", "\u21BB"];
  var MISSING = "\u{10FFFF}";
  var refreshLabel = (word, pen = document.createElement("canvas").getContext("2d")) => {
    if (!pen) return word;
    pen.font = "32px sans-serif";
    const shape = (text) => {
      const size = pen.measureText(text);
      return [size.width, size.actualBoundingBoxLeft, size.actualBoundingBoxRight, size.actualBoundingBoxAscent, size.actualBoundingBoxDescent].join();
    };
    const box = shape(MISSING);
    return SYMBOLS.find((symbol) => shape(symbol) !== box) ?? word;
  };

  // service/forecast.js
  var WEEK_MS = 7 * 24 * 60 * 60 * 1e3;
  var FIVE_HOURS_MS = 5 * 60 * 60 * 1e3;
  var MIN_ELAPSED_MS = 24 * 60 * 60 * 1e3;
  var WEEK_TOLERANCE_MS = 60 * 60 * 1e3;
  var SHORT_TOLERANCE_MS = 10 * 60 * 1e3;
  var NO_FORECAST = { elapsedPercent: null, projectedPercent: null, exhaustAt: null, forecastFrom: null };
  var elapsedMs = ({ resetAt, windowMs }, at) => Math.max(0, windowMs - (resetAt - at));
  var windowAt = (window2, now) => {
    if (window2.usedPercent === null || window2.resetAt === null) return window2;
    if (window2.resetAt <= now) return { ...window2, ...NO_FORECAST, status: "reset" };
    return { ...window2, elapsedPercent: elapsedMs(window2, now) / window2.windowMs * 100 };
  };

  // src/day-marks.js
  var DAY_MS = 24 * 60 * 60 * 1e3;
  var WEEK_MS2 = 7 * DAY_MS;
  var END_LEEWAY_MS = 60 * 60 * 1e3;
  var dayFractions = (windowMs = WEEK_MS2) => {
    const length = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : WEEK_MS2;
    const fractions = [];
    for (let at = DAY_MS; at < length - END_LEEWAY_MS; at += DAY_MS) fractions.push(at / length);
    return fractions;
  };
  var FULL_LAYER = "linear-gradient(#000 0 0)";
  var dayMaskImage = (fractions) => {
    if (fractions.length === 0) return null;
    const half = "var(--lp-day-gap, 1px) / 2";
    const gaps = fractions.map((fraction) => {
      const at = `${(fraction * 100).toFixed(4)}%`;
      return `linear-gradient(to right, transparent calc(${at} - ${half}), #000 0 calc(${at} + ${half}), transparent 0)`;
    });
    return [...gaps, FULL_LAYER].join(", ");
  };
  var dayProgress = ({ usedPercent, elapsedPercent, windowMs }) => {
    if (typeof usedPercent !== "number" || typeof elapsedPercent !== "number") return null;
    const length = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : WEEK_MS2;
    const days = Math.round(length / DAY_MS);
    return {
      day: Math.min(days, Math.floor(elapsedPercent * length / (100 * DAY_MS)) + 1),
      days,
      // One division at the end keeps round numbers round (20% of a week is 1.4 days, not 1.4000000000000001).
      budgetDays: usedPercent * length / (100 * DAY_MS)
    };
  };

  // src/format.js
  var formatPercent = (value) => `${Math.round(value)}%`;
  var sameDay = (a, b) => a.toDateString() === b.toDateString();
  var formatTime = (ms, messages2) => new Date(ms).toLocaleTimeString(messages2.locale, { hour: "numeric", minute: "2-digit" });
  var weekdayTime = (ms, messages2) => new Date(ms).toLocaleString(messages2.locale, { weekday: "short", hour: "numeric", minute: "2-digit" });
  var formatReset = (ms, now, messages2) => {
    const date = new Date(ms);
    if (sameDay(date, new Date(now))) return formatTime(ms, messages2);
    return date.toLocaleString(messages2.locale, { month: "short", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" });
  };
  var formatMoment = (ms, now, messages2) => {
    const date = new Date(ms);
    const today = new Date(now);
    if (sameDay(date, today)) return `${messages2.today}, ${formatTime(ms, messages2)}`;
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    if (sameDay(date, tomorrow)) return `${messages2.tomorrow}, ${formatTime(ms, messages2)}`;
    return weekdayTime(ms, messages2);
  };
  var WEEKDAY_MS = 6 * 24 * 60 * 60 * 1e3;
  var formatStamp = (ms, now, messages2) => {
    if (now - ms > WEEKDAY_MS) return formatReset(ms, now, messages2);
    return sameDay(new Date(ms), new Date(now)) ? formatTime(ms, messages2) : weekdayTime(ms, messages2);
  };
  var displayModelName = (name) => {
    const slash = name.indexOf("/");
    if (slash !== -1 && ["gemini", "antigravity"].includes(name.slice(0, slash))) return name.slice(slash + 1);
    return name;
  };
  var formatDuration = (ms, messages2) => messages2.duration(Math.max(1, Math.round(ms / 36e5)));

  // src/logos.js
  var PROVIDER_LOGOS = {
    "claude": '<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg"> <path d="M26.9568 9.88184H22.1265L30.7753 31.7848H35.4917L26.9568 9.88184ZM13.028 9.88184L4.4917 31.7848H9.32203L11.2305 27.1793H20.2166L22.0126 31.6724H26.8444L18.0832 9.88184H13.028ZM12.5783 23.1361L15.4987 15.3853L18.5315 23.1361H12.5783Z" fill="currentColor"/> </svg>',
    "codex": '<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg"> <path d="M32.8377 17.282C33.2127 16.25 33.3072 15.218 33.2127 14.1875C33.1197 13.1571 32.7447 12.1251 32.2752 11.1876C31.4322 9.78209 30.2127 8.6571 28.8072 8.0001C27.3072 7.34461 25.7127 7.15711 24.1197 7.53211C23.3698 6.78212 22.5253 6.12512 21.5878 5.65713C20.6503 5.18913 19.5253 5.00013 18.4948 5.00013C16.8851 4.99074 15.3125 5.48246 13.9948 6.40712C12.6824 7.34311 11.7449 8.6571 11.2754 10.1571C10.1504 10.4376 9.21289 10.9071 8.27539 11.4696C7.4324 12.1251 6.77541 12.9696 6.21291 13.8126C5.36992 15.2195 5.08792 16.8125 5.27542 18.407C5.46399 19.9968 6.11605 21.496 7.1504 22.718C6.79608 23.7086 6.66795 24.7659 6.77541 25.8124C6.86991 26.8444 7.2449 27.8749 7.7129 28.8124C8.55739 30.2194 9.77538 31.3444 11.1824 31.9999C12.6824 32.6569 14.2753 32.8444 15.8698 32.4694C16.6198 33.2194 17.4628 33.8749 18.4003 34.3444C19.3378 34.8139 20.4628 34.9999 21.4948 34.9999C23.1043 35.0097 24.6769 34.5185 25.9947 33.5944C27.3072 32.6569 28.2447 31.3444 28.7127 29.8444C29.7719 29.6432 30.7682 29.1934 31.6197 28.5319C32.4627 27.8749 33.2127 27.1249 33.6822 26.1874C34.5251 24.7819 34.8071 23.1875 34.6196 21.5945C34.4322 20 33.8697 18.5015 32.8377 17.282ZM21.5878 33.0304C20.0878 33.0304 18.9628 32.5609 17.9323 31.7179C17.9323 31.7179 18.0253 31.6234 18.1198 31.6234L24.1197 28.1554C24.2862 28.0803 24.4196 27.9469 24.4947 27.7804C24.5698 27.636 24.6021 27.4731 24.5877 27.3109V18.875L27.1197 20.375V27.3124C27.1455 28.0547 27.0215 28.7945 26.755 29.4878C26.4885 30.181 26.085 30.8134 25.5687 31.3473C25.0523 31.8811 24.4337 32.3054 23.7497 32.5949C23.0658 32.8843 22.3305 33.0314 21.5878 33.0304ZM9.49488 27.8749C8.83789 26.7499 8.55739 25.4374 8.83789 24.125C8.83789 24.125 8.93239 24.2195 9.02539 24.2195L15.0253 27.6874C15.1693 27.7638 15.3325 27.7966 15.4948 27.7819C15.6823 27.7819 15.8698 27.7819 15.9628 27.6874L23.2753 23.4695V26.3749L17.1823 29.9374C16.5506 30.3042 15.8527 30.5427 15.1287 30.6393C14.4046 30.7358 13.6686 30.6884 12.9629 30.4999C11.4629 30.1249 10.2449 29.1874 9.49488 27.8749ZM7.9004 14.8445C8.56239 13.7234 9.58826 12.8627 10.8074 12.4056V19.532C10.8074 19.718 10.8074 19.907 10.9004 20C10.9755 20.1665 11.1089 20.2998 11.2754 20.375L18.5878 24.5944L16.0573 26.0944L10.0574 22.625C9.41842 22.2639 8.85742 21.7797 8.40684 21.2004C7.95627 20.6211 7.62506 19.9582 7.4324 19.25C7.05741 17.8445 7.1504 16.157 7.9004 14.8445ZM28.6197 19.625L21.3073 15.407L23.8377 13.9071L29.8377 17.375C30.7752 17.9375 31.5252 18.6875 31.9947 19.625C32.4642 20.5625 32.7447 21.5945 32.6502 22.7195C32.5603 23.7755 32.1699 24.7837 31.5252 25.6249C30.8697 26.4694 30.0252 27.1249 28.9947 27.4999V20.375C28.9947 20.1875 28.9947 20 28.9002 19.907C28.9002 19.907 28.8072 19.718 28.6197 19.625ZM31.1502 15.875C31.1502 15.875 31.0572 15.782 30.9627 15.782L24.9627 12.3126C24.7752 12.2196 24.6822 12.2196 24.4947 12.2196C24.3072 12.2196 24.1197 12.2196 24.0252 12.3126L16.7128 16.532V13.6251L22.8073 10.0626C23.7448 9.50009 24.7752 9.31259 25.9002 9.31259C26.9322 9.31259 27.9627 9.68759 28.9002 10.3446C29.7447 11.0001 30.4947 11.8446 30.8697 12.7821C31.2447 13.7196 31.3377 14.8445 31.1502 15.875ZM15.4003 21.125L12.8699 19.625V12.5946C12.8699 11.5626 13.1503 10.4376 13.7128 9.59459C14.2753 8.6571 15.1198 8.0001 16.0573 7.53211C17.0127 7.05249 18.0956 6.88812 19.1503 7.06261C20.1823 7.15711 21.2128 7.62511 22.0573 8.2821C22.0573 8.2821 21.9628 8.3751 21.8698 8.3751L15.8698 11.8446C15.7033 11.9197 15.57 12.0531 15.4948 12.2196C15.4003 12.4071 15.4003 12.5001 15.4003 12.6876V21.125ZM16.7128 18.125L19.9948 16.25L23.2753 18.125V21.875L19.9948 23.75L16.7128 21.875V18.125Z" fill="currentColor"/> </svg>',
    "opencode-go": '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"> <path d="M15.6 17.4H8.4V10.2H15.6V17.4Z" fill="currentColor" fill-opacity="0.4"/> <path d="M15.6 6.6H8.4V17.4H15.6V6.6ZM19.2 21H4.8V3H19.2V21Z" fill="currentColor"/> </svg>'
  };

  // src/render.js
  var STATUS_TONE = { ok: "success", tight: "warning", over: "error", exhausted: "error" };
  var RESTING_NOTE_MS = 15 * 60 * 1e3;
  var logoFor = (id) => PROVIDER_LOGOS[id] ?? (id.startsWith("claude-agent:") ? PROVIDER_LOGOS.claude : void 0);
  var REFRESH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5.46257 4.43262C7.21556 2.91688 9.5007 2 12 2C17.5228 2 22 6.47715 22 12C22 14.1361 21.3302 16.1158 20.1892 17.7406L17 12H20C20 7.58172 16.4183 4 12 4C9.84982 4 7.89777 4.84827 6.46023 6.22842L5.46257 4.43262ZM18.5374 19.5674C16.7844 21.0831 14.4993 22 12 22C6.47715 22 2 17.5228 2 12C2 9.86386 2.66979 7.88416 3.8108 6.25944L7 12H4C4 16.4183 7.58172 20 12 20C14.1502 20 16.1022 19.1517 17.5398 17.7716L18.5374 19.5674Z"/></svg>';
  var usageTone = (used) => used >= 80 ? "error" : used >= 50 ? "warning" : "neutral";
  var el2 = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    for (const child of children) {
      if (child !== null && child !== void 0) node.append(child);
    }
    return node;
  };
  var toned = (text, tone2) => {
    const node = el2("span", "lp-toned", text);
    node.dataset.tone = tone2;
    return node;
  };
  var windowLabel = (window2, messages2) => {
    const label = messages2.windows[window2.label] ?? window2.label;
    return window2.model ? `${displayModelName(window2.model)} \xB7 ${label}` : label;
  };
  var caption = (window2, now, messages2) => {
    const node = el2("div", "lp-caption");
    if (window2.status === "ok" || window2.status === "tight") {
      node.append(`${messages2.untilReset(formatPercent(window2.projectedPercent))} \xB7 `, toned(messages2[window2.status], STATUS_TONE[window2.status]));
    } else if (window2.status === "over") {
      node.append(
        `${messages2.projected(formatPercent(window2.projectedPercent))} \xB7 `,
        toned(messages2.runsOut(formatMoment(window2.exhaustAt, now, messages2)), "error")
      );
    } else if (window2.status === "exhausted") {
      node.append(toned(messages2.exhausted, "error"));
    } else if (window2.status === "early") {
      node.append(messages2.early(formatMoment(window2.forecastFrom, now, messages2)));
    } else if (window2.status === "reset") {
      node.append(messages2.reset);
    } else if (window2.status === "idle") {
      node.append(messages2.idle);
    } else {
      node.append(messages2.unknown);
    }
    return node;
  };
  var dayLine = (window2, messages2) => {
    const progress = dayProgress(window2);
    if (!progress) return null;
    const budget = new Intl.NumberFormat(messages2.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(progress.budgetDays);
    return messages2.tooltip.day(progress.day, progress.days, budget);
  };
  var tooltip = (window2, provider, now, messages2, dayMarks) => {
    const text = messages2.tooltip;
    const daily = window2.windowMs >= DAY_MS;
    const reset = window2.resetAt === null ? null : formatReset(window2.resetAt, now, messages2);
    const pace = window2.elapsedPercent === null ? null : (daily ? text.pace : text.paceShort)(formatPercent(window2.usedPercent), formatPercent(window2.elapsedPercent));
    const day = dayMarks && daily ? dayLine(window2, messages2) : null;
    const lines = [];
    if (window2.status === "ok" || window2.status === "tight") {
      lines.push(pace, day, text.projection(formatPercent(window2.projectedPercent), reset));
    } else if (window2.status === "over") {
      lines.push(pace, day, text.runsOut(
        formatMoment(window2.exhaustAt, now, messages2),
        formatDuration(window2.resetAt - window2.exhaustAt, messages2)
      ));
    } else if (window2.status === "early") {
      lines.push(pace, day, (daily ? text.early : text.earlyShort)(formatMoment(window2.forecastFrom, now, messages2)));
    } else if (window2.status === "exhausted") {
      lines.push(pace, day, text.exhausted, reset === null ? null : text.resetAt(reset));
    } else if (window2.status === "reset") {
      lines.push(text.reset);
    } else if (window2.status === "idle") {
      lines.push(text.idle, reset === null ? text.idleShort : text.resetAt(reset));
    } else {
      lines.push(text.unknown);
    }
    if (pace) lines.push(text.mark);
    if (provider.passive && provider.restingSince !== null) lines.push(text.passive(formatStamp(provider.restingSince, now, messages2)));
    return lines.filter(Boolean).join("\n");
  };
  var bar = (window2, dayMarks) => {
    const used = Math.max(0, Math.min(100, window2.usedPercent ?? 0));
    const node = el2("div", "lp-bar");
    node.dataset.tone = STATUS_TONE[window2.status] ?? usageTone(used);
    node.setAttribute("role", "progressbar");
    node.setAttribute("aria-valuemin", "0");
    node.setAttribute("aria-valuemax", "100");
    node.setAttribute("aria-valuenow", String(Math.round(used)));
    const track = el2("div", "lp-track");
    const mask = dayMarks ? dayMaskImage(dayFractions(window2.windowMs)) : null;
    if (mask) track.style.setProperty("mask-image", mask);
    if (window2.projectedPercent !== null) {
      const forecast = el2("span", "lp-forecast");
      forecast.style.width = `${Math.min(100, window2.projectedPercent)}%`;
      track.append(forecast);
    }
    const fill = el2("span", "lp-used");
    fill.style.width = `${used}%`;
    track.append(fill);
    node.append(track);
    if (window2.elapsedPercent !== null) {
      const mark = el2("span", "lp-mark");
      mark.style.insetInlineStart = `${window2.elapsedPercent}%`;
      node.append(mark);
    }
    return node;
  };
  var renderWindow = (snapshot, provider, now, messages2, dayMarks) => {
    const window2 = windowAt(snapshot, now);
    const valueTone = window2.status === "tight" || window2.status === "over" || window2.status === "exhausted" ? STATUS_TONE[window2.status] : window2.status !== "ok" && window2.usedPercent !== null && window2.usedPercent >= 50 ? usageTone(window2.usedPercent) : null;
    let value = null;
    if (window2.usedPercent !== null) {
      const text = formatPercent(window2.usedPercent);
      value = valueTone ? toned(text, valueTone) : el2("span", null, text);
      value.classList.add("lp-value");
    }
    const row = el2(
      "div",
      "lp-row",
      el2(
        "span",
        "lp-label",
        el2("span", "lp-name", windowLabel(window2, messages2)),
        window2.resetAt === null ? null : el2("span", "lp-reset", formatReset(window2.resetAt, now, messages2))
      ),
      value
    );
    const node = el2("div", "lp-window", row, bar(window2, dayMarks), caption(window2, now, messages2));
    node.title = tooltip(window2, provider, now, messages2, dayMarks);
    return node;
  };
  var providerHead = (provider, activeAccount2, messages2) => {
    const logo = el2("span", "lp-logo");
    const svg = logoFor(provider.id);
    if (svg) logo.innerHTML = svg;
    const head = el2("div", "lp-provider", logo, el2("span", "lp-provider-name", provider.name));
    if (provider.accountKey && provider.accountKey === activeAccount2) {
      const badge = el2("span", "lp-badge", messages2.active);
      badge.title = messages2.activeHint;
      head.append(badge);
    }
    return head;
  };
  var signInNote = (command, messages2, onCopy) => {
    const text = messages2.signIn;
    const copy = el2("button", "lp-pill", text.copy);
    copy.type = "button";
    copy.title = text.copyHint;
    copy.addEventListener("click", () => onCopy(command));
    const node = el2("div", "lp-sign-in", el2("span", null, text.again), copy, el2("code", "lp-command", command));
    node.title = text.hint;
    return node;
  };
  var reason = (failure, messages2) => {
    if (!failure) return messages2.reasons.failed;
    if ((failure.code === "provider" || failure.code === "failed") && failure.detail) return failure.detail;
    return messages2.reasons[failure.code] ?? messages2.reasons.failed;
  };
  var renderSection = ({ data: data2, problem: problem2, loading: loading2, reading, messages: messages2, now, activeAccount: activeAccount2, dayMarks, onCopy, onRefresh }) => {
    const root2 = el2("div", "lp");
    if (!data2) {
      root2.append(el2("p", "lp-note", loading2 ? messages2.loading : messages2.errors[problem2] ?? messages2.errors.failed));
      return root2;
    }
    if (data2.providers.length === 0) root2.append(el2("p", "lp-note", data2.allHidden ? messages2.allHidden : messages2.none));
    for (const provider of data2.providers) {
      root2.append(providerHead(provider, activeAccount2, messages2));
      const signIn = provider.signIn ? signInNote(provider.signIn, messages2, onCopy) : "";
      if (provider.error) {
        root2.append(el2("p", "lp-note", messages2.unavailable(reason(provider.error, messages2))), signIn);
        continue;
      }
      if (provider.stale) {
        const note = el2("p", "lp-note", messages2.stale(formatStamp(provider.sampledAt, now, messages2)));
        note.title = reason(provider.stale, messages2);
        root2.append(note);
      }
      if (provider.passive && provider.restingSince !== null && now - provider.restingSince > RESTING_NOTE_MS) {
        root2.append(el2("p", "lp-note", messages2.resting(formatStamp(provider.restingSince, now, messages2))));
      }
      root2.append(signIn);
      for (const window2 of provider.windows) root2.append(renderWindow(window2, provider, now, messages2, dayMarks));
    }
    const foot = el2("p", "lp-foot", messages2.updated(formatStamp(data2.fetchedAt, now, messages2)));
    if (problem2) {
      foot.append(" \xB7 ", toned(messages2.refreshFailed, "error"));
      foot.title = messages2.errors[problem2] ?? messages2.errors.failed;
    }
    if (onRefresh) {
      const button2 = el2("button", "lp-refresh");
      button2.innerHTML = REFRESH_ICON;
      button2.type = "button";
      button2.title = messages2.refresh;
      button2.setAttribute("aria-label", messages2.refresh);
      button2.disabled = reading;
      button2.addEventListener("click", onRefresh);
      foot.append(button2);
    }
    root2.append(foot);
    return root2;
  };

  // src/style.js
  var space = (rem) => `calc(${rem}rem * var(--lp-space, 1))`;
  var STYLE = `
:root { color-scheme: light dark; }
/* OpenChamber reserves a scrollbar gutter in every frame. Without it the rows
   end where the panel's own rows end; a section taller than its frame still
   scrolls. Doubled to outrank the host's \`:root\` rule. */
:root:root { scrollbar-gutter: auto; }
html, body { margin: 0; padding: 0; background: transparent; }
body {
  font-family: var(--oc-font, system-ui, sans-serif);
  font-size: 0.8125rem;
  line-height: 1.3;
  color: var(--oc-muted, GrayText);
  -webkit-font-smoothing: antialiased;
}
.lp { padding-bottom: ${space(0.125)}; }
.lp-provider { display: flex; align-items: center; gap: ${space(0.5)}; height: ${space(1.75)}; }
.lp-logo { display: inline-flex; flex: none; width: ${space(0.875)}; height: ${space(0.875)}; color: var(--oc-fg, CanvasText); }
.lp-logo svg { width: 100%; height: 100%; }
.lp-provider-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; color: var(--oc-fg, CanvasText); }
.lp-badge { flex: none; padding: 0 ${space(0.375)}; border-radius: 999px; font-size: 0.625rem; line-height: 1.6; color: var(--oc-success-text, #3a3); background: color-mix(in srgb, var(--oc-success, #3a3) 16%, transparent); }
.lp-window { padding: ${space(0.125)} 0 ${space(0.5625)}; }
.lp-row { display: flex; align-items: baseline; gap: ${space(0.5)}; }
.lp-label { display: flex; flex: 1; min-width: 0; align-items: baseline; gap: ${space(0.375)}; }
.lp-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lp-reset { flex: none; font-size: 0.6875rem; white-space: nowrap; }
.lp-value { flex: none; font-variant-numeric: tabular-nums; }
.lp-bar { position: relative; height: var(--lp-bar-h, 4px); margin-top: ${space(0.375)}; }
.lp-track { position: absolute; inset: 0; overflow: hidden; border-radius: 999px; background: var(--oc-border, rgb(128 128 128 / 0.25)); mask-repeat: no-repeat; mask-composite: exclude; }
.lp-forecast, .lp-used { position: absolute; top: 0; bottom: 0; inset-inline-start: 0; border-radius: 999px; }
.lp-forecast { background: color-mix(in srgb, var(--lp-tone) 35%, transparent); }
.lp-used { background: var(--lp-tone); }
.lp-mark { position: absolute; top: var(--lp-mark-top, -3px); width: var(--lp-mark-w, 2px); height: var(--lp-mark-h, 10px); margin-inline-start: calc(var(--lp-mark-w, 2px) / -2); border-radius: 1px; background: var(--oc-fg, CanvasText); opacity: 0.55; }
.lp-caption { margin-top: ${space(0.3125)}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.6875rem; }
.lp-note { margin: 0; padding: ${space(0.25)} 0 ${space(0.375)}; font-size: 0.75rem; }
.lp-provider + .lp-note { padding-top: 0; }
.lp-sign-in { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: ${space(0.125)} ${space(0.5)}; padding-bottom: ${space(0.375)}; font-size: 0.75rem; }
.lp-note:has(+ .lp-sign-in) { padding-bottom: ${space(0.125)}; }
.lp-command { flex: 1 0 100%; overflow-wrap: anywhere; font-family: var(--oc-mono, ui-monospace, monospace); font-size: 0.6875rem; user-select: all; }
.lp-pill { position: relative; flex: none; padding: 0 ${space(0.4375)}; border: 0; border-radius: 999px; background: none; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--oc-muted, GrayText) 45%, transparent); color: inherit; font-family: inherit; font-size: 0.625rem; line-height: 1.6; white-space: nowrap; cursor: pointer; }
/* Easier to hit than it looks. Sideways it would reach beyond the frame. */
.lp-pill::after { content: ''; position: absolute; inset: ${space(-0.375)} 0; }
.lp-pill:hover, .lp-pill:focus-visible { color: var(--oc-fg, CanvasText); background: color-mix(in srgb, var(--oc-muted, GrayText) 14%, transparent); box-shadow: inset 0 0 0 1px var(--oc-muted, GrayText); outline: none; }
.lp-foot { margin: 0; font-size: 0.6875rem; }
.lp-refresh { display: inline-flex; vertical-align: middle; margin-inline-start: ${space(0.25)}; padding: 0 ${space(0.25)}; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
.lp-refresh svg { width: 0.875rem; height: 0.875rem; }
.lp-refresh:hover { color: var(--oc-fg, CanvasText); }
.lp-refresh:disabled { opacity: 0.5; cursor: default; }
.lp-toned { color: var(--lp-text); }
[data-tone="success"] { --lp-tone: var(--oc-success, #3a3); --lp-text: var(--oc-success-text, #3a3); }
[data-tone="warning"] { --lp-tone: var(--oc-warning, #d80); --lp-text: var(--oc-warning-text, #d80); }
[data-tone="error"] { --lp-tone: var(--oc-error, #d33); --lp-text: var(--oc-error-text, #d33); }
[data-tone="neutral"] { --lp-tone: var(--oc-muted, GrayText); --lp-text: inherit; }
`;

  // src/text-scale.js
  var PANEL_WIDTH_PX = 300;
  var INSET_REM = 1.5;
  var BASE_FONT_PX = 16;
  var BODY_TEXT_REM = 0.875;
  var DEFAULT_SPACING_LEEWAY = 0.03;
  var hostRootPx = (fontSize) => {
    const match = /^(\d+(?:\.\d+)?)px$/.exec(typeof fontSize === "string" ? fontSize.trim() : "");
    if (!match) return BASE_FONT_PX;
    const rootPx2 = Math.round(Number(match[1]) / BODY_TEXT_REM * 100) / 100;
    return rootPx2 >= BASE_FONT_PX * 0.5 && rootPx2 <= BASE_FONT_PX * 2 ? rootPx2 : BASE_FONT_PX;
  };
  var spacingScaleFor = (frameWidth, rootPx2) => {
    const scale = (PANEL_WIDTH_PX - frameWidth) / INSET_REM / rootPx2;
    if (!Number.isFinite(scale) || scale < 0.65 || scale > 1.5) return 1;
    if (Math.abs(scale - 1) <= DEFAULT_SPACING_LEEWAY) return 1;
    return Math.round(scale * 1e3) / 1e3;
  };
  var measureFrameWidth = () => {
    const html = document.documentElement;
    return html.getBoundingClientRect().width + (window.innerWidth - html.clientWidth);
  };
  var barGeometry = ({ barHeight, rootPx: rootPx2, spaceScale: spaceScale2, dpr = 1 }) => {
    const factor = rootPx2 / BASE_FONT_PX * spaceScale2;
    const snap = (px) => Math.max(1, Math.round(px * dpr)) / dpr;
    const bar2 = snap(barHeight * factor);
    const mark = snap((barHeight + 6) * factor);
    return {
      bar: bar2,
      mark,
      markWidth: snap(2 * factor),
      markTop: -Math.round((mark - bar2) / 2 * dpr) / dpr,
      /** The day marks' gap, 1px at 100%. */
      dayGap: snap(factor)
    };
  };

  // src/status.js
  var RETRY_MS = 30 * 1e3;
  var EVENT_DELAY_MS = 60 * 1e3;
  var RESET_RETRY_MS = 5 * 60 * 1e3;
  var SETTINGS_RETRY_MS = 5 * 1e3;
  var host = connectHost();
  var root = document.getElementById("root");
  var style = document.createElement("style");
  style.textContent = STYLE;
  document.head.append(style);
  var messages = messagesFor("de");
  var settings = normalizeSettings(null);
  var settingsVersion = 0;
  var accessVersion = 0;
  var activeAccount = null;
  var data = null;
  var problem = null;
  var loading = true;
  var booted = false;
  var started = false;
  var controlsSupported = false;
  var controlsShown = false;
  var frame = {};
  var hostFontSize = null;
  var rootPx = BASE_FONT_PX;
  var spaceScale = 1;
  var inFlight = 0;
  var requested = 0;
  var settled = 0;
  var failures = 0;
  var timer = null;
  var render = () => {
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
      onRefresh: controlsShown ? null : () => void load(true)
    }));
  };
  var applyScale = () => {
    const html = document.documentElement;
    html.style.fontSize = `${rootPx}px`;
    const width = measureFrameWidth();
    spaceScale = spacingScaleFor(width, rootPx);
    const dpr = window.devicePixelRatio || 1;
    const geometry = barGeometry({ barHeight: settings.barHeight, rootPx, spaceScale, dpr });
    html.style.setProperty("--lp-space", String(spaceScale));
    html.style.setProperty("--lp-bar-h", `${geometry.bar}px`);
    html.style.setProperty("--lp-mark-h", `${geometry.mark}px`);
    html.style.setProperty("--lp-mark-w", `${geometry.markWidth}px`);
    html.style.setProperty("--lp-mark-top", `${geometry.markTop}px`);
    html.style.setProperty("--lp-day-gap", `${geometry.dayGap}px`);
    frame = {
      width,
      inner: window.innerWidth,
      client: html.clientWidth,
      dpr,
      fontSize: hostFontSize,
      rootPx,
      spaceScale,
      bar: geometry.bar
    };
  };
  var publishControls = () => {
    if (!controlsSupported) return;
    host.setStatusControls([{ kind: "button", id: "refresh", label: refreshLabel(messages.refresh), disabled: inFlight > 0 }]).then(
      () => {
        if (controlsShown) return;
        controlsShown = true;
        render();
      },
      () => {
        if (!controlsShown) return;
        controlsShown = false;
        render();
      }
    );
  };
  var troubled = () => Boolean(problem) || (data?.providers ?? []).some((provider) => provider.stale || provider.error);
  var untilChange = () => {
    let wait = Infinity;
    const now = Date.now();
    for (const provider of data?.providers ?? []) {
      for (const window2 of provider.windows) {
        if (window2.status === "reset") wait = Math.min(wait, RESET_RETRY_MS);
        for (const moment of [window2.forecastFrom, window2.resetAt]) {
          if (typeof moment === "number" && moment > now) wait = Math.min(wait, moment - now + EVENT_DELAY_MS);
        }
      }
    }
    return wait;
  };
  var schedule = (soon = Infinity) => {
    clearTimeout(timer);
    const interval = settings.interval * 60 * 1e3;
    let delay = troubled() ? Math.min(interval, RETRY_MS * 2 ** Math.max(0, failures - 1)) : interval;
    delay = Math.min(delay, untilChange(), soon);
    timer = setTimeout(() => void load(true), delay);
  };
  var load = async (refresh) => {
    const seq = ++requested;
    const access = accessVersion;
    inFlight += 1;
    publishControls();
    render();
    let answer = null;
    let failure = null;
    try {
      const query = { frame: JSON.stringify(frame) };
      if (refresh) query.refresh = "1";
      const result = await host.serviceRequest({ method: "GET", path: "/forecast", query });
      let body = null;
      try {
        body = JSON.parse(result.body);
      } catch {
      }
      if (result.status === 200 && Array.isArray(body?.providers)) answer = body;
      else failure = typeof body?.error === "string" && body.error in messages.errors ? body.error : "failed";
    } catch {
      failure = "service";
    }
    inFlight -= 1;
    if (access !== accessVersion) {
      publishControls();
      return;
    }
    if (answer && (!data || answer.fetchedAt > data.fetchedAt || answer.fetchedAt === data.fetchedAt && seq > settled)) data = answer;
    if (seq > settled) {
      settled = seq;
      problem = failure;
      if (["denied", "keyring", "packages", "desktop", "helper"].includes(failure)) data = null;
      failures = troubled() ? failures + 1 : 0;
    }
    loading = false;
    publishControls();
    render();
    schedule();
  };
  var applySettings = (version, next, access = 0, active2 = null) => {
    if (version <= settingsVersion) return;
    const accountChanged = active2 !== activeAccount;
    activeAccount = active2;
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
    const readingChanged = changed("providers") || changed("accountNames");
    if (readingChanged || changed("hiddenAccounts") || changed("hiddenModels")) {
      void load(readingChanged);
      return;
    }
    if (accountChanged) {
      failures = 0;
      schedule(EVENT_DELAY_MS);
    } else if (previous.interval !== settings.interval) {
      schedule();
    }
    render();
  };
  var readSettings = async (path, query) => {
    const result = await host.serviceRequest({ method: "GET", path, query });
    const body = JSON.parse(result.body);
    if (result.status !== 200 || typeof body?.version !== "number") throw new Error("settings unavailable");
    applySettings(body.version, body.settings, body.accessVersion, body.activeAccount);
  };
  var copyCommand = async (command) => {
    const { copied, copyFailed } = messages.signIn;
    const toast = await host.writeClipboard(command).then(() => ({ kind: "success", message: copied }), () => ({ kind: "error", message: copyFailed }));
    await host.toast(toast).catch(() => {
    });
  };
  var followSettings = async () => {
    for (; ; ) {
      try {
        await readSettings("/settings/wait", { since: String(settingsVersion) });
      } catch {
        await new Promise((resolve) => setTimeout(resolve, SETTINGS_RETRY_MS));
      }
    }
  };
  host.onStatusControl((event) => {
    if (event.id === "refresh") void load(true);
  });
  host.onDirectory(() => publishControls());
  host.onReady((context) => {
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
    void readSettings("/settings").catch(() => {
    }).finally(() => {
      started = true;
      void load(false);
      void followSettings();
    });
  });
  window.addEventListener("resize", applyScale);
  var tick = () => {
    if (data && !document.hidden) render();
  };
  setInterval(tick, 60 * 1e3);
  document.addEventListener("visibilitychange", tick);
  new ResizeObserver(() => {
    void host.setHeight(Math.ceil(root.getBoundingClientRect().height)).catch(() => {
    });
  }).observe(root);
})();
