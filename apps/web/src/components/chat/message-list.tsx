import type { ConversationParticipant } from "@/lib/api/contracts";
import { MessageBubble } from "./message-bubble";
import { MessageDateSeparator } from "./message-date-separator";
import type { MessagePresentation } from "./message-presentation";
import styles from "./message-workspace.module.css";

export function MessageList({ messages, participant, viewerId, today = new Date().toISOString().slice(0, 10) }: {
  messages: readonly MessagePresentation[];
  participant: ConversationParticipant;
  viewerId: string;
  today?: string;
}) {
  const days = new Map<string, MessagePresentation[]>();
  for (const message of messages) {
    const day = message.createdAt.slice(0, 10);
    const entries = days.get(day) ?? [];
    entries.push(message);
    days.set(day, entries);
  }

  return (
    <section aria-label="Message history" tabIndex={0} className={styles.history}>
      {days.size === 0 && <p className="text-center text-sm text-muted-foreground">No messages yet.</p>}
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
