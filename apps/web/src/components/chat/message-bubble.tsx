import { InitialsAvatar } from "./initials-avatar";
import type { MessagePresentation } from "./message-presentation";
import styles from "./message-workspace.module.css";

const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function MessageBubble({ message, senderName, outgoing, groupEnd }: {
  message: MessagePresentation;
  senderName: string;
  outgoing: boolean;
  groupEnd: boolean;
}) {
  return (
    <li
      className={styles.messageRow}
      data-direction={outgoing ? "outgoing" : "incoming"}
      data-group-end={groupEnd}
    >
      {!outgoing && (
        <div className="hidden w-8 shrink-0 md:block">
          {groupEnd && <InitialsAvatar name={senderName} className="size-8 text-xs" />}
        </div>
      )}
      <div className={styles.bubble}>
        <span className="sr-only">{senderName}: </span>
        <p>{message.content}</p>
        <time dateTime={message.createdAt}>{timeFormat.format(new Date(message.createdAt))}</time>
      </div>
    </li>
  );
}
