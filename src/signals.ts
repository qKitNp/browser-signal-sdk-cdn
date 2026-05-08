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

export function collectSignals(loadTimestamp: number): BrowserSignals {
  return {
    referrer: document.referrer,
    historyLength: history.length,
    elapsedMs: Date.now() - loadTimestamp,
    userAgent: navigator.userAgent,
    timezone: getTimezone(),
    language: navigator.language,
    screen: {
      width: window.screen.width,
      height: window.screen.height,
    },
    platform: navigator.platform,
    cookieEnabled: typeof navigator.cookieEnabled === 'boolean' ? navigator.cookieEnabled : null,
    webdriver: typeof navigator.webdriver === 'boolean' ? navigator.webdriver : null,
  };
}

function getTimezone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}
