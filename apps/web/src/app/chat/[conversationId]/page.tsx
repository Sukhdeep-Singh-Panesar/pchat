import { notFound, redirect } from "next/navigation";

import { ChatHeader } from "@/components/chat/chat-header";
import { MessageComposer } from "@/components/chat/message-composer";
import { MessageList } from "@/components/chat/message-list";
import messageStyles from "@/components/chat/message-workspace.module.css";
import styles from "@/components/chat/workspace.module.css";
import { SessionUnavailable } from "@/components/session-unavailable";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { DirectConversation } from "@/lib/api/contracts";
import { getConversation } from "@/lib/api/conversations";
import { ApiError } from "@/lib/api/errors";
import { serverRequest } from "@/lib/api/server";

import { checkChatSession } from "../session";

export default async function ConversationPage({ params }: PageProps<"/chat/[conversationId]">) {
  const session = await checkChatSession();
  if (session.status === "unavailable") {
    return <main data-chat-detail className="grid min-w-0 flex-1 place-items-center p-6"><SessionUnavailable /></main>;
  }

  const { conversationId } = await params;
  let conversation: DirectConversation;
  try {
    conversation = await getConversation(serverRequest, conversationId);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.kind === "unauthenticated") redirect("/login");
    if (["validation", "forbidden", "not-found"].includes(error.kind)) notFound();

    return (
      <main data-chat-detail className={`${styles.main} min-w-0 flex-1 items-center justify-center p-6`}>
        <div className="grid w-full max-w-md gap-4">
          <Alert variant="destructive">
            <AlertTitle>Couldn’t open this conversation</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
          <form method="get"><Button type="submit" variant="outline">Try again</Button></form>
        </div>
      </main>
    );
  }

  return (
    <main data-chat-detail className={`${styles.main} ${messageStyles.detail} min-w-0 flex-1 flex-col`}>
      <ChatHeader participant={conversation.participant} />
      <MessageList messages={[]} participant={conversation.participant} viewerId={session.userId} />
      <MessageComposer key={conversation.id} />
    </main>
  );
}
