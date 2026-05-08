# T2 — SDK Initialization & Configuration

## Context

T1 scaffolding is complete. `src/index.ts` was a one-line stub.

T2 wires the SDK to the browser's page lifecycle, reads `clientId` from the script tag, and exposes a `ZovenSDK` global — the foundation that T3–T7 build on. No signal collection or API calls yet.

---

## Key Decisions

### Script tag shape
PAs embed the SDK like this:
```html
<script src="https://cdn.zoven.ai/browser-signal-sdk.min.js"
        data-client-id="pa_live_xxxx"
        async></script>
```
`clientId` is read from `data-client-id` on the script element via `document.currentScript`. This must be captured **synchronously** at module evaluation time — it becomes `null` once the script finishes executing.

### Handling async script loading
PAs load with `async`, so the `load` event may have already fired. Init logic:
```
if (document.readyState === 'complete') → call onLoad() immediately
else → window.addEventListener('load', onLoad, { once: true })
```

### Module structure: two files
- **`src/index.ts`** — browser bootstrap: reads `data-client-id`, registers load listener, creates SDK instance, attaches to `window.ZovenSDK`
- **`src/sdk.ts`** — core SDK class: holds internal state, extended by T3–T7

### ESM / CJS consumers
No script tag in a bundled PA flow. `src/index.ts` exports a named `init(config)` function they call explicitly.

---

## Internal state

| Field | Type | Source |
|-------|------|--------|
| `clientId` | `string` | `data-client-id` attribute / `init()` arg |
| `loadTimestamp` | `number` | `Date.now()` at `load` event |

`loadTimestamp` is anchored to the `load` event here — T3 computes the delta from this value when `payment_attempt()` is called.

---

## Files Created / Modified

| File | Action |
|------|--------|
| `src/sdk.ts` | Created — `ZovenSDKInstance` class with `SDKConfig` and `SDKState` interfaces |
| `src/index.ts` | Replaced stub — auto-init IIFE + exported `init()` function |

---

## Verification

1. `npm run build` — passes, all dist outputs produced
2. `npm run type-check` — no errors
3. `npm run lint` — no errors
4. Browser test: load `dist/browser-signal-sdk.min.js` with `data-client-id="test123"`, verify `window.ZovenSDK.state` = `{ clientId: "test123", loadTimestamp: <number> }`
