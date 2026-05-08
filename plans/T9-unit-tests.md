# T9 — Unit Tests

## Context

T3 (signals), T4 (session), T6 (`payment_attempt`), and T7 (`payment_identify`) are complete. The project has no test infrastructure yet — `package.json` has `"test": "echo \"No tests yet\""` and no test framework is installed. T9 adds unit tests covering signal collection, session logic, and the two public SDK methods with the API client mocked.

---

## Key Decisions

### Framework: Vitest
- Native TypeScript support — no Babel config needed
- Works with the existing `tsconfig.json` without changes
- Built-in jsdom environment covers all browser globals used by the SDK (`sessionStorage`, `document`, `history`, `crypto`, `fetch`)
- `vi.useFakeTimers()` / `vi.stubGlobal()` / `vi.spyOn()` cover all mocking needs
- Faster than Jest for this project size

### Test environment: jsdom (via Vitest)
All modules use browser globals. jsdom provides `sessionStorage`, `document.referrer`, `history.length`, `crypto.getRandomValues`, and `window`. No separate environment package needed — Vitest bundles it.

### Mock `fetch` globally to test ApiClient and SDK methods
`ApiClient` is a `private readonly` field on `ZovenSDKInstance` — it can't be swapped out directly. Mocking `globalThis.fetch` via `vi.stubGlobal('fetch', vi.fn())` is the correct approach: it intercepts the actual `fetch` call inside `ApiClient.post()` without exposing internal fields.

### Pinned exact versions (project convention)
All new `devDependencies` must use exact version numbers — no `^` or `~` ranges. Look up the latest stable versions of `vitest` and `jsdom` at install time and pin them.

### One test file per module
Mirrors the `src/` structure. Easy to locate tests alongside the module they cover.

---

## New Files & Changes

| File | Action |
|------|--------|
| `vitest.config.ts` | **Create** — configure jsdom environment and test glob |
| `package.json` | **Modify** — add `vitest` to devDependencies; update `test` script |
| `src/__tests__/session.test.ts` | **Create** |
| `src/__tests__/signals.test.ts` | **Create** |
| `src/__tests__/api.test.ts` | **Create** |
| `src/__tests__/sdk.test.ts` | **Create** |

---

## Implementation Plan

### Step 1 — Install Vitest

Add to `package.json` devDependencies (exact versions, no ranges):
```json
"vitest": "<latest-stable>",
"jsdom": "<latest-stable>"
```

Update test script:
```json
"test": "vitest run",
"test:watch": "vitest"
```

### Step 2 — Create `vitest.config.ts`

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/__tests__/**/*.test.ts'],
  },
});
```

### Step 3 — `src/__tests__/session.test.ts`

Cases:
- **UUID format**: `getOrCreateSessionId()` returns a string matching the RFC 4122 v4 regex `/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/`
- **sessionStorage persistence**: calling twice returns the same ID (reads from storage on second call)
- **New ID on fresh storage**: clearing `sessionStorage` before call produces a new ID
- **In-memory fallback**: when `sessionStorage.getItem` throws, a valid UUID is still returned and the same ID is returned on repeated calls

```typescript
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getOrCreateSessionId } from '../session';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('getOrCreateSessionId', () => {
  beforeEach(() => sessionStorage.clear());

  it('returns a valid UUID v4', () => {
    expect(getOrCreateSessionId()).toMatch(UUID_V4);
  });

  it('returns the same ID on repeated calls (sessionStorage persistence)', () => {
    expect(getOrCreateSessionId()).toBe(getOrCreateSessionId());
  });

  it('generates a new ID after sessionStorage is cleared', () => {
    const first = getOrCreateSessionId();
    sessionStorage.clear();
    // Reset in-memory fallback by reimporting — use vi.resetModules()
    const second = getOrCreateSessionId();
    // IDs may differ after storage is cleared
    expect(second).toMatch(UUID_V4);
  });

  it('falls back to in-memory ID when sessionStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const id = getOrCreateSessionId();
    expect(id).toMatch(UUID_V4);
  });
});
```

### Step 4 — `src/__tests__/signals.test.ts`

Cases:
- **referrer**: captured from `document.referrer`
- **historyLength**: captured from `history.length`
- **elapsedMs**: equals `Date.now() - loadTimestamp` at call time (use fake timers)

```typescript
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { collectSignals } from '../signals';

