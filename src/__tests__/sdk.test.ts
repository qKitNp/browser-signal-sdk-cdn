import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZovenSDKInstance } from '../sdk';
import { init } from '../index';
import { InvalidPublishableKeyError } from '../api';

type FetchResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

const fetchMock = vi.fn();
const VALID_PUBLISHABLE_KEY = `zvn_pub_${'a'.repeat(32)}`;
const VALID_TRANSACTION_ID = 'pa-transaction-1';

function makeOkResponse(body: unknown): Promise<FetchResponse> {
  return Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve(body),
  });
}

describe('ZovenSDKInstance', () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.ZovenSDK = undefined;
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('payment_attempt calls callback and stores the returned zvn transaction ID', async () => {
    const sdk = new ZovenSDKInstance({
      publishableKey: VALID_PUBLISHABLE_KEY,
      transactionId: VALID_TRANSACTION_ID,
    });
    const callback = vi.fn();

    fetchMock.mockResolvedValueOnce(
      await makeOkResponse({
        zvn_transaction_id: 'zvn-txn-1',
        zvn_recommends: 'allow',
      }),
    );

    await sdk.payment_attempt(callback);

    const attemptBody = JSON.parse(
      (fetchMock.mock.calls[0] as [string, { body: string }])[1].body,
    ) as {
      transaction_id: string;
    };

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith('allow');
    expect(attemptBody.transaction_id).toBe(VALID_TRANSACTION_ID);

    fetchMock.mockResolvedValueOnce(
      await makeOkResponse({ zvn_transaction_id: 'zvn-txn-2' }),
    );

    sdk.payment_identify();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    const body = JSON.parse((fetchMock.mock.calls[1] as [string, { body: string }])[1].body) as {
      zvn_transaction_id?: string;
      transaction_id: string;
    };

    expect(body.transaction_id).toBe(VALID_TRANSACTION_ID);
    expect(body.zvn_transaction_id).toBe('zvn-txn-1');
  });

  it('payment_attempt routes failures to onError', async () => {
    const sdk = new ZovenSDKInstance({
      publishableKey: VALID_PUBLISHABLE_KEY,
      transactionId: VALID_TRANSACTION_ID,
    });
    const onError = vi.fn();
    const callback = vi.fn();

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: () => Promise.resolve({}),
    });

    await sdk.payment_attempt(callback, onError);

    expect(callback).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toBeInstanceOf(Error);
  });

  it('payment_identify omits zvnTransactionId when payment_attempt was not called', async () => {
    const sdk = new ZovenSDKInstance({
      publishableKey: VALID_PUBLISHABLE_KEY,
      transactionId: VALID_TRANSACTION_ID,
    });

    fetchMock.mockResolvedValueOnce(
      await makeOkResponse({ zvn_transaction_id: 'zvn-txn-3' }),
    );

    sdk.payment_identify();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    const body = JSON.parse((fetchMock.mock.calls[0] as [string, { body: string }])[1].body) as {
      zvn_transaction_id?: string;
      transaction_id: string;
    };

    expect(body.transaction_id).toBe(VALID_TRANSACTION_ID);
    expect(body.zvn_transaction_id).toBeUndefined();
  });

  it('payment_identify routes failures to onError', async () => {
    const sdk = new ZovenSDKInstance({
      publishableKey: VALID_PUBLISHABLE_KEY,
      transactionId: VALID_TRANSACTION_ID,
    });
    const onError = vi.fn();

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: () => Promise.resolve({}),
    });

    sdk.payment_identify(onError);

    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
  });

  it('works without callbacks', async () => {
    const sdk = new ZovenSDKInstance({
      publishableKey: VALID_PUBLISHABLE_KEY,
      transactionId: VALID_TRANSACTION_ID,
    });

    fetchMock.mockResolvedValueOnce(
      await makeOkResponse({
        zvn_transaction_id: 'zvn-txn-4',
        zvn_recommends: 'allow',
      }),
    );
    await expect(sdk.payment_attempt()).resolves.toBeUndefined();

    fetchMock.mockResolvedValueOnce(
      await makeOkResponse({ zvn_transaction_id: 'zvn-txn-5' }),
    );
    sdk.payment_identify();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('throws InvalidPublishableKeyError for invalid publishable key formats', () => {
    expect(
      () => new ZovenSDKInstance({ publishableKey: 'pk-1', transactionId: VALID_TRANSACTION_ID }),
    ).toThrow(
      InvalidPublishableKeyError,
    );
    expect(
      () =>
        new ZovenSDKInstance({
          publishableKey: `zvx_pub_${'a'.repeat(32)}`,
          transactionId: VALID_TRANSACTION_ID,
        }),
    ).toThrow(InvalidPublishableKeyError);
    expect(
      () =>
        new ZovenSDKInstance({
          publishableKey: `zvn_pub_${'a'.repeat(31)}`,
          transactionId: VALID_TRANSACTION_ID,
        }),
    ).toThrow(InvalidPublishableKeyError);
    expect(
      () =>
        new ZovenSDKInstance({
          publishableKey: `zvn_pub_${'a'.repeat(33)}`,
          transactionId: VALID_TRANSACTION_ID,
        }),
    ).toThrow(InvalidPublishableKeyError);
    expect(
      () => new ZovenSDKInstance({ publishableKey: '', transactionId: VALID_TRANSACTION_ID }),
    ).toThrow(
      InvalidPublishableKeyError,
    );
  });

  it('throws when transactionId is missing or blank', () => {
    expect(
      () => new ZovenSDKInstance({ publishableKey: VALID_PUBLISHABLE_KEY, transactionId: '' }),
    ).toThrow('Invalid transactionId');
    expect(
      () =>
        new ZovenSDKInstance({
          publishableKey: VALID_PUBLISHABLE_KEY,
          transactionId: '   ',
        }),
    ).toThrow('Invalid transactionId');
  });

  it('init throws for invalid publishable key', () => {
    expect(() => init({ publishableKey: 'pk-1', transactionId: VALID_TRANSACTION_ID })).toThrow(
      InvalidPublishableKeyError,
    );
  });
});
