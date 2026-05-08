# T5 — API Client

## Context

T2 (SDK init), T3 (signal collection), and T4 (session management) are complete. `ZovenSDKInstance.state` now carries `clientId`, `sessionId`, and `loadTimestamp`. T5 builds the thin HTTP wrapper that T6 (`payment_attempt`) and T7 (`payment_identify`) will call. The backend base URL is `api.zoven.ai`; exact paths are placeholders until the backend spec is finalised.

Two endpoints are needed:

1. **Initiate Transaction** — called by T6. Sends collected signals + `clientId` + `sessionId` (+ optional `paymentId`). Returns a `transactionId` and a pre-auth recommendation (`zvnRecommends`).
2. **Identify Payment** — called by T7. Links PA's payment ID to Zoven's `transactionId`. If `payment_attempt()` was never called, the backend creates the transaction; the optional `transactionId` field handles this.

---

## Key Decisions

### Native `fetch`, no HTTP library
The project has no runtime dependencies. `fetch` is available in all esbuild browser targets (`chrome80`, `firefox80`, `safari13`, `edge80`). Adding a library would bloat the CDN bundle unnecessarily.

### New file: `src/api.ts`
Keeps the HTTP concern isolated — same pattern as `session.ts` and `signals.ts`. T6/T7 import from it directly via `ZovenSDKInstance`.

### `ApiClient` class, not a bag of functions
`clientId` and `sessionId` must go in every request. A class constructor captures them once so individual methods stay clean — no repetition, no risk of forgetting a field.

### Placeholder endpoint paths
- `POST /v1/transactions` — initiate transaction
- `POST /v1/transactions/identify` — identify payment

These are reasonable REST defaults and are easy to update in one place (`BASE_URL` + path strings in `src/api.ts`) when the backend spec lands.

### `zvnRecommends` typed as `'approve' | 'reject'`
The spec mentions the callback receives this value and gates `abortPayment()` on `'reject'`. Typing it as a union catches mismatches at compile time. Widening to `string` later is non-breaking.

### Error handling: throw on non-2xx
T6 and T7 will decide how to surface errors to PAs. The API client's job is only to detect the failure and surface it as a thrown `Error` with the HTTP status code. No retry logic at this layer.

---

## Implementation Plan

### Step 1 — Create `src/api.ts`

```typescript
const BASE_URL = 'https://api.zoven.ai';

export interface InitiateTransactionRequest {
  clientId: string;
  sessionId: string;
  signals: {
    referrer: string;
    historyLength: number;
    elapsedMs: number;
  };
  paymentId?: string;
}

export interface InitiateTransactionResponse {
  transactionId: string;
  zvnRecommends: 'approve' | 'reject';
}

export interface IdentifyPaymentRequest {
  clientId: string;
  sessionId: string;
  paPaymentId: string;
  transactionId?: string;
}

export interface IdentifyPaymentResponse {
  transactionId: string;
}

export class ApiClient {
  private readonly clientId: string;
  private readonly sessionId: string;

  constructor(clientId: string, sessionId: string) {
    this.clientId = clientId;
    this.sessionId = sessionId;
  }

  initiateTransaction(
    signals: InitiateTransactionRequest['signals'],
    paymentId?: string,
  ): Promise<InitiateTransactionResponse> {
    const body: InitiateTransactionRequest = {
      clientId: this.clientId,
      sessionId: this.sessionId,
      signals,
      ...(paymentId !== undefined && { paymentId }),
    };
    return this.post<InitiateTransactionResponse>('/v1/transactions', body);
  }

  identifyPayment(
    paPaymentId: string,
    transactionId?: string,
  ): Promise<IdentifyPaymentResponse> {
    const body: IdentifyPaymentRequest = {
      clientId: this.clientId,
      sessionId: this.sessionId,
      paPaymentId,
      ...(transactionId !== undefined && { transactionId }),
    };
    return this.post<IdentifyPaymentResponse>('/v1/transactions/identify', body);
  }

  private post<T>(path: string, body: unknown): Promise<T> {
    return fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((res) => {
      if (!res.ok) throw new Error(`Zoven API error: ${res.status}`);
      return res.json() as Promise<T>;
    });
  }
}
```

### Step 2 — Update `src/sdk.ts`

- Import `ApiClient` from `./api`
- Re-export request/response types so T6/T7 can type against them
- Add `private readonly api: ApiClient` field
- Instantiate in constructor: `this.api = new ApiClient(config.clientId, this.state.sessionId)`

```typescript
import { ApiClient } from './api';
export type {
  InitiateTransactionResponse,
  IdentifyPaymentResponse,
} from './api';

// Inside ZovenSDKInstance:
private readonly api: ApiClient;

constructor(config: SDKConfig) {
  const sessionId = getOrCreateSessionId();
  this.state = {
    clientId: config.clientId,
    sessionId,
    loadTimestamp: Date.now(),
  };
  this.api = new ApiClient(config.clientId, sessionId);
}
```

T6 will call `this.api.initiateTransaction(signals, paymentId?)`.  
T7 will call `this.api.identifyPayment(paPaymentId, transactionId?)`.

### Step 3 — Re-export public types from `src/index.ts`

```typescript
export type { InitiateTransactionResponse, IdentifyPaymentResponse } from './sdk';
```

---

## Files Created / Modified

| File | Action |
|------|--------|
| `src/api.ts` | **Create** — `ApiClient` class + request/response interfaces |
| `src/sdk.ts` | **Modify** — add `private api: ApiClient` field, instantiate in constructor, re-export types |
| `src/index.ts` | **Modify** — re-export `InitiateTransactionResponse`, `IdentifyPaymentResponse` |

---

## Verification

1. `npm run type-check` — zero errors
2. `npm run lint` — zero warnings
3. `npm run build` — all three outputs produced (`dist/`)
4. Smoke check: in browser console, inspect `window.ZovenSDK` — the instance should have an `api` property that is an `ApiClient` with `clientId` and `sessionId` set (note: `private` fields won't show in TS but are visible at runtime in the JS object)
