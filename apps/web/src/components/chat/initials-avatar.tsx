import { cn } from "@/lib/utils";

export function InitialsAvatar({ name, className }: { name: string; className?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "").join("").toUpperCase();

  return (
    <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-selected text-sm font-medium", className)}>
      {initials || "?"}
    </span>
  );
}
