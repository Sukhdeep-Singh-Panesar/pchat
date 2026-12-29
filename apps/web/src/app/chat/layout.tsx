import type { Viewport } from "next";
import type { ReactNode } from "react";

import { ConversationSidebar } from "@/components/chat/conversation-sidebar";
import { CompactWorkspaceHeader, CompactWorkspaceNavigation, DesktopRail } from "@/components/chat/workspace-navigation";
import { WorkspaceQueryProvider } from "@/components/chat/workspace-query-provider";
import styles from "@/components/chat/workspace.module.css";

import { checkChatSession } from "./session";

export const viewport: Viewport = {
  interactiveWidget: "resizes-content",
  viewportFit: "cover",
};

export default async function ChatLayout({ children }: { children: ReactNode }) {
  const session = await checkChatSession();
  if (session.status === "unavailable") return children;

  return (
    <WorkspaceQueryProvider key={session.userId}>
      <div className={`${styles.workspace} bg-card`}>
        <DesktopRail name={session.name} />
        <aside aria-label="Conversations" className={styles.sidebar}>
          <CompactWorkspaceHeader name={session.name} />
          <ConversationSidebar viewerId={session.userId} />
          <CompactWorkspaceNavigation name={session.name} />
        </aside>
        {children}
      </div>
    </WorkspaceQueryProvider>
  );
}
