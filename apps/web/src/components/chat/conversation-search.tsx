import { ThemedArtwork } from "@/components/themed-artwork";
import { Input } from "@/components/ui/input";

import styles from "./workspace.module.css";

export function ConversationSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center">
        <span className={styles.paneSearchIcon}><ThemedArtwork path="/chat/search" size={18} /></span>
        <span className={styles.listSearchIcon}><ThemedArtwork path="/chat/search-wide" size={24} /></span>
      </span>
      <Input
        type="search"
        aria-label="Search conversations"
        placeholder="Search conversations"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 rounded-md pl-[var(--chat-search-padding)] text-sm md:text-[13px]"
      />
    </div>
  );
}
