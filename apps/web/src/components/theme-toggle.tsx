"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { type ReactNode, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";

const options = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

// Only the browser can read the stored theme preference.
const subscribe = () => () => {};

export function ThemeToggle({ compact = false, className, icon }: {
  compact?: boolean;
  className?: string;
  icon?: ReactNode;
}) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const current = mounted ? options.find((option) => option.value === theme) : undefined;
  const next = options[(current ? options.indexOf(current) + 1 : 0) % options.length];
  const Icon = current?.Icon ?? Monitor;

  return (
    <Button
      type="button"
      variant={compact ? "ghost" : "outline"}
      size={compact ? "icon-lg" : "lg"}
      className={className}
      disabled={!mounted}
      aria-label={current ? `Theme: ${current.label}. Switch to ${next.label}` : "Theme"}
      onClick={() => setTheme(next.value)}
    >
      {icon ?? <Icon aria-hidden="true" />}
      {!compact && (current?.label ?? "Theme")}
    </Button>
  );
}

export function ThemePreferences() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <div className="grid grid-cols-3 gap-2 md:w-fit" role="group" aria-label="Theme preference">
      {options.map(({ value, label }) => (
        <Button key={value} type="button" variant="outline" className="h-11 min-w-0 aria-pressed:bg-muted md:w-[110px]"
          aria-pressed={mounted && theme === value} disabled={!mounted} onClick={() => setTheme(value)}>
          {label}
        </Button>
      ))}
    </div>
  );
}
