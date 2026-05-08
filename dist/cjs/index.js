"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  InvalidPublishableKeyError: () => InvalidPublishableKeyError,
  ZovenApiError: () => ZovenApiError,
  ZovenSDKInstance: () => ZovenSDKInstance,
  init: () => init
});
module.exports = __toCommonJS(index_exports);

// src/signals.ts
function collectSignals(loadTimestamp) {
  return {
    referrer: document.referrer,
    historyLength: history.length,
    elapsedMs: Date.now() - loadTimestamp,
    userAgent: navigator.userAgent,
    timezone: getTimezone(),
    language: navigator.language,
    screen: {
      width: window.screen.width,
      height: window.screen.height
    },
    platform: navigator.platform,
    cookieEnabled: typeof navigator.cookieEnabled === "boolean" ? navigator.cookieEnabled : null,
    webdriver: typeof navigator.webdriver === "boolean" ? navigator.webdriver : null
  };
}
function getTimezone() {
  var _a;
  try {
    return (_a = Intl.DateTimeFormat().resolvedOptions().timeZone) != null ? _a : null;
  } catch {
    return null;
  }
}

// src/api.ts
var DEFAULT_BASE_URL = "http://localhost:8002";
var PUBLISHABLE_KEY_PREFIX = "zvn_pub_";
var PUBLISHABLE_KEY_LENGTH = 40;
var InvalidPublishableKeyError = class extends Error {
  constructor() {
    super(
      'Invalid publishable key format: expected "zvn_pub_" prefix and total length 40'
    );
    this.name = "InvalidPublishableKeyError";
  }
};
var ZovenApiError = class extends Error {
  constructor(status, code, description) {
    super(description != null ? description : `Zoven API error: ${status}`);
    this.name = "ZovenApiError";
    this.status = status;
    this.code = code;
    this.description = description;
  }
};
function assertValidPublishableKey(key) {
  if (typeof key !== "string" || key.length !== PUBLISHABLE_KEY_LENGTH || !key.startsWith(PUBLISHABLE_KEY_PREFIX)) {
    throw new InvalidPublishableKeyError();
  }
}
var ApiClient = class {
  constructor(publishableKey, transactionId, baseUrl) {
    this.publishableKey = publishableKey;
    this.transactionId = transactionId;
    this.baseUrl = (baseUrl != null ? baseUrl : DEFAULT_BASE_URL).replace(/\/+$/, "");
  }
  async initiateTransaction(signals) {
    const body = {
      transaction_id: this.transactionId,
      browser_signals: {
        referrer: signals.referrer,
        history_length: signals.historyLength,
        elapsed_ms: signals.elapsedMs,
        collected_at: Date.now(),
        userAgent: signals.userAgent,
        timezone: signals.timezone,
        language: signals.language,
        screen: signals.screen,
        platform: signals.platform,
        cookieEnabled: signals.cookieEnabled,
        webdriver: signals.webdriver
      }
    };
    const response = await this.post(
      "/api/sdk/transactions/attempt",
      body
    );
    return {
      zvnTransactionId: response.zvn_transaction_id,
      zvnRecommends: response.zvn_recommends
    };
  }
  async identifyPayment(zvnTransactionId) {
    const body = {
      transaction_id: this.transactionId,
      ...zvnTransactionId !== void 0 && {
        zvn_transaction_id: zvnTransactionId
      }
    };
    const response = await this.post(
      "/api/sdk/transactions/identify",
      body
    );
    return { zvnTransactionId: response.zvn_transaction_id };
  }
  async submitFraudDetectionSession(fields) {
    await this.post("/api/sdk/fraud-detection/sessions", {
      transaction_id: this.transactionId,
      fields
    });
  }
  async post(path, body) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Publishable-Key": this.publishableKey
      },
      body: JSON.stringify(body)
    });
    return this.handleResponse(res);
  }
  async handleResponse(res) {
    var _a, _b;
    let parsedBody = null;
    try {
      parsedBody = await res.json();
    } catch {
      parsedBody = null;
    }
    if (!res.ok) {
      const errorBody = parsedBody;
      throw new ZovenApiError(
        res.status,
        (_a = errorBody == null ? void 0 : errorBody.error) == null ? void 0 : _a.code,
        (_b = errorBody == null ? void 0 : errorBody.error) == null ? void 0 : _b.description
      );
    }
    return parsedBody;
  }
};

