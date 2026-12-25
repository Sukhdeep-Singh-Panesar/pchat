import { browserRequest } from "./browser";
import { isDirectConversation, isDirectConversationList, type CreateDirectConversationRequest } from "./contracts";
import { ApiError } from "./errors";
import type { ApiRead } from "./transport";

export function listConversations(read: ApiRead, signal?: AbortSignal) {
  return read("/conversations", isDirectConversationList, { signal });
}

export async function getConversation(read: ApiRead, id: string, signal?: AbortSignal) {
  // The URL parser treats dot-only path segments as navigation, even when encoded.
  if (!id || id === "." || id === "..") throw new ApiError("validation");
  let segment: string;
  try {
    segment = encodeURIComponent(id);
  } catch {
    throw new ApiError("validation");
  }
  return read(`/conversations/${segment}`, isDirectConversation, { signal });
}

export function createDirectConversation({ userId }: CreateDirectConversationRequest, signal?: AbortSignal) {
  return browserRequest("/conversations/direct", isDirectConversation, { method: "POST", json: { userId }, signal });
}
