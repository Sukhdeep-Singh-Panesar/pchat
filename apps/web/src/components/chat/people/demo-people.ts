import { demoConversations, type ConversationParticipant } from "../demo-conversations";

export interface DemoPerson extends ConversationParticipant {
  conversationId: string;
}

export const demoPeople: readonly DemoPerson[] = demoConversations.map(({ id, participant }) => ({
  ...participant,
  conversationId: id,
}));
