"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { conversationListKey, createDirectConversation } from "@/lib/api/conversations";
import { ApiError } from "@/lib/api/errors";
import { encodeResourceId } from "@/lib/api/transport";
import { cn } from "@/lib/utils";

function startError(error: unknown) {
  if (!(error instanceof ApiError)) return "Couldn’t open the conversation.";
  if (["timeout", "network", "invalid-response"].includes(error.kind)) {
    return "Couldn’t confirm the conversation. Try again to open or create it.";
  }
  return error.message;
}

export function StartConversationButton({ userId, label, children, className, outline = false, replace = false }: {
  userId: string;
  label: string;
  children?: ReactNode;
  className?: string;
  outline?: boolean;
  replace?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const submitting = useRef(false);
  const mutation = useMutation({
    mutationFn: () => createDirectConversation({ userId }),
    networkMode: "always",
    retry: false,
    onSuccess: () => {
      const list = { queryKey: conversationListKey, exact: true };
      // A list request begun before the write may still carry an older snapshot.
      void queryClient.cancelQueries(list).then(() => queryClient.invalidateQueries(list));
    },
    onSettled: () => { submitting.current = false; },
  });

  function start() {
    if (submitting.current) return;
    submitting.current = true;
    mutation.mutate(undefined, {
      onSuccess: (conversation) => {
        const path = `/chat/${encodeResourceId(conversation.id)}`;
        if (replace) router.replace(path);
        else router.push(path);
      },
      onError: (error) => {
        if (error instanceof ApiError && error.kind === "unauthenticated") {
          queryClient.clear();
          window.location.replace("/login");
        }
      },
    });
  }

  return (
    <div className={cn("grid justify-items-center gap-2", outline && "justify-items-end")}>
      <Button type="button" variant={outline ? "outline" : "default"} className={className}
        aria-label={mutation.isPending ? "Opening conversation…" : label}
        aria-busy={mutation.isPending} disabled={mutation.isPending} onClick={start}>
        {mutation.isPending ? (outline ? "…" : "Opening…") : (children ?? label)}
      </Button>
      {mutation.isError && (
        <p role="alert" className="max-w-44 text-xs text-destructive">{startError(mutation.error)}</p>
      )}
    </div>
  );
}
