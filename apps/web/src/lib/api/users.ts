import { browserRequest } from "./browser";
import { isPublicUserProfile, isPublicUserProfileList, type CurrentUserProfile, type UpdateProfileRequest } from "./contracts";
import type { ApiRead } from "./transport";

export function getCurrentUser(read: ApiRead, signal?: AbortSignal): Promise<CurrentUserProfile> {
  return read("/users/me", isPublicUserProfile, { signal });
}

export function searchUsers(read: ApiRead, q: string, signal?: AbortSignal) {
  return read("/users/search", isPublicUserProfileList, { query: new URLSearchParams({ q }), signal });
}

export function updateCurrentUser({ name }: UpdateProfileRequest, signal?: AbortSignal): Promise<CurrentUserProfile> {
  return browserRequest("/users/me", isPublicUserProfile, { method: "PATCH", json: { name }, signal });
}