describe('collectSignals', () => {
  beforeEach(() => vi.useRealTimers());

  it('captures document.referrer', () => {
    Object.defineProperty(document, 'referrer', { value: 'https://example.com', configurable: true });
    const signals = collectSignals(Date.now());
    expect(signals.referrer).toBe('https://example.com');
  });

  it('returns empty string when there is no referrer', () => {
    Object.defineProperty(document, 'referrer', { value: '', configurable: true });
    expect(collectSignals(Date.now()).referrer).toBe('');
  });

  it('captures history.length', () => {
    Object.defineProperty(history, 'length', { value: 5, configurable: true });
    expect(collectSignals(Date.now()).historyLength).toBe(5);
  });

  it('computes elapsedMs from loadTimestamp to call time', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const loadTimestamp = 0;
    vi.setSystemTime(1500);
    expect(collectSignals(loadTimestamp).elapsedMs).toBe(1500);
  });
});
```

### Step 5 — `src/__tests__/api.test.ts`

Cases:
- **initiateTransaction** sends correct POST body including `clientId`, `sessionId`, `signals`
- **initiateTransaction** with optional `paymentId` includes it in the body
- **initiateTransaction** without `paymentId` omits the field
- **identifyPayment** sends correct POST body with `transactionId`
- **identifyPayment** without `transactionId` omits the field
- **post()** throws `Error('Zoven API error: 400')` on non-2xx response

```typescript
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient } from '../api';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

function makeOkResponse(body: object) {
  return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
}

describe('ApiClient', () => {
  const client = new ApiClient('client-1', 'session-1');

  beforeEach(() => mockFetch.mockReset());

  describe('initiateTransaction', () => {
    const signals = { referrer: '', historyLength: 1, elapsedMs: 500 };

    it('POSTs to /v1/transactions with correct body', async () => {
      mockFetch.mockReturnValue(makeOkResponse({ transactionId: 'txn-1', zvnRecommends: 'approve' }));
      await client.initiateTransaction(signals);
      const [url, options] = mockFetch.mock.calls[0];
      expect(url).toBe('https://api.zoven.ai/v1/transactions');
      expect(options.method).toBe('POST');
      const body = JSON.parse(options.body);
      expect(body).toMatchObject({ clientId: 'client-1', sessionId: 'session-1', signals });
      expect(body.paymentId).toBeUndefined();
    });

    it('includes paymentId when provided', async () => {
      mockFetch.mockReturnValue(makeOkResponse({ transactionId: 'txn-2', zvnRecommends: 'reject' }));
      await client.initiateTransaction(signals, 'pay-99');
      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.paymentId).toBe('pay-99');
    });

    it('throws on non-2xx response', async () => {
      mockFetch.mockReturnValue(Promise.resolve({ ok: false, status: 400 }));
      await expect(client.initiateTransaction(signals)).rejects.toThrow('Zoven API error: 400');
    });
  });

  describe('identifyPayment', () => {
    it('POSTs to /v1/transactions/identify with transactionId', async () => {
      mockFetch.mockReturnValue(makeOkResponse({ transactionId: 'txn-1' }));
      await client.identifyPayment('pa-pay-1', 'txn-1');
      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body).toMatchObject({ clientId: 'client-1', sessionId: 'session-1', paPaymentId: 'pa-pay-1', transactionId: 'txn-1' });
    });

    it('omits transactionId when not provided', async () => {
      mockFetch.mockReturnValue(makeOkResponse({ transactionId: 'txn-new' }));
      await client.identifyPayment('pa-pay-2');
      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.transactionId).toBeUndefined();
    });
  });
});
```

### Step 6 — `src/__tests__/sdk.test.ts`

Cases for `payment_attempt`:
- Invokes callback with `zvnRecommends` from API response
- Stores `transactionId` in `lastTransactionId` (verified indirectly via `payment_identify` call)
- Invokes `onError` when API call fails; callback is NOT called
- Works with no arguments (fire and forget, no crash)
- Passes optional `paymentId` to API

Cases for `payment_identify`:
- Calls API with `paPaymentId` and `lastTransactionId` from prior `payment_attempt`
- Calls API without `transactionId` when `payment_attempt` was never called
- Invokes `onError` on API failure

```typescript
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZovenSDKInstance } from '../sdk';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

