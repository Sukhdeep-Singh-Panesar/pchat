import styles from "./message-workspace.module.css";

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

export function MessageDateSeparator({ day, today }: { day: string; today: string }) {
  return (
    <div className={styles.dateSeparator}>
      <time dateTime={day}>{day === today && "Today, "}{dateFormat.format(new Date(day))}</time>
    </div>
  );
}
