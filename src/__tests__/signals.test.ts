import { beforeEach, describe, expect, it, vi } from 'vitest';
import { collectSignals } from '../signals';

describe('collectSignals', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    Object.defineProperty(document, 'referrer', {
      value: '',
      configurable: true,
    });
    Object.defineProperty(history, 'length', {
      value: 1,
      configurable: true,
    });
  });

  it('captures direct browser and device fields', () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 Chrome/120.0.0.0',
      configurable: true,
    });
    Object.defineProperty(navigator, 'language', {
      value: 'en-IN',
      configurable: true,
    });
    Object.defineProperty(navigator, 'platform', {
      value: 'MacIntel',
      configurable: true,
    });
    Object.defineProperty(navigator, 'cookieEnabled', {
      value: true,
      configurable: true,
    });
    Object.defineProperty(navigator, 'webdriver', {
      value: false,
      configurable: true,
    });
    Object.defineProperty(window, 'screen', {
      value: { width: 1440, height: 900 },
      configurable: true,
    });
    vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
      resolvedOptions: () => ({ timeZone: 'Asia/Kolkata' }),
    } as Intl.DateTimeFormat);

    expect(collectSignals(Date.now())).toMatchObject({
      userAgent: 'Mozilla/5.0 Chrome/120.0.0.0',
      timezone: 'Asia/Kolkata',
      language: 'en-IN',
      screen: { width: 1440, height: 900 },
      platform: 'MacIntel',
      cookieEnabled: true,
      webdriver: false,
    });
  });

  it('captures document.referrer', () => {
    Object.defineProperty(document, 'referrer', {
      value: 'https://example.com',
      configurable: true,
    });

    expect(collectSignals(Date.now()).referrer).toBe('https://example.com');
  });

  it('captures history.length', () => {
    const expectedLength = history.length;

    expect(collectSignals(Date.now()).historyLength).toBe(expectedLength);
  });

  it('computes elapsedMs from the load timestamp', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);

    expect(collectSignals(250).elapsedMs).toBe(750);
  });
});
