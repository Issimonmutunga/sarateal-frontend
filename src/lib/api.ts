import { API_BASE_URL } from "./config";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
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

export async function fetchFromApi<T>(path: string, token?: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  if (!response.ok) {
    throw await readError(response);
  }

  return response.json() as Promise<T>;
}

export async function postToApi<T>(path: string, body: unknown, token?: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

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
