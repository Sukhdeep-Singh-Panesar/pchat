import type { ConversationParticipant } from "@/lib/api/contracts";
import type { RefObject } from "react";
import { MessageBubble } from "./message-bubble";
import { MessageDateSeparator } from "./message-date-separator";
import type { MessagePresentation } from "./message-presentation";
import styles from "./message-workspace.module.css";

export function MessageList({
  messages,
  participant,
  viewerId,
  today = new Date().toISOString().slice(0, 10),
  historyRef,
  isLoading = false,
  error,
  onRetry,
  hasOlderMessages = false,
  isLoadingOlder = false,
  onLoadOlder,
}: {
  messages: readonly MessagePresentation[];
  participant: ConversationParticipant;
  viewerId: string;
  today?: string;
  historyRef?: RefObject<HTMLElement | null>;
  isLoading?: boolean;
  error?: string;
  onRetry?: () => void;
  hasOlderMessages?: boolean;
  isLoadingOlder?: boolean;
  onLoadOlder?: () => void;
}) {
  const days = new Map<string, MessagePresentation[]>();
  for (const message of messages) {
    const day = message.createdAt.slice(0, 10);
    const entries = days.get(day) ?? [];
    entries.push(message);
    days.set(day, entries);
  }

  return (
    <section ref={historyRef} aria-label="Message history" tabIndex={0} className={styles.history}>
      {isLoading && <p role="status" className="text-center text-sm text-muted-foreground">Loading messages…</p>}
      {!isLoading && error && (
        <div className="mb-4 grid justify-items-center gap-3" role="alert">
          <p className="text-center text-sm text-destructive">{error}</p>
          {onRetry && <button type="button" onClick={onRetry} className="text-sm font-medium text-primary underline-offset-4 hover:underline">Retry messages</button>}
        </div>
      )}
      {hasOlderMessages && (
        <div className="mb-4 flex justify-center">
          <button type="button" disabled={isLoadingOlder} onClick={onLoadOlder}
            className="rounded-md px-3 py-2 text-sm font-medium text-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60">
            {isLoadingOlder ? "Loading older messages…" : "Load older messages"}
          </button>
        </div>
      )}
      {!isLoading && !error && days.size === 0 && <p className="text-center text-sm text-muted-foreground">No messages yet.</p>}
      {Array.from(days, ([day, entries]) => (
        <div key={day} className={styles.day}>
          <MessageDateSeparator day={day} today={today} />
          <ol className={styles.messages}>
            {entries.map((message, index) => {
              const outgoing = message.senderId === viewerId;
              return (
                <MessageBubble
                  key={message.id}
                  message={message}
                  senderName={outgoing ? "You" : participant.name}
                  outgoing={outgoing}
                  groupEnd={message.senderId !== entries[index + 1]?.senderId}
                />
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}
