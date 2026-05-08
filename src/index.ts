import { ZovenSDKInstance } from './sdk';
import { InvalidPublishableKeyError } from './api';
export type {
  SDKConfig,
  BrowserSignals,
  InitiateTransactionResponse,
  IdentifyPaymentResponse,
  FieldData,
  FieldStatistics,
  KeystrokeEntry,
} from './sdk';
export { ZovenSDKInstance };
export { InvalidPublishableKeyError, ZovenApiError } from './api';
export type { ZovenApiError as ZovenApiErrorType, InvalidPublishableKeyError as InvalidPublishableKeyErrorType } from './api';

declare global {
  interface Window {
    ZovenSDK: ZovenSDKInstance | undefined;
  }
}

export function init(config: { publishableKey: string; transactionId: string; apiUrl?: string }): ZovenSDKInstance {
  const existing = window.ZovenSDK as unknown;
  const isSdkInstance =
    !!existing &&
    typeof existing === 'object' &&
    typeof (existing as { payment_attempt?: unknown }).payment_attempt === 'function' &&
    typeof (existing as { payment_identify?: unknown }).payment_identify === 'function';

  if (isSdkInstance) return existing as ZovenSDKInstance;
  const instance = new ZovenSDKInstance(config);
  window.ZovenSDK = instance;
  return instance;
}

// Auto-init from script tag (IIFE / CDN path).
// document.currentScript must be captured synchronously at module evaluation time —
// it becomes null once the script finishes executing.
(function autoInit() {
  const script = document.currentScript as HTMLScriptElement | null;
  const publishableKey = script?.dataset?.publishableKey;
  const transactionId = script?.dataset?.transactionId;
  const apiUrl = script?.dataset?.apiUrl;
  if (!publishableKey) return; // no data-publishable-key attr → ESM consumers call init() themselves
  if (!transactionId) {
    console.error(new Error('Missing data-transaction-id for Zoven SDK auto-init'));
    return;
  }

  function onLoad() {
    try {
      init({
        publishableKey: publishableKey as string,
        transactionId: transactionId as string,
        apiUrl,
      });
    } catch (error: unknown) {
      if (error instanceof InvalidPublishableKeyError) {
        console.error(error);
        return;
      }
      throw error;
    }
  }

  // Initialize immediately when the script executes so `window.ZovenSDK`
  // is available to consumers without waiting for the window `load` event.
  onLoad();
})();
