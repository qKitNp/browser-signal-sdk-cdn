# T4 — Session Management

## Context

T2 is complete. `ZovenSDKInstance` in `src/sdk.ts` holds `clientId` and `loadTimestamp` in its state. T4 adds a `sessionId` — a UUID generated once per browser tab and reused across multiple payment attempts within the same session. T5 (API client) will include this in every request.

Note: T3 (signal collection) and T4 are independent and were implemented in parallel.

---

## Key Decisions

### UUID generation: `crypto.getRandomValues()`, not `crypto.randomUUID()`
`crypto.randomUUID()` was added in Chrome 92, Firefox 95, Safari 15.4 — our esbuild targets (`chrome80`, `firefox80`, `safari13`) pre-date it. `crypto.getRandomValues()` is available in all target browsers and produces a standards-compliant UUID v4.

### Storage: `sessionStorage`
- Persists for the lifetime of the browser tab (survives page navigations within same tab)
- Clears automatically when tab closes — new tab = new session
- Matches the spec: "multiple payment attempts in a single session" share a session ID
- Key: `zvn_session_id` (namespaced prefix avoids collisions with merchant's own storage)

### sessionStorage failure guard
In some environments (sandboxed iframes, certain private browsing modes), `sessionStorage` access can throw. Falls back to an in-memory variable so the SDK never crashes the merchant's page.

### New file: `src/session.ts`
Keeps the concern isolated and easy to unit-test in T9.

---

## Files Created / Modified

| File | Action |
|------|--------|
| `src/session.ts` | Created — `generateUUID()` + `getOrCreateSessionId()` |
| `src/sdk.ts` | Modified — `sessionId` added to `SDKState`, populated in constructor |

---

## Verification

1. `npm run build` — passes
2. `npm run type-check` — no errors
3. `npm run lint` — no errors
4. Browser test: `window.ZovenSDK.state.sessionId` is a valid UUID; reload same tab → same ID; new tab → different ID
