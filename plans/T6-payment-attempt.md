# T6 — `payment_attempt()` Implementation

## Context

T2 (SDK init), T3 (signal collection), T4 (session management), and T5 (API client) are complete. `ZovenSDKInstance` in `src/sdk.ts` holds `state` (clientId, sessionId, loadTimestamp), a `private readonly api: ApiClient`, and a `collectSignals()` method. T6 wires these together into the first public method PAs call: `payment_attempt()`.

From the spec:
```js
payment_attempt((zvnRecommends) => {
  if (zvnRecommends === 'reject') abortPayment()
})
```

When called, the method must:
1. Collect current browser signals via `this.collectSignals()`
2. POST them to `/v1/transactions` via `this.api.initiateTransaction()`
3. Store the returned `transactionId` for T7 to consume
4. Invoke the optional callback with `zvnRecommends`

---

## Key Decisions

### Method signature: `payment_attempt(callback?, paymentId?)`
The spec shows the callback as the primary argument and `paymentId` as an optional secondary one ("optionally, PAs can also send the payment ID in the `payment_attempt` itself"). Callback first matches the spec's example usage and is more natural for PAs.

```typescript
payment_attempt(
  callback?: (zvnRecommends: 'approve' | 'reject') => void,
  paymentId?: string,
  onError?: (error: Error) => void,
): void
```

### Return `void`, not `Promise<void>`
The callback is the only API for receiving the pre-auth decision — there is no reason for PAs to await the method or chain on it. Returning `void` makes the contract explicit: fire and let the callbacks handle success and failure.

### `onError` callback for error handling
Since the method returns `void`, there is no surface for PAs to attach a `.catch()`. An `onError` callback is provided as an optional third argument. If the API call fails (non-2xx or network error), `onError` is invoked with the `Error`. If `onError` is not provided, the error is silently discarded — the merchant's page must never crash due to Zoven SDK failures.

### Store `lastTransactionId` as a private instance field
The spec states T7 (`payment_identify`) needs the transaction ID produced by T6, but also must work if T6 was never called (backend creates the transaction in that case). Storing the last transaction ID on the instance is the simplest approach — T7 reads `this.lastTransactionId` and passes it as an optional argument to `this.api.identifyPayment()`.

Per the spec: "every time these functions are called, a new transaction ID will be generated" — so `lastTransactionId` is overwritten on each call.

```typescript
private lastTransactionId: string | null = null;
```

### No error swallowing
If `initiateTransaction()` rejects (non-2xx from the API), the error propagates as a rejected Promise. The callback is not called. PAs own error handling at their call site.

### Named callback type: `PaymentAttemptCallback`
Keeps the method signature readable and lets T9 tests reference the type cleanly. Defined locally in `sdk.ts`, not exported (it's an implementation detail).

---

## Implementation Plan

### Step 1 — Update `src/sdk.ts`

Add `private lastTransactionId` field and `payment_attempt()` method to `ZovenSDKInstance`:

```typescript
type PaymentAttemptCallback = (zvnRecommends: 'approve' | 'reject') => void;

export class ZovenSDKInstance {
  readonly state: SDKState;
  private readonly api: ApiClient;
  private lastTransactionId: string | null = null;

  constructor(config: SDKConfig) { /* unchanged */ }

  collectSignals() { /* unchanged */ }

  payment_attempt(
    callback?: PaymentAttemptCallback,
    paymentId?: string,
  ): Promise<void> {
    const signals = this.collectSignals();
    return this.api.initiateTransaction(signals, paymentId).then((response) => {
      this.lastTransactionId = response.transactionId;
      if (callback) callback(response.zvnRecommends);
    });
  }

  // payment_identify() added in T7
}
```

`lastTransactionId` has package-internal visibility (`private`) — T7's `payment_identify()` method on the same class can access it directly.

### Step 2 — No changes needed to `src/index.ts` or `src/api.ts`
All types T6 uses (`InitiateTransactionResponse`, `BrowserSignals`) are already wired through. The public surface of the SDK doesn't change — `payment_attempt` is a new method on an already-exported class.

---

## Files Modified

| File | Action |
|------|--------|
| `src/sdk.ts` | **Modify** — add `private lastTransactionId: string \| null = null` field; add `payment_attempt()` method; add `PaymentAttemptCallback` local type |

---

## Verification

1. `npm run type-check` — zero errors
2. `npm run lint` — zero warnings
3. `npm run build` — all outputs produced
4. Browser smoke test:
   ```js
   // Mock the fetch so no real network call fires
   window.fetch = () => Promise.resolve({
     ok: true,
     json: () => Promise.resolve({ transactionId: 'txn-123', zvnRecommends: 'approve' })
   });

   window.ZovenSDK.payment_attempt((rec) => console.log('recommendation:', rec))
     .then(() => console.log('transactionId stored:', window.ZovenSDK));
   // Expected console output:
   // recommendation: approve
   ```
