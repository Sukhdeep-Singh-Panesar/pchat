import Link from "next/link";

import { cn } from "@/lib/utils";

import type { DirectConversation } from "@/lib/api/contracts";
import { encodeResourceId } from "@/lib/api/transport";
import { InitialsAvatar } from "./initials-avatar";

const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function ConversationItem({ conversation, selected }: { conversation: DirectConversation; selected: boolean }) {
  const { participant, updatedAt } = conversation;

  return (
    <li>
      <Link
        href={`/chat/${encodeResourceId(conversation.id)}`}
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
          <span className="truncate text-[13px] text-muted-foreground lg:max-w-[139px]">@{participant.username}</span>
        </span>
        <time dateTime={updatedAt} title="Conversation updated (UTC)" className="shrink-0 text-xs leading-[18px] text-muted-foreground">
          {dateFormat.format(new Date(updatedAt))}
        </time>
      </Link>
    </li>
  );
}
