# T7 — `payment_identify()` Implementation

## Context

T2–T6 are complete. `ZovenSDKInstance` in `src/sdk.ts` now has:
- `private lastTransactionId: string | null = null` — set on every successful `payment_attempt()` call
- `private readonly api: ApiClient` — with `identifyPayment(paPaymentId, transactionId?)` available
- `payment_attempt()` already stores the transaction ID returned by the backend

T7 adds the second public method: `payment_identify(paPaymentId)`. Its job is to link the PA's payment ID to Zoven's transaction ID. Two scenarios:

1. **`payment_attempt()` was called first** — `lastTransactionId` is set; pass it to the API so the backend links the two IDs.
2. **`payment_attempt()` was never called** — `lastTransactionId` is `null`; pass `undefined` to the API and the backend auto-creates the transaction and links it.

From the spec:
```js
payment_identify('<PA's unique payment id>')
```

---

## Key Decisions

### Method signature: `payment_identify(paPaymentId, onError?)`
The spec shows `payment_identify` taking a single required argument — the PA's payment ID. No success callback is needed: the return value (`transactionId`) is Zoven-internal and the PA has no use for it. An `onError` callback is added for parity with `payment_attempt()` so PAs have a consistent error-handling pattern across both methods.

```typescript
payment_identify(
  paPaymentId: string,
  onError?: (error: Error) => void,
): void
```

### Pass `lastTransactionId ?? undefined` to `api.identifyPayment()`
`ApiClient.identifyPayment()` already accepts `transactionId` as an optional second argument. `null` would be passed as-is and might confuse the backend; coercing to `undefined` ensures the field is omitted from the JSON body entirely when absent.

```typescript
this.api.identifyPayment(paPaymentId, this.lastTransactionId ?? undefined)
```

### Return `void`, errors via `onError`
Consistent with `payment_attempt()`. Since the method returns `void`, unhandled rejections must be caught internally. If `onError` is not provided, the error is silently discarded — the merchant's page must never crash due to Zoven SDK failures.

### No new type aliases needed
`onError` uses the same `(error: Error) => void` shape as in T6. The local `PaymentAttemptErrorCallback` type is private to T6's area; T7 can define its own `PaymentIdentifyErrorCallback` alias inline in `sdk.ts` for consistency and readability.

---

## Implementation Plan

### Step 1 — Update `src/sdk.ts`

Add `PaymentIdentifyErrorCallback` local type and `payment_identify()` method to `ZovenSDKInstance`:

```typescript
type PaymentIdentifyErrorCallback = (error: Error) => void;

// Inside ZovenSDKInstance — replaces the T7 placeholder comment:
payment_identify(
  paPaymentId: string,
  onError?: PaymentIdentifyErrorCallback,
): void {
  this.api
    .identifyPayment(paPaymentId, this.lastTransactionId ?? undefined)
    .catch((error: unknown) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    });
}
```

### Step 2 — No changes to any other file
`IdentifyPaymentResponse` is already exported from `src/index.ts` (wired in T5). The public surface of the SDK doesn't change beyond the new method on the already-exported class.

---

## Files Modified

| File | Action |
|------|--------|
| `src/sdk.ts` | **Modify** — add `PaymentIdentifyErrorCallback` local type; add `payment_identify()` method; remove T7 placeholder comment |

---

## Verification

1. `npm run type-check` — zero errors
2. `npm run lint` — zero warnings
3. `npm run build` — all outputs produced
4. Browser smoke tests:

```js
// Mock fetch
window.fetch = () => Promise.resolve({
  ok: true,
  json: () => Promise.resolve({ transactionId: 'txn-456' }),
});

// Scenario A: payment_attempt() called first → lastTransactionId is set
window.ZovenSDK.payment_attempt(() => {});
window.ZovenSDK.payment_identify('pa-payment-99');
// → POST body should include transactionId: 'txn-...'

// Scenario B: payment_identify() called without prior payment_attempt()
// (fresh page load, ZovenSDK re-initialised)
window.ZovenSDK.payment_identify('pa-payment-99');
// → POST body should omit transactionId (backend auto-creates)

// Scenario C: error path
window.fetch = () => Promise.reject(new Error('network failure'));
window.ZovenSDK.payment_identify('pa-payment-99', (err) => console.error('caught:', err.message));
// Expected: caught: network failure
```
