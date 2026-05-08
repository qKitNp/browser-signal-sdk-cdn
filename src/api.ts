const DEFAULT_BASE_URL = "http://localhost:8002";
const PUBLISHABLE_KEY_PREFIX = "zvn_pub_";
const PUBLISHABLE_KEY_LENGTH = 40;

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

export class InvalidPublishableKeyError extends Error {
  constructor() {
    super(
      'Invalid publishable key format: expected "zvn_pub_" prefix and total length 40',
    );
    this.name = "InvalidPublishableKeyError";
  }
}

export class ZovenApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly description?: string;

  constructor(status: number, code?: string, description?: string) {
    super(description ?? `Zoven API error: ${status}`);
    this.name = "ZovenApiError";
    this.status = status;
    this.code = code;
    this.description = description;
  }
}

type ApiErrorBody = {
  error?: {
    code?: string;
    description?: string;
  };
};

type AttemptResponseBody = {
  zvn_transaction_id: string;
  zvn_recommends: string;
};

type IdentifyResponseBody = {
  zvn_transaction_id: string;
};

export function assertValidPublishableKey(key: unknown): asserts key is string {
  if (
    typeof key !== "string" ||
    key.length !== PUBLISHABLE_KEY_LENGTH ||
    !key.startsWith(PUBLISHABLE_KEY_PREFIX)
  ) {
    throw new InvalidPublishableKeyError();
  }
}

export class ApiClient {
  private readonly publishableKey: string;
  private readonly transactionId: string;
  private readonly baseUrl: string;

  constructor(publishableKey: string, transactionId: string, baseUrl?: string) {
    this.publishableKey = publishableKey;
    this.transactionId = transactionId;
    this.baseUrl = (baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  }

  async initiateTransaction(
    signals: BrowserSignalsPayload,
  ): Promise<InitiateTransactionResponse> {
    const body = {
      transaction_id: this.transactionId,
      browser_signals: {
        referrer: signals.referrer,
        history_length: signals.historyLength,
        elapsed_ms: signals.elapsedMs,
        collected_at: Date.now(),
        userAgent: signals.userAgent,
        timezone: signals.timezone,
        language: signals.language,
        screen: signals.screen,
        platform: signals.platform,
        cookieEnabled: signals.cookieEnabled,
        webdriver: signals.webdriver,
      },
    };

    const response = await this.post<AttemptResponseBody>(
      "/api/sdk/transactions/attempt",
      body,
    );
    return {
      zvnTransactionId: response.zvn_transaction_id,
      zvnRecommends: response.zvn_recommends,
    };
  }

  async identifyPayment(
    zvnTransactionId?: string,
  ): Promise<IdentifyPaymentResponse> {
    const body = {
      transaction_id: this.transactionId,
      ...(zvnTransactionId !== undefined && {
        zvn_transaction_id: zvnTransactionId,
      }),
    };
    const response = await this.post<IdentifyResponseBody>(
      "/api/sdk/transactions/identify",
      body,
    );
    return { zvnTransactionId: response.zvn_transaction_id };
  }

  async submitFraudDetectionSession(
    fields: Record<string, FieldData>,
  ): Promise<void> {
    await this.post<unknown>("/api/sdk/fraud-detection/sessions", {
      transaction_id: this.transactionId,
      fields,
    });
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Publishable-Key": this.publishableKey,
      },
      body: JSON.stringify(body),
    });

    return this.handleResponse<T>(res);
  }

  private async handleResponse<T>(res: Response): Promise<T> {
    let parsedBody: unknown = null;
    try {
      parsedBody = await res.json();
    } catch {
      parsedBody = null;
    }

    if (!res.ok) {
      const errorBody = parsedBody as ApiErrorBody | null;
      throw new ZovenApiError(
        res.status,
        errorBody?.error?.code,
        errorBody?.error?.description,
      );
    }

    return parsedBody as T;
  }
}
