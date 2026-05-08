# browser-signal-sdk

Zoven's browser signal SDK for payment aggregators and checkout SDKs. It captures lightweight browser signals, sends them to Zoven at checkout start, and links the resulting transaction back to the PA's payment ID after payment completes.

## How it works

1. The PA loads the SDK with `data-publishable-key` and `data-transaction-id` on the script tag (or calls `init`) and the SDK auto-initializes.
2. When the checkout opens, the PA calls `payment_attempt(callback, onError?)`.
3. The SDK collects browser signals, calls Zoven, and passes the pre-auth recommendation to the callback.
4. After the payment is identified, the PA calls `payment_identify(onError?)` to confirm the transaction link.

## Installation

### CDN

Use the CDN bundle in PA checkout integrations. The URL below is a placeholder until the production CDN path is finalized.

```js
(function () {
  try {
    var s = document.createElement('script');
    s.src = 'https://cdn.zoven.ai/browser-signal-sdk.min.js'; // placeholder — replace with final URL
    s.setAttribute('data-publishable-key', 'YOUR_PUBLISHABLE_KEY'); // your Zoven publishable key
    s.setAttribute('data-transaction-id', 'PA_TRANSACTION_ID'); // payment aggregator transaction ID
    s.async = true;                                            // non-blocking, won't delay page load
    document.head.appendChild(s);
  } catch (e) {}                                               // load failure won't affect checkout
})();
```

### npm

```bash
npm install browser-signal-sdk
```

```ts
import { init } from 'browser-signal-sdk';

const sdk = init({
  publishableKey: 'YOUR_PUBLISHABLE_KEY',
  transactionId: 'PA_TRANSACTION_ID',
});
```

`transactionId` is required and should be the payment aggregator's unique identifier for the current payment transaction.

## API Reference

### `payment_attempt(callback?, onError?)`

Calls the initiate-transaction API with browser signals.

- `callback`: `(zvnRecommends: 'approve' | 'reject') => void`
- `onError`: `(error: Error) => void` optional error handler for request failures

Example:

```ts
sdk.payment_attempt(
  (zvnRecommends) => {
    if (zvnRecommends === 'reject') abortPayment();
  },
  (error) => console.error('payment_attempt failed', error),
);
```

### `payment_identify(onError?)`

Confirms the initialized PA transaction ID against Zoven's transaction ID.

- `onError`: `(error: Error) => void` optional error handler for request failures

This method is safe to call even if `payment_attempt()` was never called. In that case the backend can create the transaction during identification.

Example:

```ts
sdk.payment_identify((error) => {
  console.error('payment_identify failed', error);
});
```

## Data Collected

- `document.referrer`
- `history.length`
- elapsed time between SDK load and `payment_attempt()`
- browser user agent
- browser timezone
- browser language
- screen width and height
- browser platform
- whether cookies are enabled
- whether the browser reports WebDriver automation
- `transaction_id` provided by the SDK integrator at initialization (`transactionId`)

## Browser Support

Chrome 80+, Firefox 80+, Safari 13+, and Edge 80+.

