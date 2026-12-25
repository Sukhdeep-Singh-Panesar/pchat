import { demoPeople } from "@/components/chat/people/demo-people";
import { PeopleSearch } from "@/components/chat/people/people-search";
import styles from "@/components/chat/people/people.module.css";
import { WorkspaceScreen } from "@/components/chat/people/workspace-screen";
import { SessionUnavailable } from "@/components/session-unavailable";

import { checkChatSession } from "../session";

export default async function DiscoverPage() {
  const session = await checkChatSession();
  if (session.status === "unavailable") return <SessionUnavailable />;

  return (
    <WorkspaceScreen title="Discover">
      <div className={styles.discover}>
        <h1 className="text-[28px] leading-9 font-semibold">
          <span className="lg:hidden">Find your people.</span>
          <span className="hidden lg:inline">Find your next conversation.</span>
        </h1>
        <p className="mt-6 text-sm text-muted-foreground lg:mt-2">
          <span className="lg:hidden">A simple hello is all it takes.</span>
          <span className="hidden lg:inline">Search people on PChat by name or username.</span>
        </p>
        <PeopleSearch people={demoPeople} />
      </div>
    </WorkspaceScreen>
  );
}
