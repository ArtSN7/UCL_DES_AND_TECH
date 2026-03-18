import { supabase } from "@/lib/supabaseClient";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export class ApiClientError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(message: string, status: number, code: string, details: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function parseResponseBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return response.json();
  }
  return response.text();
}

async function request<T>(
  method: string,
  path: string,
  options?: { body?: unknown; expectText?: boolean }
): Promise<T> {
  const token = await getAccessToken();

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let body: BodyInit | undefined;
  if (options?.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body,
    });
  } catch (error) {
    throw new ApiClientError(
      `Cannot reach backend at ${API_BASE_URL}. Make sure backend is running and CORS/env are configured.`,
      0,
      "NETWORK_ERROR",
      error,
    );
  }

  if (!response.ok) {
    const parsed = await parseResponseBody(response).catch(() => null);

    if (parsed && typeof parsed === "object" && "message" in parsed && "code" in parsed) {
      const message = String((parsed as Record<string, unknown>).message ?? "Request failed");
      const code = String((parsed as Record<string, unknown>).code ?? "API_ERROR");
      const details = (parsed as Record<string, unknown>).details ?? null;
      throw new ApiClientError(message, response.status, code, details);
    }

    throw new ApiClientError(`Request failed with status ${response.status}`, response.status, "API_ERROR", parsed);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (options?.expectText) {
    return (await response.text()) as T;
  }

  return (await response.json()) as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>("GET", path);
}

export function apiPost<T>(path: string, body?: unknown, opts?: { expectText?: boolean }): Promise<T> {
  return request<T>("POST", path, { body, expectText: opts?.expectText });
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return request<T>("PUT", path, { body });
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return request<T>("PATCH", path, { body });
}

export function apiDelete<T = void>(path: string): Promise<T> {
  return request<T>("DELETE", path);
}

export function isApiClientError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError;
}
