import { requestJson, type ApiRequest } from "./transport";

export const browserRequest: ApiRequest = (path, validate, options = {}) =>
  requestJson(process.env.NEXT_PUBLIC_API_URL, path, validate, options, { credentials: "include" });
