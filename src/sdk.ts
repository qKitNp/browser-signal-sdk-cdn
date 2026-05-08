import { collectSignals } from './signals';
import { ApiClient, assertValidPublishableKey } from './api';
import { KeystrokeCollector } from './keystrokes';
export type { BrowserSignals } from './signals';
export type { InitiateTransactionResponse, IdentifyPaymentResponse } from './api';
export type { FieldData, FieldStatistics, KeystrokeEntry } from './keystrokes';
export { ZovenApiError, InvalidPublishableKeyError } from './api';

export interface SDKConfig {
  publishableKey: string;
  transactionId: string;
  apiUrl?: string;
}

export interface SDKState {
  publishableKey: string;
  transactionId: string;
  loadTimestamp: number;
}

type PaymentAttemptCallback = (zvnRecommends: string) => void;
type PaymentAttemptErrorCallback = (error: Error) => void;
type PaymentIdentifyErrorCallback = (error: Error) => void;
type SubmitKeystrokesErrorCallback = (error: Error) => void;

export class ZovenSDKInstance {
  readonly state: SDKState;
  private readonly api: ApiClient;
  private readonly keystrokes: KeystrokeCollector;
  private lastZvnTransactionId: string | null = null;

  constructor(config: SDKConfig) {
    assertValidPublishableKey(config.publishableKey);
    if (!config.transactionId || config.transactionId.trim().length === 0) {
      throw new Error('Invalid transactionId: expected a non-empty string');
    }

    const transactionId = config.transactionId;
    this.state = {
      publishableKey: config.publishableKey,
      transactionId,
      loadTimestamp: Date.now(),
    };
    this.api = new ApiClient(config.publishableKey, transactionId, config.apiUrl);
    this.keystrokes = new KeystrokeCollector();
  }

  watch_fields(elementIds: string[]): () => void {
    return this.keystrokes.watch(elementIds);
  }

  submit_keystrokes(onError?: SubmitKeystrokesErrorCallback): Promise<void> {
    const fields = this.keystrokes.snapshot();
    if (Object.keys(fields).length === 0) return Promise.resolve();

    return this.api
      .submitFraudDetectionSession(fields)
      .then(() => {
        this.keystrokes.reset();
      })
      .catch((error: unknown) => {
        if (onError) {
          onError(error instanceof Error ? error : new Error(String(error)));
        }
      });
  }

  collectSignals() {
    return collectSignals(this.state.loadTimestamp);
  }

  payment_attempt(
    callback?: PaymentAttemptCallback,
    onError?: PaymentAttemptErrorCallback,
  ): Promise<void> {
    const signals = this.collectSignals();

    return this.api
      .initiateTransaction(signals)
      .then((response) => {
        this.lastZvnTransactionId = response.zvnTransactionId;
        if (callback) callback(response.zvnRecommends);
      })
      .catch((error: unknown) => {
        if (onError) {
          onError(error instanceof Error ? error : new Error(String(error)));
        }
      });
  }

  payment_identify(
    onError?: PaymentIdentifyErrorCallback,
  ): void {
    this.api
      .identifyPayment(this.lastZvnTransactionId ?? undefined)
      .catch((error: unknown) => {
        if (onError) {
          onError(error instanceof Error ? error : new Error(String(error)));
        }
      });
  }
}
