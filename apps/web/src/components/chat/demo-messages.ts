export interface DemoMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  createdAt: string;
}

// The Figma transcript is between Maya and Jamie, independent of the signed-in account.
export const demoViewerId = "demo-user-jamie-davis";
export const demoToday = "2026-12-02";

const mayaId = "demo-user-maya-chen";
const transcript = [
  ["12:31", mayaId, "Hey Jamie! Did you get a chance to check out the little bookshop on Mercer Street?"],
  ["12:33", demoViewerId, "I did! I went in for one book and somehow left with three. You know me too well."],
  ["12:35", mayaId, "That’s exactly how it gets you. Did you find the essay collection we talked about?"],
  ["12:37", demoViewerId, "Last copy on the shelf. Already halfway through the first chapter."],
  ["12:40", mayaId, "We should compare notes over coffee. Same place tomorrow morning?"],
  ["12:41", demoViewerId, "Absolutely. 10 works for me ☕"],
  ["12:42", mayaId, "Perfect. See you at 10 tomorrow!"],
] as const;

export const demoMessages: readonly DemoMessage[] = transcript.map(([time, senderId, content]) => ({
  id: `maya-${time}`,
  conversationId: "demo-maya-chen",
  senderId,
  content,
  createdAt: `${demoToday}T${time}:00Z`,
}));
