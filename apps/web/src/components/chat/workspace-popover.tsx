"use client";

import { Popover } from "radix-ui";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

export function WorkspacePopover({ label, trigger, side = "bottom", align = "end", compact = false, children }: {
  label: string;
  trigger: ReactNode;
  side?: "top" | "right" | "bottom";
  align?: "start" | "end";
  compact?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();

  return (
    <Popover.Root key={pathname}>
      <Popover.Trigger asChild>
        <Button type="button" variant="ghost" className={`${compact ? "size-8" : "size-11"} shrink-0 rounded-md`} aria-label={label}>
          {trigger}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label={label}
          onOpenAutoFocus={(event) => {
            const firstAction = (event.target as HTMLElement).querySelector<HTMLElement>("a[href], button:not(:disabled)");
            if (firstAction) {
              event.preventDefault();
              firstAction.focus();
            }
          }}
          side={side}
          align={align}
          sideOffset={6}
          collisionPadding={16}
          className="z-20 grid w-60 max-w-[calc(100vw-32px)] gap-2 rounded-xl border bg-popover p-4 text-sm shadow-sm"
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
