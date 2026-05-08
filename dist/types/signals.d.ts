export interface BrowserScreen {
    width: number;
    height: number;
}
export interface BrowserSignals {
    referrer: string;
    historyLength: number;
    elapsedMs: number;
    userAgent: string;
    timezone: string | null;
    language: string;
    screen: BrowserScreen;
    platform: string;
    cookieEnabled: boolean | null;
    webdriver: boolean | null;
}
export declare function collectSignals(loadTimestamp: number): BrowserSignals;
