import type { FieldData } from "./keystrokes";
export interface BrowserSignalsPayload {
    referrer: string;
    historyLength: number;
    elapsedMs: number;
    userAgent: string;
    timezone: string | null;
    language: string;
    screen: {
        width: number;
        height: number;
    };
    platform: string;
    cookieEnabled: boolean | null;
    webdriver: boolean | null;
}
export interface InitiateTransactionResponse {
    zvnTransactionId: string;
    zvnRecommends: string;
}
export interface IdentifyPaymentResponse {
    zvnTransactionId: string;
}
export declare class InvalidPublishableKeyError extends Error {
    constructor();
}
export declare class ZovenApiError extends Error {
    readonly status: number;
    readonly code?: string;
    readonly description?: string;
    constructor(status: number, code?: string, description?: string);
}
export declare function assertValidPublishableKey(key: unknown): asserts key is string;
export declare class ApiClient {
    private readonly publishableKey;
    private readonly transactionId;
    private readonly baseUrl;
    constructor(publishableKey: string, transactionId: string, baseUrl?: string);
    initiateTransaction(signals: BrowserSignalsPayload): Promise<InitiateTransactionResponse>;
    identifyPayment(zvnTransactionId?: string): Promise<IdentifyPaymentResponse>;
    submitFraudDetectionSession(fields: Record<string, FieldData>): Promise<void>;
    private post;
    private handleResponse;
}
