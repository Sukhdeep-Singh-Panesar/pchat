"use client";

import { useEffect, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";

import { isConversationMessage } from "@/lib/api/contracts";
import { cacheSentMessage } from "./message-cache";
export function WorkspaceRealtimeProvider({
                                              children,
                                          }: {
    children: ReactNode;
}) {
    const queryClient = useQueryClient();

    useEffect(() => {
        let hasConnected = false;
        const socket = io(process.env.NEXT_PUBLIC_API_URL, {
            autoConnect: false,
            withCredentials: true,
            transports: ["websocket"],
        });

        function handleMessage(message: unknown) {
            if (!isConversationMessage(message)) return;

            cacheSentMessage(
                queryClient,
                message.conversationId,
                message,
            );
        }
        socket.on("message:created", handleMessage);

        function handleConnect() {
            if (!hasConnected) {
                hasConnected = true;
                return;
            }

            void queryClient.invalidateQueries({
                queryKey: ["conversations"],
            });
        }

        socket.on("connect", handleConnect);

        socket.connect();

        return () => {
            socket.off("connect", handleConnect);
            socket.off("message:created", handleMessage);
            socket.disconnect();
        };
    }, [queryClient]);

    return <>{children}</>;
}
