import { browserRequest } from "./browser";
import { isPublicUserProfile, isPublicUserProfileList, type CurrentUserProfile, type PublicUserProfile, type UpdateProfileRequest } from "./contracts";
import { ApiError } from "./errors";
import { encodeResourceId, type ApiRead } from "./transport";

export function getCurrentUser(read: ApiRead, signal?: AbortSignal): Promise<CurrentUserProfile> {
  return read("/users/me", isPublicUserProfile, { signal });
}

export async function getPublicUser(read: ApiRead, id: string, signal?: AbortSignal): Promise<PublicUserProfile> {
  // These segments resolve to the controller’s static endpoints.
  if (/^(me|search)$/i.test(id)) throw new ApiError("validation");
  return read(`/users/${encodeResourceId(id)}`, isPublicUserProfile, { signal });
}

export function searchUsers(read: ApiRead, q: string, signal?: AbortSignal) {
  return read("/users/search", isPublicUserProfileList, { query: new URLSearchParams({ q }), signal });
}

export function updateCurrentUser({ name }: UpdateProfileRequest, signal?: AbortSignal): Promise<CurrentUserProfile> {
  return browserRequest("/users/me", isPublicUserProfile, { method: "PATCH", json: { name }, signal });
}
