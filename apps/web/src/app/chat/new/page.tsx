import { ConversationPicker } from "@/components/chat/people/conversation-picker";
import { demoPeople } from "@/components/chat/people/demo-people";
import { SessionUnavailable } from "@/components/session-unavailable";

import ChatPage from "../page";
import { checkChatSession } from "../session";

export default async function NewConversationPage() {
  const session = await checkChatSession();
  if (session.status === "unavailable") return <SessionUnavailable />;

  return (
    <>
      <ChatPage />
      <ConversationPicker people={demoPeople} />
    </>
  );
}
