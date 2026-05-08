import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KeystrokeCollector } from '../keystrokes';
import { ZovenSDKInstance } from '../sdk';

const VALID_PUBLISHABLE_KEY = `zvn_pub_${'a'.repeat(32)}`;
const VALID_TRANSACTION_ID = 'pa-transaction-1';

function makeInput(id: string): HTMLInputElement {
  const el = document.createElement('input');
  el.id = id;
  el.type = 'text';
  document.body.appendChild(el);
  return el;
}

function fireKey(el: HTMLElement, type: 'keydown' | 'keyup', key: string, keyCode: number) {
  el.dispatchEvent(new KeyboardEvent(type, { key, keyCode, bubbles: true }));
}

function typeKey(el: HTMLElement, key: string, keyCode: number) {
  fireKey(el, 'keydown', key, keyCode);
  fireKey(el, 'keyup', key, keyCode);
}

describe('KeystrokeCollector', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('attaches to existing elements and records statistics', () => {
    makeInput('name');
    const collector = new KeystrokeCollector();
    collector.watch(['name']);

    const el = document.getElementById('name')!;
    typeKey(el, 'a', 65);
    typeKey(el, ' ', 32);
    typeKey(el, 'Shift', 16);
    typeKey(el, 'Backspace', 8);
    typeKey(el, 'ArrowLeft', 37);
    typeKey(el, 'Delete', 46);
    el.dispatchEvent(new Event('paste', { bubbles: true }));

    const snap = collector.snapshot();
    expect(snap.name.statistics).toEqual({
      totalKeys: 6,
      backspaceCount: 1,
      shiftCount: 1,
      spaceCount: 1,
      shiftAfterSpaceCount: 1,
      arrowKeyCount: 1,
      deleteCount: 1,
      pasteCount: 1,
    });
    expect(snap.name.sequence).toHaveLength(6);
    for (const entry of snap.name.sequence) {
      expect(typeof entry.press_time_ms).toBe('number');
      expect(typeof entry.seek_time_ms).toBe('number');
    }
    expect(snap.name.sequence[0].seek_time_ms).toBe(0);
  });

  it('records transition timing across watched fields', () => {
    makeInput('firstName');
    makeInput('lastName');
    const collector = new KeystrokeCollector();
    collector.watch(['firstName', 'lastName']);
    const nowSpy = vi.spyOn(performance, 'now');
    nowSpy
      .mockReturnValueOnce(100)
      .mockReturnValueOnce(150)
      .mockReturnValueOnce(450)
      .mockReturnValueOnce(500);

    typeKey(document.getElementById('firstName')!, 'a', 65);
    typeKey(document.getElementById('lastName')!, 'b', 66);

    const snap = collector.snapshot();
    expect(snap.firstName.sequence[0].seek_time_ms).toBe(0);
    expect(snap.lastName.sequence[0].seek_time_ms).toBe(300);
    nowSpy.mockRestore();
  });

  it('includes paste-only fields in snapshots', () => {
    makeInput('email');
    const collector = new KeystrokeCollector();
    collector.watch(['email']);

    document.getElementById('email')!.dispatchEvent(new Event('paste', { bubbles: true }));

    const snap = collector.snapshot();
    expect(snap.email.statistics.totalKeys).toBe(0);
    expect(snap.email.statistics.pasteCount).toBe(1);
    expect(snap.email.sequence).toEqual([]);
  });

  it('skips missing ids with a warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const collector = new KeystrokeCollector();
    collector.watch(['nope']);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(collector.snapshot()).toEqual({});
    warnSpy.mockRestore();
  });

  it('stop() removes listeners', () => {
    makeInput('card');
    const collector = new KeystrokeCollector();
    const stop = collector.watch(['card']);
    const el = document.getElementById('card')!;
    typeKey(el, 'a', 65);
    stop();
    typeKey(el, 'b', 66);
    expect(collector.snapshot().card.statistics.totalKeys).toBe(1);
  });

  it('snapshot omits fields with no keys; reset clears data', () => {
    makeInput('a');
    makeInput('b');
    const collector = new KeystrokeCollector();
    collector.watch(['a', 'b']);
    typeKey(document.getElementById('a')!, 'x', 88);

    let snap = collector.snapshot();
    expect(Object.keys(snap)).toEqual(['a']);

    collector.reset();
    snap = collector.snapshot();
    expect(snap).toEqual({});
  });
});

describe('ZovenSDKInstance.submit_keystrokes', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    window.ZovenSDK = undefined;
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('POSTs fraud detection session with transaction_id and fields then resets', async () => {
    makeInput('name');
    const sdk = new ZovenSDKInstance({
      publishableKey: VALID_PUBLISHABLE_KEY,
      transactionId: VALID_TRANSACTION_ID,
    });
    sdk.watch_fields(['name']);
    typeKey(document.getElementById('name')!, 'a', 65);

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve({}),
    });

    await sdk.submit_keystrokes();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toContain('/api/sdk/fraud-detection/sessions');
    expect(options.headers['X-Publishable-Key']).toBe(VALID_PUBLISHABLE_KEY);
    const body = JSON.parse(options.body) as {
      transaction_id: string;
      fields: Record<string, { statistics: { totalKeys: number } }>;
    };
    expect(body.transaction_id).toBe(sdk.state.transactionId);
    expect(body.fields.name.statistics.totalKeys).toBe(1);

    // Reset after success: a subsequent submit with no new keys should not fetch.
    await sdk.submit_keystrokes();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('skips fetch when no keystrokes have been recorded', async () => {
    const sdk = new ZovenSDKInstance({
      publishableKey: VALID_PUBLISHABLE_KEY,
      transactionId: VALID_TRANSACTION_ID,
    });
    await sdk.submit_keystrokes();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('routes errors to onError callback', async () => {
    makeInput('cvv');
    const sdk = new ZovenSDKInstance({
      publishableKey: VALID_PUBLISHABLE_KEY,
      transactionId: VALID_TRANSACTION_ID,
    });
    sdk.watch_fields(['cvv']);
    typeKey(document.getElementById('cvv')!, '1', 49);

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: () => Promise.resolve({}),
    });

    const onError = vi.fn();
    await sdk.submit_keystrokes(onError);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toBeInstanceOf(Error);
  });
});
