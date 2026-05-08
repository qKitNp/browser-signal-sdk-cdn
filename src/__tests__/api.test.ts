import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClient, ZovenApiError } from "../api";

type FetchResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

const fetchMock = vi.fn();
const VALID_PUBLISHABLE_KEY = `zvn_pub_${"a".repeat(32)}`;
const BROWSER_SIGNALS = {
  referrer: "",
  historyLength: 1,
  elapsedMs: 500,
  userAgent: "Mozilla/5.0 Chrome/120.0.0.0",
  timezone: "Asia/Kolkata",
  language: "en-IN",
  screen: { width: 1440, height: 900 },
  platform: "MacIntel",
  cookieEnabled: true,
  webdriver: false,
};

function makeBrowserSignals(overrides: Partial<typeof BROWSER_SIGNALS> = {}) {
  return {
    ...BROWSER_SIGNALS,
    ...overrides,
  };
}

function makeOkResponse(body: unknown): Promise<FetchResponse> {
  return Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve(body),
  });
}

describe("ApiClient", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  describe("initiateTransaction", () => {
    it("POSTs attempt with X-Publishable-Key and browser_signals", async () => {
      const client = new ApiClient(VALID_PUBLISHABLE_KEY, "txn-1");
      const signals = makeBrowserSignals();
      vi.spyOn(Date, "now").mockReturnValue(1712345678000);

      fetchMock.mockResolvedValueOnce(
        await makeOkResponse({
          zvn_transaction_id: "zvn-txn-1",
          zvn_recommends: "allow",
        }),
      );

      await client.initiateTransaction(signals);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, options] = fetchMock.mock.calls[0] as [
        string,
        { method: string; headers: Record<string, string>; body: string },
      ];

      expect(url).toBe("http://localhost:8002/api/sdk/transactions/attempt");
      expect(options.method).toBe("POST");
      expect(options.headers["Content-Type"]).toBe("application/json");
      expect(options.headers["X-Publishable-Key"]).toBe(VALID_PUBLISHABLE_KEY);
      expect(JSON.parse(options.body)).toMatchObject({
        transaction_id: "txn-1",
        browser_signals: {
          referrer: signals.referrer,
          history_length: signals.historyLength,
          elapsed_ms: signals.elapsedMs,
          collected_at: 1712345678000,
          userAgent: signals.userAgent,
          timezone: signals.timezone,
          language: signals.language,
          screen: signals.screen,
          platform: signals.platform,
          cookieEnabled: signals.cookieEnabled,
          webdriver: signals.webdriver,
        },
      });
    });

    it("maps snake_case response into camelCase", async () => {
      const client = new ApiClient(VALID_PUBLISHABLE_KEY, "txn-1");

      fetchMock.mockResolvedValueOnce(
        await makeOkResponse({
          zvn_transaction_id: "zvn-txn-9",
          zvn_recommends: "allow",
        }),
      );

      const response = await client.initiateTransaction({
        ...makeBrowserSignals(),
      });

      expect(response).toEqual({
        zvnTransactionId: "zvn-txn-9",
        zvnRecommends: "allow",
      });
    });

    it("throws ZovenApiError on non-2xx responses", async () => {
      const client = new ApiClient(VALID_PUBLISHABLE_KEY, "txn-1");

      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: () =>
          Promise.resolve({
            error: {
              code: "BAD_REQUEST_ERROR",
              description: "transaction_id is required",
            },
          }),
      });

      await expect(
        client.initiateTransaction({
          ...makeBrowserSignals(),
        }),
      ).rejects.toMatchObject<Partial<ZovenApiError>>({
        name: "ZovenApiError",
        status: 400,
        code: "BAD_REQUEST_ERROR",
        description: "transaction_id is required",
      });
    });
  });

  describe("identifyPayment()", () => {
    it("POSTs identifyPayment with zvnTransactionId", async () => {
      const client = new ApiClient(VALID_PUBLISHABLE_KEY, "txn-1");

      fetchMock.mockResolvedValueOnce(
        await makeOkResponse({ zvn_transaction_id: "zvn-txn-4" }),
      );

      await client.identifyPayment("zvn-txn-4");

      const [url, options] = fetchMock.mock.calls[0] as [
        string,
        { method: string; body: string },
      ];

      expect(url).toBe("http://localhost:8002/api/sdk/transactions/identify");
      expect(options.method).toBe("POST");
      expect(options.headers["X-Publishable-Key"]).toBe(VALID_PUBLISHABLE_KEY);
      expect(JSON.parse(options.body)).toMatchObject({
        transaction_id: "txn-1",
        zvn_transaction_id: "zvn-txn-4",
      });
    });

    it("omits zvnTransactionId when not provided", async () => {
      const client = new ApiClient(VALID_PUBLISHABLE_KEY, "txn-1");

      fetchMock.mockResolvedValueOnce(
        await makeOkResponse({ zvn_transaction_id: "zvn-txn-5" }),
      );

      await client.identifyPayment();

      const body = JSON.parse(
        (fetchMock.mock.calls[0] as [string, { body: string }])[1].body,
      ) as {
        transaction_id: string;
        zvn_transaction_id?: string;
      };

      expect(body.transaction_id).toBe("txn-1");
      expect(body.zvn_transaction_id).toBeUndefined();
    });
  });

  describe("submitFraudDetectionSession()", () => {
    it("POSTs fraud fields with transaction_id", async () => {
      const client = new ApiClient(VALID_PUBLISHABLE_KEY, "txn-1");

      fetchMock.mockResolvedValueOnce(await makeOkResponse({}));

      await client.submitFraudDetectionSession({
        email: {
          statistics: {
            totalKeys: 1,
            backspaceCount: 0,
            shiftCount: 0,
            spaceCount: 0,
            shiftAfterSpaceCount: 0,
            arrowKeyCount: 0,
            deleteCount: 0,
            pasteCount: 0,
          },
          sequence: [],
        },
      });

      const body = JSON.parse(
        (fetchMock.mock.calls[0] as [string, { body: string }])[1].body,
      ) as {
        transaction_id: string;
      };

      expect(body.transaction_id).toBe("txn-1");
    });
  });
});
