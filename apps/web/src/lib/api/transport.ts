import { ApiError, classifyHttpError } from "./errors";

type ApiPath = `/${string}`;
type Validator<T> = (value: unknown) => value is T;

export interface ApiReadOptions {
  query?: URLSearchParams;
  signal?: AbortSignal;
}

export type ApiOptions = ApiReadOptions & (
  | { method?: "GET" }
  | { method: "PATCH" | "POST"; json: object }
);

export type ApiRead = <T>(path: ApiPath, validate: Validator<T>, options?: ApiReadOptions) => Promise<T>;
export type ApiRequest = <T>(path: ApiPath, validate: Validator<T>, options?: ApiOptions) => Promise<T>;

export function encodeResourceId(id: string): string {
  // The URL parser treats dot-only path segments as navigation, even when encoded.
  if (!id || id === "." || id === "..") throw new ApiError("validation");
  try {
    return encodeURIComponent(id);
  } catch {
    throw new ApiError("validation");
  }
}

function buildUrl(origin: string | undefined, path: ApiPath, query?: URLSearchParams): URL {
  try {
    if (!origin) throw new ApiError("configuration");
    const base = new URL(origin);
    const url = new URL(path, base);
    if (url.origin !== base.origin || !["https:", "http:"].includes(url.protocol) ||
      base.username || base.password || url.username || url.password || url.hash || url.search) {
      throw new ApiError("configuration");
    }
    url.search = query?.toString() ?? "";
    return url;
  } catch {
    throw new ApiError("configuration");
  }
}

export async function requestJson<T>(
  origin: string | undefined,
  path: ApiPath,
  validate: Validator<T>,
  options: ApiOptions,
  connection: { headers?: HeadersInit; credentials?: RequestCredentials },
  timeoutMs = 5_000,
): Promise<T> {
  const url = buildUrl(origin, path, options.query);
  const headers = new Headers(connection.headers);
  headers.set("accept", "application/json");
  const body = "json" in options ? JSON.stringify(options.json) : undefined;
  if (body !== undefined) headers.set("content-type", "application/json");

  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;

  let response: Response | undefined;
  let readingBody = false;
  try {
    signal.throwIfAborted();
    response = await fetch(url, {
      method: options.method ?? "GET",
      body,
      headers,
      credentials: connection.credentials,
      cache: "no-store",
      redirect: "error",
      signal,
    });
    signal.throwIfAborted();
    if (!response.ok) throw classifyHttpError(response.status);

    const mediaType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (mediaType !== "application/json" && !mediaType?.endsWith("+json")) {
      throw new ApiError("invalid-response", response.status);
    }
    readingBody = true;
    const data: unknown = await response.json();
    signal.throwIfAborted();
    if (!validate(data)) throw new ApiError("invalid-response", response.status);
    return data;
  } catch (error) {
    if (signal.aborted) {
      const timedOut = timeout.aborted && signal.reason === timeout.reason;
      throw new ApiError(timedOut ? "timeout" : "cancelled", response?.status);
    }
    if (error instanceof ApiError) throw error;
    if (readingBody && error instanceof SyntaxError) {
      throw new ApiError("invalid-response", response?.status);
    }
    throw new ApiError("network", response?.status);
  }
}
