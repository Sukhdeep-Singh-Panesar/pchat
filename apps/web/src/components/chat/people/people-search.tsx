"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { StartConversationButton } from "../start-conversation-button";
import { InitialsAvatar } from "../initials-avatar";
import { browserRequest } from "@/lib/api/browser";
import type { PublicUserProfile } from "@/lib/api/contracts";
import { ApiError } from "@/lib/api/errors";
import { encodeResourceId } from "@/lib/api/transport";
import { searchUsers } from "@/lib/api/users";
import { normalizeSearch, searchError } from "./profile-validation";
import styles from "./people.module.css";

export function PeopleSearch({ picker = false }: { picker?: boolean }) {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const search = useQuery({
    queryKey: ["users", "search", query],
    queryFn: ({ signal }) => searchUsers(browserRequest, query, signal),
    enabled: !!query,
    retry: false,
    refetchOnWindowFocus: false,
    networkMode: "always",
  });

  const apiError = search.error instanceof ApiError ? search.error : null;
  useEffect(() => {
    if (apiError?.kind === "unauthenticated") {
      queryClient.clear();
      window.location.replace("/login");
    }
  }, [apiError, queryClient]);

  const results = query && search.isSuccess && !search.isFetching ? search.data : [];
  const selected = results.find(({ id }) => id === selectedId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeSearch(draft);
    const validation = searchError(normalized);
    setError(validation ?? "");
    setSelectedId(undefined);
    if (!validation && normalized === query) {
      void search.refetch();
    } else {
      setQuery(validation ? "" : normalized);
    }
  }

  function clear() {
    setDraft("");
    setQuery("");
    setError("");
    setSelectedId(undefined);
    input.current?.focus();
  }

  const noResults = !!query && search.isSuccess && !search.isFetching && results.length === 0;
  const showClear = !noResults && (!!draft || !!query || !!error);

  return (
    <div className={picker ? "" : styles.discoverSearch}>
      <form role="search" onSubmit={submit} className={picker ? "" : "max-w-[760px]"}>
        <div className="relative">
          <Button type="submit" variant="ghost" aria-label="Search users" className="absolute inset-y-0 left-1 my-auto size-10">
            <ThemedArtwork path="/chat/search-wide" size={24} />
          </Button>
          <Input
            ref={input}
            type="search"
            aria-label="Search by name or username"
            placeholder="Search by name or @username"
            className={`h-11 pl-11 [&::-webkit-search-cancel-button]:appearance-none ${showClear ? "pr-16" : ""}`}
            value={draft}
            aria-invalid={!!error}
            aria-describedby={error ? "people-search-error" : undefined}
            onChange={(event) => {
              if (event.target.value === "") clear();
              else setDraft(event.target.value);
            }}
          />
          {showClear && (
            <Button type="button" variant="ghost" aria-label="Clear search" className="absolute inset-y-0 right-1 my-auto h-10" onClick={clear}>
              Clear
            </Button>
          )}
        </div>
        {error && <p id="people-search-error" role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      </form>
      {query && (
        <p className={`${picker ? "mt-6 lg:sr-only" : "mt-8"} text-xs uppercase text-muted-foreground`}>
          Search results
        </p>
      )}
      {query && results.length > 0 && <p role="status" className="sr-only">{results.length} matching {results.length === 1 ? "person" : "people"}</p>}
      {results.length > 0 && (
        <ul aria-label="People on PChat" className={picker ? "mt-6 grid gap-2 lg:mt-5" : ""}>
          {results.map((person) => (
            <li key={person.id} className={picker ? "" : styles.personRow}>
              {picker ? (
                <Button
                  type="button"
                  variant="ghost"
                  aria-pressed={selected?.id === person.id}
                  onClick={() => setSelectedId(person.id)}
                  className="flex h-[72px] w-full min-w-0 justify-start gap-3 px-0 aria-pressed:bg-selected/40 lg:px-3 lg:aria-pressed:bg-selected"
                >
                  <PersonIdentity person={person} />
                  <span className="ml-auto lg:hidden"><ThemedArtwork path="/chat/messages" size={20} /></span>
                </Button>
              ) : (
                <>
                  <Link className="flex min-w-0 items-center gap-3 rounded-md focus-visible:ring-2 focus-visible:ring-ring lg:gap-4" href={`/chat/discover/${encodeResourceId(person.id)}`} prefetch={false}>
                    <PersonIdentity person={person} />
                  </Link>
                  <StartConversationButton userId={person.id} label={`Start conversation with ${person.name}`} outline
                    className="size-11 border-transparent bg-transparent dark:bg-transparent lg:h-11 lg:w-44 lg:border-border dark:lg:bg-input">
                    <span className="lg:hidden"><ThemedArtwork path="/chat/messages" size={20} /></span>
                    <span className="hidden lg:inline">Start conversation</span>
                  </StartConversationButton>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {!query && !error && (
        <p role="status" className="mt-5 text-sm text-muted-foreground">
          Search by name or username to find people on PChat.
        </p>
      )}
      {query && search.isFetching && <p role="status" className="mt-5 text-sm text-muted-foreground">Searching people…</p>}
      {query && search.isError && (
        <div className="mt-6 grid gap-3">
          <p role="alert" className="text-sm text-destructive">
            {apiError?.kind === "cancelled" ? "Search cancelled." : apiError?.message ?? "Couldn’t complete your search."}
          </p>
          {apiError?.kind !== "unauthenticated" && (
            <Button type="button" variant="outline" className="h-11 w-fit" onClick={() => void search.refetch()}>Retry search</Button>
          )}
        </div>
      )}
      {noResults && (
        <div className="mt-6 grid gap-3">
          <p role="status" className="break-words text-xl font-semibold">No one found for “{query}”</p>
          <p className="text-sm text-muted-foreground">Try another name or check the username.</p>
          <Button type="button" variant="outline" className="h-11 w-44" onClick={clear}>Clear search</Button>
        </div>
      )}
      {selected && (
        <div className="mt-7 grid gap-6 lg:mt-5 lg:gap-5">
          <StartConversationButton key={selected.id} userId={selected.id} label="Open conversation" replace className="h-11 w-full" />
        </div>
      )}
      {!picker && <p className="mt-8 hidden text-xs text-muted-foreground lg:block">Only public profiles appear here. Your email stays private.</p>}
    </div>
  );
}

function PersonIdentity({ person }: { person: PublicUserProfile }) {
  return (
    <>
      <InitialsAvatar name={person.name} className="size-12" />
      <span className="grid min-w-0 gap-1 text-left">
        <span className="truncate text-sm font-medium lg:text-base">{person.name}</span>
        <span className="truncate text-[13px] font-normal text-muted-foreground">@{person.username}</span>
      </span>
    </>
  );
}
