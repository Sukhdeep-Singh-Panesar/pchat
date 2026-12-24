import Link from "next/link";

import styles from "@/components/chat/workspace.module.css";
import { Button } from "@/components/ui/button";

export default function ConversationNotFound() {
  return (
    <main data-chat-detail className={`${styles.main} min-w-0 flex-1 items-center justify-center p-6 text-center`}>
      <div className="grid justify-items-center gap-4">
        <h2 className="text-xl font-semibold">Conversation not found</h2>
        <Button asChild variant="outline"><Link href="/chat" prefetch={false}>Back to Messages</Link></Button>
      </div>
    </main>
  );
}
