import "server-only";

import { ApiError } from "./errors";
import { incomingSessionCookie, serverApiOrigin } from "./server-context";
import { requestJson, type ApiRead } from "./transport";

export const serverRequest: ApiRead = async (path, validate, options = {}) => {
  const cookie = await incomingSessionCookie();
  if (!cookie) throw new ApiError("unauthenticated");
  // Project onto the read options at runtime as well as in TypeScript.
  const { query, signal } = options;
  return requestJson(serverApiOrigin(), path, validate, { query, signal }, { headers: { cookie } });
};
