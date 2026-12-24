import styles from "@/components/chat/workspace.module.css";
import { SessionUnavailable } from "@/components/session-unavailable";
import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import { checkChatSession } from "./session";

export default async function ChatPage() {
  const session = await checkChatSession();

  if (session.status === "unavailable") {
    return <main data-chat-detail className="mx-auto grid w-full max-w-lg place-items-center p-6"><SessionUnavailable /></main>;
  }

  return (
    <main className={`${styles.main} min-w-0 flex-1 items-center justify-center p-6 text-center`}>
      <div className="flex flex-col items-center gap-4">
        <div className="grid size-16 place-items-center rounded-[16px] bg-selected">
          <ThemedArtwork path="/chat/empty" size={28} />
        </div>
        <h2 className="text-xl leading-7 font-semibold">A little hello goes a long way.</h2>
        <p className="text-sm leading-[22px] text-muted-foreground">Choose a conversation, or start a new one.</p>
        <Button
          type="button" aria-disabled="true" aria-label="New conversation (unavailable in demo)"
          title="New conversation is unavailable in demo"
          className="h-11 w-[184px] cursor-not-allowed rounded-md border-0 hover:bg-primary"
        >
          New conversation
        </Button>
      </div>
    </main>
  );
}
