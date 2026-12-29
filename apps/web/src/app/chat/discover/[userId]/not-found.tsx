import Link from "next/link";

import { WorkspaceScreen } from "@/components/chat/people/workspace-screen";
import { Button } from "@/components/ui/button";

export default function PublicProfileNotFound() {
  return (
    <WorkspaceScreen title="Public profile" back={{ href: "/chat/discover", label: "Back to Discover" }}>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-xl font-semibold">Profile not found</h1>
        <p className="text-sm text-muted-foreground">This public profile is unavailable.</p>
        <Button asChild variant="outline"><Link href="/chat/discover">Return to Discover</Link></Button>
      </div>
    </WorkspaceScreen>
  );
}
