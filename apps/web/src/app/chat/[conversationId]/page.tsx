import { notFound } from "next/navigation";

import { ChatHeader } from "@/components/chat/chat-header";
import { demoConversations } from "@/components/chat/demo-conversations";
import { demoMessages, demoToday, demoViewerId } from "@/components/chat/demo-messages";
import { MessageComposer } from "@/components/chat/message-composer";
import { MessageList } from "@/components/chat/message-list";
import messageStyles from "@/components/chat/message-workspace.module.css";
import styles from "@/components/chat/workspace.module.css";
import { SessionUnavailable } from "@/components/session-unavailable";

import { checkChatSession } from "../session";

export default async function ConversationPage({ params }: PageProps<"/chat/[conversationId]">) {
  const session = await checkChatSession();
  if (session.status === "unavailable") {
    return <main data-chat-detail className="grid min-w-0 flex-1 place-items-center p-6"><SessionUnavailable /></main>;
  }

  const { conversationId } = await params;
  const conversation = demoConversations.find(({ id }) => id === conversationId);
  if (!conversation) notFound();

  const messages = demoMessages.filter((message) => message.conversationId === conversation.id);
  return (
    <main data-chat-detail className={`${styles.main} ${messageStyles.detail} min-w-0 flex-1 flex-col`}>
      <ChatHeader participant={conversation.participant} />
      <MessageList
        messages={messages}
        participant={conversation.participant}
        viewerId={demoViewerId}
        today={demoToday}
      />
      <MessageComposer key={conversation.id} />
    </main>
  );
}
