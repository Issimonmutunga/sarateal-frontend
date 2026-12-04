import { API_BASE_URL } from "./config";

export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached at all. */
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface RequestOptions {
  /** Give up after this long. The API host can take a while to wake up. */
  timeoutMs?: number;
  /**
   * For optional background signals: skip the call entirely while the server
   * was recently unreachable, instead of queueing up slow failures.
   */
  failFast?: boolean;
}

/** Long enough for a sleeping host to start, short enough to never hang a screen. */
export const DEFAULT_TIMEOUT_MS = 20_000;
/** Things a person is waiting on (sign-in, receipts) get the full wake-up time. */
export const PATIENT_TIMEOUT_MS = 70_000;
const UNREACHABLE_COOLDOWN_MS = 30_000;

let unreachableUntil = 0;

export function isApiUnreachable(now: number = Date.now()): boolean {
  return now < unreachableUntil;
}

function unreachable(message: string): ApiError {
  return new ApiError(0, message);
}

async function request(path: string, init: RequestInit, options: RequestOptions): Promise<Response> {
  if (options.failFast && isApiUnreachable()) {
    throw unreachable("The Sarateal server is not reachable right now.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, { ...init, signal: controller.signal });

    unreachableUntil = 0;

    return response;
  } catch {
    unreachableUntil = Date.now() + UNREACHABLE_COOLDOWN_MS;

    throw unreachable(
      controller.signal.aborted
        ? "The Sarateal server took too long to answer. Please try again in a minute."
        : "Could not reach the Sarateal server. Check your connection and try again.",
    );
  } finally {
    clearTimeout(timer);
  }
}

async function readError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as { error?: { message?: string } };

    if (body.error?.message) {
      return new ApiError(response.status, body.error.message);
    }
  } catch {
    // Fall through to the generic message.
  }

  return new ApiError(response.status, `API request failed: ${response.status} ${response.statusText}`);
}

export async function fetchFromApi<T>(path: string, token?: string, options: RequestOptions = {}): Promise<T> {
  const response = await request(
    path,
    { headers: token ? { Authorization: `Bearer ${token}` } : undefined },
    options,
  );

  if (!response.ok) {
    throw await readError(response);
  }

  return response.json() as Promise<T>;
}

export async function postToApi<T>(
  path: string,
  body: unknown,
  token?: string,
  options: RequestOptions = {},
): Promise<T> {
  const response = await request(
    path,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    },
    { timeoutMs: PATIENT_TIMEOUT_MS, ...options },
  );

  if (!response.ok) {
    throw await readError(response);
  }

  return response.json() as Promise<T>;
}

export function liveSocketUrl(): string {
  const url = new URL("/live", API_BASE_URL);

  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

  return url.toString();
}
