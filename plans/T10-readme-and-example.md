# T10 — README Documentation

## Context

T1–T7 are complete. The public API is stable and the build produces three outputs: a minified IIFE CDN bundle (`dist/browser-signal-sdk.min.js`), an ESM module (`dist/esm/index.js`), and a CJS module (`dist/cjs/index.js`). T10 documents all of this with a root README. No source code changes — only a new documentation file.

---

## Key Decisions

### README.md at project root
Standard location. Covers installation, the 4-line integration snippet, the full public API reference with signatures and examples, data flow, and browser compatibility.

### CDN URL in README marked as placeholder
The real CDN URL is not yet determined (T8 formalises it). The README uses `https://cdn.zoven.ai/browser-signal-sdk.min.js` as the placeholder and calls it out with a comment.

### No source code changes
All public types, signatures, and behaviours are already exported. T10 only creates files.

---

## Files to Create

| File | Action |
|------|--------|
| `README.md` | **Create** — installation, snippet, API reference, data flow, browser support |

---

## README Structure

```
# browser-signal-sdk

Brief description — what the SDK does and who it's for (PAs integrating into their checkout flows).

## How it works
Short prose + numbered steps mirroring the spec flow:
1. PA loads SDK with data-client-id → auto-init on load event
2. User opens checkout → PA calls payment_attempt(callback)
3. SDK sends signals → receives zvnRecommends → callback fires
4. Payment completes → PA calls payment_identify(paPaymentId)

## Installation

### CDN (recommended for PA SDK integration)
4-line snippet:
```html
(function () {
  try {
    const s = document.createElement('script');
    s.src = 'https://cdn.zoven.ai/browser-signal-sdk.min.js'; // placeholder URL
    s.setAttribute('data-client-id', 'YOUR_CLIENT_ID');
    s.async = true;
    document.head.appendChild(s);
  } catch (e) {}
})();
```

### npm (ESM / bundled PA SDK)
```
npm install browser-signal-sdk
```
```js
import { init } from 'browser-signal-sdk';
const sdk = init({ clientId: 'YOUR_CLIENT_ID' });
```

## API Reference

### `payment_attempt(callback?, paymentId?, onError?)`
- `callback` — `(zvnRecommends: 'approve' | 'reject') => void` — receives pre-auth recommendation
- `paymentId` — `string` (optional) — PA's payment ID if available at checkout open time
- `onError` — `(error: Error) => void` (optional) — called if the API request fails

### `payment_identify(paPaymentId, onError?)`
- `paPaymentId` — `string` (required) — PA's unique payment ID
- `onError` — `(error: Error) => void` (optional) — called if the API request fails
Note: safe to call even if `payment_attempt()` was never called — backend auto-creates the transaction.

## Browser Compatibility
Chrome 80+, Firefox 80+, Safari 13+, Edge 80+

## Signals collected
- `document.referrer` — origin page
- `history.length` — browser navigation depth
- elapsed time from SDK load to `payment_attempt()` call
```

---

## Verification

1. `npm run build` — must still pass (no source changes, just confirming)
2. README renders correctly on GitHub (check markdown formatting)
