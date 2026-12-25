export interface ConversationParticipant {
  id: string;
  name: string;
  username: string;
  image: string | null;
}

export interface Conversation {
  id: string;
  createdAt: string;
  updatedAt: string;
  participant: ConversationParticipant;
}

export interface DemoConversation extends Conversation {
  presentation: { preview: string; timestamp: string };
}

const sampleUsernames: Readonly<Record<string, string>> = {
  "sofia-laurent": "sofial",
  "lena-brooks": "lenab",
};

const samples = [
  ["maya-chen", "Maya Chen", "Perfect. See you at 10 tomorrow!", "12:42", "2026-12-02T12:42:00Z"],
  ["alex-rivera", "Alex Rivera", "I found that book I mentioned.", "11:18", "2026-12-02T11:18:00Z"],
  ["sofia-laurent", "Sofia Laurent", "You have to try their matcha.", "10:56", "2026-12-02T10:56:00Z"],
  ["james-park", "James Park", "Thanks for the recommendation!", "09:34", "2026-12-02T09:34:00Z"],
  ["lena-brooks", "Lena Brooks", "Let’s catch up this weekend.", "Yesterday", "2026-12-01T13:00:00Z"],
  ["noah-williams", "Noah Williams", "Sent you the address above.", "Yesterday", "2026-12-01T11:00:00Z"],
  ["isabel-costa", "Isabel Costa", "That made my day. Thank you.", "Mon", "2026-11-30T14:00:00Z"],
  ["oliver-scott", "Oliver Scott", "Sounds good, talk soon.", "Mon", "2026-11-30T11:00:00Z"],
] as const;

export const demoConversations: readonly DemoConversation[] = samples.map(
  ([slug, name, preview, timestamp, updatedAt]) => ({
    id: `demo-${slug}`,
    createdAt: "2026-11-23T12:00:00Z",
    updatedAt,
    participant: { id: `demo-user-${slug}`, name, username: sampleUsernames[slug] ?? slug.replaceAll("-", ""), image: null },
    presentation: { preview, timestamp },
  }),
);
