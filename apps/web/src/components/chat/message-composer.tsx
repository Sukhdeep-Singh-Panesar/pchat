"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";
import { sendConversationMessage } from "@/lib/api/messages";

import { cacheSentMessage } from "./message-cache";
import styles from "./message-workspace.module.css";

interface SendAttempt {
  content: string;
  draftValue: string;
  clientMessageId: string;
}

function sendError(error: unknown) {
  if (!(error instanceof ApiError)) return "PChat couldn’t confirm this message. Your draft is still here; retrying is safe.";
  if (["network", "timeout", "invalid-response"].includes(error.kind)) {
    return "PChat couldn’t confirm whether this message was sent. Your draft is still here; retry to safely check again.";
  }
  return error.message;
}

function validateContent(value: string) {
  const content = value.trim();
  if (!content) return "Write a message before sending.";
  if (content.includes("\0")) return "Messages cannot contain null characters.";
  if ([...content].length > 2_000) return "Messages can contain up to 2,000 characters.";
  return null;
}

export function MessageComposer({ conversationId }: { conversationId: string }) {
  const [draft, setDraft] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const hintId = useId();
  const draftRef = useRef("");
  const attemptRef = useRef<SendAttempt | null>(null);
  const sendingRef = useRef(false);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (attempt: SendAttempt) =>
      sendConversationMessage(conversationId, attempt.content, attempt.clientMessageId),
    retry: false,
    networkMode: "always",
    onSuccess: (message, attempt) => {
      cacheSentMessage(queryClient, conversationId, message);
      if (attemptRef.current?.clientMessageId === attempt.clientMessageId) attemptRef.current = null;
      if (draftRef.current === attempt.draftValue) {
        draftRef.current = "";
        setDraft("");
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.kind === "unauthenticated") {
        queryClient.clear();
        window.location.replace("/login");
      }
    },
    onSettled: () => { sendingRef.current = false; },
  });

  function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (sendingRef.current || mutation.isPending) return;
    const content = draft.trim();
    const error = validateContent(draft);
    setValidationError(error);
    if (error) return;

    const previousAttempt = attemptRef.current;
    const attempt: SendAttempt = previousAttempt?.content === content
      ? { ...previousAttempt, draftValue: draft }
      : { content, draftValue: draft, clientMessageId: crypto.randomUUID() };
    attemptRef.current = attempt;
    sendingRef.current = true;
    mutation.mutate(attempt);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  }

  return (
    <form className={styles.dock} onSubmit={submit}>
      <div className={styles.composer}>
        <textarea
          aria-label="Message"
          aria-describedby={hintId}
          aria-invalid={Boolean(validationError)}
          className={styles.draft}
          placeholder="Write a message…"
          rows={1}
          value={draft}
          onChange={(event) => {
            draftRef.current = event.target.value;
            setDraft(event.target.value);
            if (validationError) setValidationError(null);
          }}
          onKeyDown={handleKeyDown}
        />
        <Button
          type="submit"
          disabled={mutation.isPending || draft.trim().length === 0}
          aria-label={mutation.isPending ? "Sending message" : "Send message"}
          aria-busy={mutation.isPending}
          className="size-11 shrink-0 rounded-md disabled:opacity-60"
        >
          <ThemedArtwork path="/chat/send" size={24} />
        </Button>
      </div>
      <p id={hintId} className="mt-2 text-xs leading-[18px] text-muted-foreground">
        Press Enter to send. Use Shift+Enter for a new line.
      </p>
      {validationError && <p role="alert" className="mt-1 text-xs text-destructive">{validationError}</p>}
      {mutation.isError && <p role="alert" className="mt-1 text-xs text-destructive">{sendError(mutation.error)}</p>}
    </form>
  );
}
