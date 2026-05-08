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
export declare class ZovenSDKInstance {
    readonly state: SDKState;
    private readonly api;
    private readonly keystrokes;
    private lastZvnTransactionId;
    constructor(config: SDKConfig);
    watch_fields(elementIds: string[]): () => void;
    submit_keystrokes(onError?: SubmitKeystrokesErrorCallback): Promise<void>;
    collectSignals(): import("./signals").BrowserSignals;
    payment_attempt(callback?: PaymentAttemptCallback, onError?: PaymentAttemptErrorCallback): Promise<void>;
    payment_identify(onError?: PaymentIdentifyErrorCallback): void;
}
