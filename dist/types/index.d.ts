import { ZovenSDKInstance } from './sdk';
export type { SDKConfig, BrowserSignals, InitiateTransactionResponse, IdentifyPaymentResponse, FieldData, FieldStatistics, KeystrokeEntry, } from './sdk';
export { ZovenSDKInstance };
export { InvalidPublishableKeyError, ZovenApiError } from './api';
export type { ZovenApiError as ZovenApiErrorType, InvalidPublishableKeyError as InvalidPublishableKeyErrorType } from './api';
declare global {
    interface Window {
        ZovenSDK: ZovenSDKInstance | undefined;
    }
}
export declare function init(config: {
    publishableKey: string;
    transactionId: string;
    apiUrl?: string;
}): ZovenSDKInstance;
