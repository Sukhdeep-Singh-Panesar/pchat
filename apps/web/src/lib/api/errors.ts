const httpErrors = {
  400: "validation",
  401: "unauthenticated",
  403: "forbidden",
  404: "not-found",
  409: "conflict",
  415: "unsupported-media-type",
  429: "rate-limited",
} as const;

const messages = {
  validation: "Check the information you entered.",
  unauthenticated: "Sign in to continue.",
  forbidden: "You do not have access to this action.",
  "not-found": "The requested resource was not found.",
  conflict: "The request conflicts with the current state.",
  "unsupported-media-type": "The request format is unsupported.",
  "rate-limited": "Too many requests. Try again later.",
  backend: "PChat is temporarily unavailable.",
  http: "PChat could not complete the request.",
  network: "PChat could not reach the API.",
  cancelled: "The request was cancelled.",
  timeout: "The request timed out.",
  "invalid-response": "PChat received an unexpected API response.",
  configuration: "The PChat API is not configured correctly.",
} as const;

export type ApiErrorKind = keyof typeof messages;

export class ApiError extends Error {
  constructor(readonly kind: ApiErrorKind, readonly status?: number) {
    super(messages[kind]);
    this.name = "ApiError";
  }
}

export function classifyHttpError(status: number): ApiError {
  const kind = httpErrors[status as keyof typeof httpErrors] ?? (status >= 500 ? "backend" : "http");
  return new ApiError(kind, status);
}
