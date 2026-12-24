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
