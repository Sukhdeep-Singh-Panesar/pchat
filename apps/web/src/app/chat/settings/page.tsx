import { redirect } from "next/navigation";

import { ProfileSettings } from "@/components/chat/people/profile-settings";
import { WorkspaceScreen } from "@/components/chat/people/workspace-screen";
import { SessionUnavailable } from "@/components/session-unavailable";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { CurrentUserProfile } from "@/lib/api/contracts";
import { ApiError } from "@/lib/api/errors";
import { serverRequest } from "@/lib/api/server";
import { getCurrentUser } from "@/lib/api/users";

import { checkChatSession } from "../session";

export default async function SettingsPage() {
  const session = await checkChatSession();
  if (session.status === "unavailable") return <SessionUnavailable />;

  let profile: CurrentUserProfile;
  try {
    profile = await getCurrentUser(serverRequest);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.kind === "unauthenticated") redirect("/login");

    return (
      <WorkspaceScreen title="Account settings">
        <div className="grid w-full max-w-md gap-4 p-6">
          <Alert variant="destructive">
            <AlertTitle>{error.kind === "not-found" ? "Profile not found" : "Couldn’t load your profile"}</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
          <form method="get">
            <Button type="submit" variant="outline">Try again</Button>
          </form>
        </div>
      </WorkspaceScreen>
    );
  }

  return (
    <WorkspaceScreen title="Account settings">
      <ProfileSettings profile={profile} />
    </WorkspaceScreen>
  );
}