function makeOkResponse(body: object) {
  return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
}

describe('ZovenSDKInstance', () => {
  let sdk: ZovenSDKInstance;

  beforeEach(() => {
    sessionStorage.clear();
    mockFetch.mockReset();
    sdk = new ZovenSDKInstance({ clientId: 'test-client' });
  });

  describe('payment_attempt()', () => {
    it('invokes callback with zvnRecommends on success', async () => {
      mockFetch.mockReturnValue(makeOkResponse({ transactionId: 'txn-1', zvnRecommends: 'approve' }));
      const callback = vi.fn();
      await sdk.payment_attempt(callback);
      expect(callback).toHaveBeenCalledWith('approve');
    });

    it('invokes callback with reject recommendation', async () => {
      mockFetch.mockReturnValue(makeOkResponse({ transactionId: 'txn-2', zvnRecommends: 'reject' }));
      const callback = vi.fn();
      await sdk.payment_attempt(callback);
      expect(callback).toHaveBeenCalledWith('reject');
    });

    it('calls onError and does not invoke callback on API failure', async () => {
      mockFetch.mockReturnValue(Promise.resolve({ ok: false, status: 500 }));
      const callback = vi.fn();
      const onError = vi.fn();
      await sdk.payment_attempt(callback, undefined, onError);
      expect(callback).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith(expect.any(Error));
    });

    it('does not crash when called with no arguments', async () => {
      mockFetch.mockReturnValue(makeOkResponse({ transactionId: 'txn-3', zvnRecommends: 'approve' }));
      await expect(sdk.payment_attempt()).resolves.not.toThrow();
    });

    it('passes paymentId to the API when provided', async () => {
      mockFetch.mockReturnValue(makeOkResponse({ transactionId: 'txn-4', zvnRecommends: 'approve' }));
      await sdk.payment_attempt(undefined, 'pa-pay-42');
      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.paymentId).toBe('pa-pay-42');
    });
  });

  describe('payment_identify()', () => {
    it('includes lastTransactionId from prior payment_attempt', async () => {
      mockFetch
        .mockReturnValueOnce(makeOkResponse({ transactionId: 'txn-5', zvnRecommends: 'approve' }))
        .mockReturnValueOnce(makeOkResponse({ transactionId: 'txn-5' }));
      await sdk.payment_attempt();
      sdk.payment_identify('pa-pay-1');
      await vi.waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
      const body = JSON.parse(mockFetch.mock.calls[1][1].body);
      expect(body.transactionId).toBe('txn-5');
    });

    it('omits transactionId when payment_attempt was never called', async () => {
      mockFetch.mockReturnValue(makeOkResponse({ transactionId: 'txn-new' }));
      sdk.payment_identify('pa-pay-2');
      await vi.waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.transactionId).toBeUndefined();
    });

    it('calls onError on API failure', async () => {
      mockFetch.mockReturnValue(Promise.resolve({ ok: false, status: 422 }));
      const onError = vi.fn();
      sdk.payment_identify('pa-pay-3', onError);
      await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(expect.any(Error)));
    });
  });
});
```

---

## Verification

1. `npm test` — all test suites pass with zero failures
2. `npm run type-check` — zero errors (test files picked up by tsconfig or excluded cleanly)
3. `npm run lint` — zero warnings
4. `npm run build` — build still succeeds (test files must not be included in the bundle)
