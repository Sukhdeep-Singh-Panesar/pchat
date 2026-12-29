export interface PublicUserProfile {
  id: string;
  name: string;
  username: string;
  image: string | null;
}

export type CurrentUserProfile = PublicUserProfile;
export type ConversationParticipant = PublicUserProfile;

export interface DirectConversation {
  id: string;
  createdAt: string;
  updatedAt: string;
  participant: ConversationParticipant;
}

export interface UpdateProfileRequest {
  name: string;
}

export interface CreateDirectConversationRequest {
  /** The other participant. The API derives the caller from the session. */
  userId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isPublicUserProfile(value: unknown): value is PublicUserProfile {
  return isRecord(value) && Object.keys(value).length === 4 &&
    typeof value.id === "string" && typeof value.name === "string" &&
    typeof value.username === "string" && (value.image === null || typeof value.image === "string");
}

function isSerializedDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

export function isDirectConversation(value: unknown): value is DirectConversation {
  return isRecord(value) && Object.keys(value).length === 4 &&
    typeof value.id === "string" && isSerializedDate(value.createdAt) &&
    isSerializedDate(value.updatedAt) && isPublicUserProfile(value.participant);
}

export function isPublicUserProfileList(value: unknown): value is PublicUserProfile[] {
  return Array.isArray(value) && value.every(isPublicUserProfile);
}

export function isDirectConversationList(value: unknown): value is DirectConversation[] {
  return Array.isArray(value) && value.every(isDirectConversation);
}
