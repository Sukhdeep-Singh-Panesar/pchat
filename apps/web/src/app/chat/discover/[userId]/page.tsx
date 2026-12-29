import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { StartConversationButton } from "@/components/chat/start-conversation-button";
import { InitialsAvatar } from "@/components/chat/initials-avatar";
import styles from "@/components/chat/people/people.module.css";
import { WorkspaceScreen } from "@/components/chat/people/workspace-screen";
import { SessionUnavailable } from "@/components/session-unavailable";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { PublicUserProfile } from "@/lib/api/contracts";
import { ApiError } from "@/lib/api/errors";
import { serverRequest } from "@/lib/api/server";
import { getPublicUser } from "@/lib/api/users";

import { checkChatSession } from "../../session";

export default async function PublicProfilePage({ params }: PageProps<"/chat/discover/[userId]">) {
  const session = await checkChatSession();
  if (session.status === "unavailable") return <SessionUnavailable />;
  const { userId } = await params;
  let person: PublicUserProfile;
  try {
    person = await getPublicUser(serverRequest, userId);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.kind === "validation" || error.kind === "not-found") notFound();
    if (error.kind === "unauthenticated") redirect("/login");

    return (
      <WorkspaceScreen title="Public profile" back={{ href: "/chat/discover", label: "Back to Discover" }}>
        <div className="grid w-full max-w-md gap-4 p-6">
          <Alert variant="destructive">
            <AlertTitle>Couldn’t load this profile</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
          <form method="get"><Button type="submit" variant="outline">Try again</Button></form>
        </div>
      </WorkspaceScreen>
    );
  }

  return (
    <WorkspaceScreen title={<><Link className="hidden hover:underline lg:inline" href="/chat/discover">Discover / </Link>Public profile</>}
      back={{ href: "/chat/discover", label: "Back to Discover" }}>
      <div className={styles.publicProfile}>
        <section className={styles.profileCard}>
          <InitialsAvatar name={person.name} className="size-20 text-[28px] font-semibold" />
          <h1 className="max-w-full wrap-anywhere text-[28px] leading-9 font-semibold">{person.name}</h1>
          <p className="max-w-full wrap-anywhere text-sm text-muted-foreground">@{person.username}</p>
          {person.id !== session.userId && (
            <div className="w-full lg:w-60">
              <StartConversationButton userId={person.id} label="Start conversation" className="h-11 w-full" />
            </div>
          )}
        </section>
        <Button asChild variant="ghost" className="mt-8 hidden h-11 lg:inline-flex">
          <Link href="/chat/discover" prefetch={false}>Back to Discover</Link>
        </Button>
      </div>
    </WorkspaceScreen>
  );
}
