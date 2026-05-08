# browser-signal-sdk — Task List

## T1 — Project scaffolding & build system
Set up TypeScript, esbuild (or rollup) for browser IIFE bundle + ESM/CJS outputs, ESLint, .gitignore, and update package.json with scripts and devDependencies.
**Depends on:** none

## T2 — SDK initialization & configuration
Wire the SDK to the browser `load` event; accept a `clientId` injected via a `data-` attribute on the script tag; expose a global `ZovenSDK` object.
**Depends on:** T1

## T3 — Signal collection module
Capture `document.referrer`, `history.length`, and elapsed time from page load (recorded at SDK init) to the moment `payment_attempt()` is called.
**Depends on:** T2 (needs SDK init lifecycle to anchor the load timestamp)

## T4 — Session management
Generate a UUID-based session ID on first load and persist it in `sessionStorage` so multiple payment attempts within one tab share the same session.
**Depends on:** T2 (runs inside the SDK init flow)

## T5 — API client (placeholder endpoints)
Build a thin HTTP client targeting `api.zoven.ai`; define placeholder endpoint paths for "initiate transaction" and "identify payment"; include `clientId` and `sessionId` in every request.
**Depends on:** T2 (needs `clientId`), T4 (needs `sessionId`)

## T6 — `payment_attempt()` implementation
Implement the public `payment_attempt(callback?)` method: bundle all collected signals, call the initiate-transaction API, and invoke the callback with the pre-auth result (`zvnRecommends`). Optionally accept a `paymentId` argument.
**Depends on:** T3 (signals), T4 (session), T5 (API client)

## T7 — `payment_identify()` implementation
Implement the public `payment_identify(paPaymentId)` method: link the PA's payment ID to Zoven's transaction ID via the identify-payment API; auto-create a transaction if `payment_attempt()` was never called.
**Depends on:** T5 (API client), T6 (transaction ID produced by `payment_attempt`)

## T8 — CDN bundle & integration snippet
Produce a single minified IIFE browser bundle suitable for CDN delivery; write the 4–5 line integration code snippet PAs paste into their own SDKs.
**Depends on:** T6, T7 (all public methods must be implemented before the final bundle is meaningful)

## T9 — Unit tests
Add unit tests (Jest or Vitest) covering signal collection, session logic, and the two public methods (mocking the API client).
**Depends on:** T3, T4, T6, T7 (tests are written against completed modules)

## T10 — README & example integration page
Write a README covering installation, the integration snippet, public API reference, and a minimal example HTML page demonstrating end-to-end usage.
**Depends on:** T8 (integration snippet), T6, T7 (public API is finalised)

---

## Parallel execution opportunities

| Group | Tasks | Condition |
|-------|-------|-----------|
| 1 | T3, T4 | Both can start together once T2 is done — they are independent of each other |
| 2 | T6, T7 | T7 depends on T6's transaction ID concept, but implementation can largely be written in parallel if the interface contract (transaction ID type/shape) is agreed upfront |
| 3 | T9, T10 | Once T8 is done, tests and docs have no dependency on each other and can be written simultaneously |
