"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { InitialsAvatar } from "../initials-avatar";
import type { DemoPerson } from "./demo-people";
import { normalizeSearch, searchError } from "./profile-validation";
import styles from "./people.module.css";

export function PeopleSearch({ people, picker = false }: {
  people: readonly DemoPerson[];
  picker?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<DemoPerson>();
  const input = useRef<HTMLInputElement>(null);
  const needle = query.toLowerCase();
  const results = error ? [] : query
    ? people.filter((person) =>
      [person.name, person.username].some((value) => normalizeSearch(value).toLowerCase().includes(needle)),
    ).slice(0, 20)
    : picker ? [] : people.slice(0, 5);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeSearch(draft);
    const validation = searchError(normalized);
    setError(validation ?? "");
    setSelected(undefined);
    setQuery(validation ? "" : normalized);
  }

  function clear() {
    setDraft("");
    setQuery("");
    setError("");
    setSelected(undefined);
    input.current?.focus();
  }

  const noResults = !!query && results.length === 0;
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
      {!error && (query || !picker) && (
        <p className={`${picker ? "mt-6 lg:sr-only" : "mt-8"} text-xs uppercase text-muted-foreground`}>
          {query ? "Search results" : "People on PChat"}
        </p>
      )}
      {query && results.length > 0 && <p role="status" className="sr-only">{results.length} matching {results.length === 1 ? "person" : "people"}</p>}
      {results.length > 0 && (
        <ul aria-label="People on PChat" className={picker ? "mt-6 grid gap-2 lg:mt-5" : ""}>
          {results.map((person, index) => (
            <li key={person.id} className={picker ? "" : `${styles.personRow} ${!query && index === 4 ? styles.desktopPerson : ""}`}>
              {picker ? (
                <Button
                  type="button"
                  variant="ghost"
                  aria-pressed={selected?.id === person.id}
                  onClick={() => setSelected(person)}
                  className="flex h-[72px] w-full min-w-0 justify-start gap-3 px-0 aria-pressed:bg-selected/40 lg:px-3 lg:aria-pressed:bg-selected"
                >
                  <PersonIdentity person={person} />
                  <span className="ml-auto lg:hidden"><ThemedArtwork path="/chat/messages" size={20} /></span>
                </Button>
              ) : (
                <>
                  <Link className="flex min-w-0 items-center gap-3 rounded-md focus-visible:ring-2 focus-visible:ring-ring lg:gap-4" href={`/chat/discover/${person.id}`} prefetch={false}>
                    <PersonIdentity person={person} />
                  </Link>
                  <Button asChild variant="outline" className="size-11 border-transparent bg-transparent dark:bg-transparent lg:h-11 lg:w-44 lg:border-border dark:lg:bg-input">
                    <Link href={`/chat/${person.conversationId}`} prefetch={false} aria-label={`Start conversation with ${person.name}`}>
                      <span className="lg:hidden"><ThemedArtwork path="/chat/messages" size={20} /></span>
                      <span className="hidden lg:inline">Start conversation</span>
                    </Link>
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {results.length === 0 && !error && (query ? (
        <div className="mt-6 grid gap-3">
          <p role="status" className="break-words text-xl font-semibold">No one found for “{query}”</p>
          <p className="text-sm text-muted-foreground">Try another name or check the username.</p>
          <Button type="button" variant="outline" className="h-11 w-44" onClick={clear}>Clear search</Button>
        </div>
      ) : (
        <p role="status" className="mt-5 text-sm text-muted-foreground">
          {picker ? "Search to find a demo participant." : "No demo profiles are available."}
        </p>
      ))}
      {selected && (
        <div className="mt-7 grid gap-6 lg:mt-5 lg:gap-5">
          <p className="text-xs text-muted-foreground">You’ve chatted before. Open the demo conversation.</p>
          <Button asChild className="h-11 w-full">
            <Link href={`/chat/${selected.conversationId}`} prefetch={false}>Open conversation</Link>
          </Button>
        </div>
      )}
      {!picker && <p className="mt-8 hidden text-xs text-muted-foreground lg:block">Only public demo profiles appear here. Your email stays private.</p>}
    </div>
  );
}

function PersonIdentity({ person }: { person: DemoPerson }) {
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
