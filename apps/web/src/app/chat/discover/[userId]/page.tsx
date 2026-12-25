import Link from "next/link";
import { notFound } from "next/navigation";

import { InitialsAvatar } from "@/components/chat/initials-avatar";
import { demoPeople } from "@/components/chat/people/demo-people";
import styles from "@/components/chat/people/people.module.css";
import { WorkspaceScreen } from "@/components/chat/people/workspace-screen";
import { SessionUnavailable } from "@/components/session-unavailable";
import { Button } from "@/components/ui/button";

import { checkChatSession } from "../../session";

export default async function PublicProfilePage({ params }: PageProps<"/chat/discover/[userId]">) {
  const session = await checkChatSession();
  if (session.status === "unavailable") return <SessionUnavailable />;
  const { userId } = await params;
  const person = demoPeople.find(({ id }) => id === userId);
  if (!person) notFound();

  return (
    <WorkspaceScreen title={<><Link className="hidden hover:underline lg:inline" href="/chat/discover">Discover / </Link>Public profile</>}
      back={{ href: "/chat/discover", label: "Back to Discover" }}>
      <div className={styles.publicProfile}>
        <section className={styles.profileCard}>
          <InitialsAvatar name={person.name} className="size-20 text-[28px] font-semibold" />
          <h1 className="text-[28px] leading-9 font-semibold">{person.name}</h1>
          <p className="text-sm text-muted-foreground">@{person.username}</p>
          <Button asChild className="h-11 w-full lg:w-60">
            <Link href={`/chat/${person.conversationId}`} prefetch={false} aria-describedby="demo-profile-note">Start conversation</Link>
          </Button>
          <p id="demo-profile-note" className="text-xs text-muted-foreground">A conversation, just between you two.<span className="sr-only"> Opens an existing demo conversation.</span></p>
        </section>
        <Button asChild variant="ghost" className="mt-8 hidden h-11 lg:inline-flex">
          <Link href="/chat/discover" prefetch={false}>Back to Discover</Link>
        </Button>
      </div>
    </WorkspaceScreen>
  );
}
