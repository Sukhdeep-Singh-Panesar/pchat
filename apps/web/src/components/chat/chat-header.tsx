import Link from "next/link";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import type { ConversationParticipant } from "@/lib/api/contracts";
import { encodeResourceId } from "@/lib/api/transport";
import { InitialsAvatar } from "./initials-avatar";
import { WorkspacePopover } from "./workspace-popover";
import styles from "./message-workspace.module.css";

export function ChatHeader({ participant }: { participant: ConversationParticipant }) {
  return (
    <header className={styles.header}>
      <Button asChild variant="ghost" className="size-11 shrink-0 rounded-md lg:hidden">
        <Link href="/chat" prefetch={false} aria-label="Back to Messages">
          <ThemedArtwork path="/chat/back" size={20} />
        </Link>
      </Button>
      <InitialsAvatar name={participant.name} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-sm leading-5 font-medium md:text-base md:leading-6">{participant.name}</h2>
        <p className="truncate text-xs leading-[18px] text-muted-foreground md:text-[13px] md:leading-5">@{participant.username}</p>
      </div>
      <WorkspacePopover label="Conversation options" trigger={<ThemedArtwork path="/chat/more" size={20} />}>
        <p className="break-words font-medium">{participant.name}</p>
        <Button asChild variant="ghost" className="h-11 w-full">
          <Link href={`/chat/discover/${encodeResourceId(participant.id)}`} prefetch={false}>View public profile</Link>
        </Button>
      </WorkspacePopover>
    </header>
  );
}
