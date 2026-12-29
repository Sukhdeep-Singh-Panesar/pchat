import { browserRequest } from "./browser";
import { isDirectConversation, isDirectConversationList, type CreateDirectConversationRequest } from "./contracts";
import { encodeResourceId, type ApiRead } from "./transport";

export const conversationListKey = ["conversations", "list"] as const;

export function listConversations(read: ApiRead, signal?: AbortSignal) {
  return read("/conversations", isDirectConversationList, { signal });
}

export async function getConversation(read: ApiRead, id: string, signal?: AbortSignal) {
  return read(`/conversations/${encodeResourceId(id)}`, isDirectConversation, { signal });
}

export function createDirectConversation({ userId }: CreateDirectConversationRequest, signal?: AbortSignal) {
  return browserRequest("/conversations/direct", isDirectConversation, { method: "POST", json: { userId }, signal });
}
