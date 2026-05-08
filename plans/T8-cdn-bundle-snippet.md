# T8 — CDN Bundle & Integration Snippet

## Context

T6 and T7 are complete. The build system (T1) already produces a minified IIFE at `dist/browser-signal-sdk.min.js` (2.5 KB) with `globalName: 'ZovenSDK'`, no source maps, and browser targets chrome80/firefox80/safari13/edge80. The bundle is self-contained and production-ready.

What T8 is missing: the **canonical integration snippet** — the 5-line block PAs copy-paste into their own JS SDK to load Zoven. The README has a placeholder; T8 finalises it.

No changes to any SDK source files. No changes to `build.js`.

---

## Key Decisions

### CDN URL stays as placeholder
The real CDN host is an infrastructure decision outside this repo. The snippet uses `https://cdn.zoven.ai/browser-signal-sdk.min.js` clearly marked as a placeholder.

### Snippet format: programmatic IIFE
PAs embed Zoven inside their own JS SDK — they don't control the merchant's HTML, so a bare `<script>` tag is not an option. The correct format is a self-invoking function that creates a `<script>` element programmatically. The `try/catch` wrapper ensures a Zoven SDK load failure never crashes the PA's checkout flow.

```js
(function () {
  try {
    var s = document.createElement('script');
    s.src = 'https://cdn.zoven.ai/browser-signal-sdk.min.js'; // placeholder — replace with final URL
    s.setAttribute('data-client-id', 'YOUR_CLIENT_ID');
    s.async = true;
    document.head.appendChild(s);
  } catch (e) {}
})();
```

### `var` not `const` inside the snippet
The snippet runs in whatever environment the PA's SDK ships to — potentially ES5 polyfilled environments. `var` is the safest choice for a 5-line inline block.

---

## Implementation Plan

### Step 1 — Finalise the snippet in `README.md`

Replace the existing placeholder snippet with the canonical version above. Add a short explanation of each line so PAs understand what they're pasting:

- `s.src` — CDN URL of the Zoven bundle (replace with actual URL when provided)
- `data-client-id` — your Zoven client ID; the SDK reads this on load to identify your account
- `s.async = true` — non-blocking load; does not delay the merchant page
- `try/catch` — if the script fails to load for any reason, the PA's checkout is unaffected

---

## Files Modified

| File | Action |
|------|--------|
| `README.md` | **Modify** — replace placeholder snippet with canonical version; add per-line explanation |

---

## Verification

1. `npm run build` — still passes (no build changes)
2. Copy the snippet into a test HTML file, set `data-client-id` to any string, open in browser → `window.ZovenSDK` is populated after page load
3. README renders correctly on GitHub (check markdown formatting)