// src/keystrokes.ts
function emptyFieldState() {
  return {
    statistics: {
      totalKeys: 0,
      backspaceCount: 0,
      shiftCount: 0,
      spaceCount: 0,
      shiftAfterSpaceCount: 0,
      arrowKeyCount: 0,
      deleteCount: 0,
      pasteCount: 0
    },
    sequence: [],
    lastKeyWasSpace: false
  };
}
function round2(n) {
  return Math.round(n * 100) / 100;
}
var KeystrokeCollector = class {
  constructor() {
    this.fields = /* @__PURE__ */ new Map();
    this.pending = /* @__PURE__ */ new Map();
    this.detachers = /* @__PURE__ */ new Map();
    this.lastKeyUpTime = 0;
  }
  watch(elementIds) {
    const attached = [];
    for (const id of elementIds) {
      if (this.detachers.has(id)) continue;
      const el = document.getElementById(id);
      if (!el) {
        console.warn(`[ZovenSDK] watch_fields: element with id "${id}" not found`);
        continue;
      }
      this.attach(id, el);
      attached.push(id);
    }
    return () => {
      for (const id of attached) this.detach(id);
    };
  }
  attach(fieldId, el) {
    if (!this.fields.has(fieldId)) this.fields.set(fieldId, emptyFieldState());
    const onKeyDown = (e) => {
      const fd = this.fields.get(fieldId);
      if (!fd) return;
      const now = performance.now();
      const seek = this.lastKeyUpTime === 0 ? 0 : now - this.lastKeyUpTime;
      this.pending.set(`${fieldId}:${e.keyCode}`, {
        keyDownTime: now,
        seekTime: seek
      });
      fd.statistics.totalKeys++;
      if (e.key === "Backspace") fd.statistics.backspaceCount++;
      if (e.key === "Delete") fd.statistics.deleteCount++;
      if (e.key.startsWith("Arrow")) fd.statistics.arrowKeyCount++;
      if (e.key === "Shift") fd.statistics.shiftCount++;
      if (e.key === " ") fd.statistics.spaceCount++;
      if (e.key === "Shift" && fd.lastKeyWasSpace) fd.statistics.shiftAfterSpaceCount++;
    };
    const onKeyUp = (e) => {
      const fd = this.fields.get(fieldId);
      if (!fd) return;
      const key = `${fieldId}:${e.keyCode}`;
      const p = this.pending.get(key);
      if (!p) return;
      const now = performance.now();
      const pressTime = now - p.keyDownTime;
      this.lastKeyUpTime = now;
      fd.lastKeyWasSpace = e.key === " ";
      this.pending.delete(key);
      fd.sequence.push({
        press_time_ms: round2(pressTime),
        seek_time_ms: round2(p.seekTime)
      });
    };
    const onPaste = () => {
      const fd = this.fields.get(fieldId);
      if (!fd) return;
      fd.statistics.pasteCount++;
    };
    el.addEventListener("keydown", onKeyDown);
    el.addEventListener("keyup", onKeyUp);
    el.addEventListener("paste", onPaste);
    this.detachers.set(fieldId, () => {
      el.removeEventListener("keydown", onKeyDown);
      el.removeEventListener("keyup", onKeyUp);
      el.removeEventListener("paste", onPaste);
    });
  }
  detach(fieldId) {
    const fn = this.detachers.get(fieldId);
    if (fn) {
      fn();
      this.detachers.delete(fieldId);
    }
  }
  snapshot() {
    const out = {};
    for (const [id, fd] of this.fields) {
      if (fd.statistics.totalKeys > 0 || fd.statistics.pasteCount > 0) {
        out[id] = {
          statistics: { ...fd.statistics },
          sequence: fd.sequence.slice()
        };
      }
    }
    return out;
  }
  reset() {
    for (const id of this.fields.keys()) {
      this.fields.set(id, emptyFieldState());
    }
    this.pending.clear();
    this.lastKeyUpTime = 0;
  }
};

// src/sdk.ts
var ZovenSDKInstance = class {
  constructor(config) {
    this.lastZvnTransactionId = null;
    assertValidPublishableKey(config.publishableKey);
    if (!config.transactionId || config.transactionId.trim().length === 0) {
      throw new Error("Invalid transactionId: expected a non-empty string");
    }
    const transactionId = config.transactionId;
    this.state = {
      publishableKey: config.publishableKey,
      transactionId,
      loadTimestamp: Date.now()
    };
    this.api = new ApiClient(config.publishableKey, transactionId, config.apiUrl);
    this.keystrokes = new KeystrokeCollector();
  }
  watch_fields(elementIds) {
    return this.keystrokes.watch(elementIds);
  }
  submit_keystrokes(onError) {
    const fields = this.keystrokes.snapshot();
    if (Object.keys(fields).length === 0) return Promise.resolve();
    return this.api.submitFraudDetectionSession(fields).then(() => {
      this.keystrokes.reset();
    }).catch((error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }
  collectSignals() {
    return collectSignals(this.state.loadTimestamp);
  }
  payment_attempt(callback, onError) {
    const signals = this.collectSignals();
    return this.api.initiateTransaction(signals).then((response) => {
      this.lastZvnTransactionId = response.zvnTransactionId;
      if (callback) callback(response.zvnRecommends);
    }).catch((error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }
  payment_identify(onError) {
    var _a;
    this.api.identifyPayment((_a = this.lastZvnTransactionId) != null ? _a : void 0).catch((error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }
};

// src/index.ts
function init(config) {
  const existing = window.ZovenSDK;
  const isSdkInstance = !!existing && typeof existing === "object" && typeof existing.payment_attempt === "function" && typeof existing.payment_identify === "function";
  if (isSdkInstance) return existing;
  const instance = new ZovenSDKInstance(config);
  window.ZovenSDK = instance;
  return instance;
}
(function autoInit() {
  var _a, _b, _c;
  const script = document.currentScript;
  const publishableKey = (_a = script == null ? void 0 : script.dataset) == null ? void 0 : _a.publishableKey;
  const transactionId = (_b = script == null ? void 0 : script.dataset) == null ? void 0 : _b.transactionId;
  const apiUrl = (_c = script == null ? void 0 : script.dataset) == null ? void 0 : _c.apiUrl;
  if (!publishableKey) return;
  if (!transactionId) {
    console.error(new Error("Missing data-transaction-id for Zoven SDK auto-init"));
    return;
  }
  function onLoad() {
    try {
      init({
        publishableKey,
        transactionId,
        apiUrl
      });
    } catch (error) {
      if (error instanceof InvalidPublishableKeyError) {
        console.error(error);
        return;
      }
      throw error;
    }
  }
  onLoad();
})();
