import Link from "next/link";

import { cn } from "@/lib/utils";

import type { DemoConversation } from "./demo-conversations";
import { InitialsAvatar } from "./initials-avatar";

export function ConversationItem({ conversation, selected }: { conversation: DemoConversation; selected: boolean }) {
  const { participant, presentation } = conversation;

  return (
    <li>
      <Link
        href={`/chat/${conversation.id}`}
        prefetch={false}
        aria-current={selected ? "page" : undefined}
        aria-label={participant.name}
        className={cn(
          "flex h-[var(--chat-row-height)] min-w-0 items-center gap-[var(--chat-row-gap)] rounded-md px-[var(--chat-row-padding)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none",
          selected ? "bg-selected" : "hover:bg-accent",
        )}
      >
        <InitialsAvatar name={participant.name} className="size-[var(--chat-avatar-size)]" />
        <span className="grid min-w-0 flex-1 gap-1 leading-5">
          <span className="truncate text-sm font-medium">{participant.name}</span>
          <span className="truncate text-[13px] text-muted-foreground lg:max-w-[139px]">{presentation.preview}</span>
        </span>
        <time dateTime={conversation.updatedAt} className="shrink-0 text-xs leading-[18px] text-muted-foreground">
          {presentation.timestamp}
        </time>
      </Link>
    </li>
  );
}
