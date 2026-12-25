import { ProfileSettings } from "@/components/chat/people/profile-settings";
import { WorkspaceScreen } from "@/components/chat/people/workspace-screen";
import { SessionUnavailable } from "@/components/session-unavailable";

import { checkChatSession } from "../session";

export default async function SettingsPage() {
  const session = await checkChatSession();
  if (session.status === "unavailable") return <SessionUnavailable />;

  return (
    <WorkspaceScreen title="Account settings">
      <ProfileSettings initialName={session.name} />
    </WorkspaceScreen>
  );
}
