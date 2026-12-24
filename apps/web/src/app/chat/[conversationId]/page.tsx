import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { demoConversations } from "@/components/chat/demo-conversations";
import { InitialsAvatar } from "@/components/chat/initials-avatar";
import styles from "@/components/chat/workspace.module.css";
import { SessionUnavailable } from "@/components/session-unavailable";
import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import { checkChatSession } from "../session";

export default async function ConversationPage({ params }: PageProps<"/chat/[conversationId]">) {
  const session = await checkChatSession();
  if (session.status === "unavailable") {
    return <main data-chat-detail className="grid min-w-0 flex-1 place-items-center p-6"><SessionUnavailable /></main>;
  }

  const { conversationId } = await params;
  const conversation = demoConversations.find(({ id }) => id === conversationId);
  if (!conversation) notFound();

  const { participant } = conversation;
  return (
    <main data-chat-detail className={`${styles.main} min-w-0 flex-1 flex-col`}>
      <header className="flex min-h-20 shrink-0 items-center gap-3 border-b px-4 pt-[env(safe-area-inset-top)] md:px-5 lg:px-8">
        <Button asChild variant="ghost" className="size-11 rounded-md md:hidden">
          <Link href="/chat" prefetch={false} aria-label="Back to Messages"><ArrowLeft className="size-5" /></Link>
        </Button>
        <InitialsAvatar name={participant.name} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base leading-6 font-medium">{participant.name}</h2>
          <p className="truncate text-[13px] leading-5 text-muted-foreground">@{participant.username}</p>
        </div>
        <Button
          type="button" variant="ghost" aria-disabled="true" aria-label="Conversation options (unavailable in demo)"
          title="Conversation options are unavailable in demo" className="size-11 cursor-not-allowed rounded-md"
        >
          <ThemedArtwork path="/chat/more" size={20} />
        </Button>
      </header>
      <div className="grid flex-1 place-items-center p-6 text-center">
        <p className="text-sm text-muted-foreground">Demo conversation with {participant.name}. Messages aren’t available yet.</p>
      </div>
    </main>
  );
}
