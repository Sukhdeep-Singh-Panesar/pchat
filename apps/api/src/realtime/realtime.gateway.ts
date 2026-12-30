import type { IncomingMessage } from 'node:http';
import { isIP } from 'node:net';
import {
    OnGatewayInit,
    OnGatewayConnection,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { Server, Socket } from 'socket.io';

type PersistedMessage = {
    id: string;
    conversationId: string;
    senderId: string;
    content: string;
    createdAt: Date;
};

const handshakeWindowMs = 60_000;
const maxHandshakesPerAddress = 120;
const maxTrackedAddresses = 10_000;
const handshakeAttempts = new Map<string, { startedAt: number; count: number }>();

function allowSocketHandshake(
    request: IncomingMessage,
    callback: (error: string | null, allowed: boolean) => void,
): void {
    const origin = request.headers.origin;
    if (!process.env.FRONTEND_URL || origin !== process.env.FRONTEND_URL) {
        callback(null, false);
        return;
    }

    const now = Date.now();
    // The production listener is loopback-only. Nginx replaces X-Real-IP
    // with the browser's connection address before proxying the handshake.
    const realIp = request.headers['x-real-ip'];
    const address = process.env.NODE_ENV === 'production' &&
        typeof realIp === 'string' && isIP(realIp)
        ? realIp
        : request.socket.remoteAddress ?? 'unknown';
    const previous = handshakeAttempts.get(address);
    const bucket = previous && now - previous.startedAt < handshakeWindowMs
        ? previous
        : { startedAt: now, count: 0 };

    if (bucket.count >= maxHandshakesPerAddress) {
        callback(null, false);
        return;
    }

    if (handshakeAttempts.size >= maxTrackedAddresses && !handshakeAttempts.has(address)) {
        for (const [trackedAddress, attempt] of handshakeAttempts) {
            if (now - attempt.startedAt >= handshakeWindowMs) {
                handshakeAttempts.delete(trackedAddress);
            }
        }
        if (handshakeAttempts.size >= maxTrackedAddresses) {
            callback(null, false);
            return;
        }
    }

    bucket.count += 1;
    handshakeAttempts.set(address, bucket);

    callback(null, true);
}

@WebSocketGateway({
    cors: {
        origin: process.env.FRONTEND_URL,
        credentials: true,
    },
    maxHttpBufferSize: 16 * 1024,
    allowRequest: allowSocketHandshake,
})
export class RealtimeGateway
    implements OnGatewayInit, OnGatewayConnection {
    @WebSocketServer()
    private server!: Server;
    constructor(private readonly authService: AuthService) {}

    afterInit(server: Server): void {
        server.use(async (socket, next) => {
            try {
                const userId =
                    await this.getAuthenticatedUserId(socket);

                if (!userId) {
                    return next(new Error('Unauthorized'));
                }

                socket.data.userId = userId;

                next();
            } catch {
                next(new Error('Unauthorized'));
            }
        });
    }


    async broadcastMessage(
        message: PersistedMessage,
        participantIds: string[],
    ): Promise<void> {
        const rooms = [...new Set(participantIds)].map(
            (userId) => `user:${userId}`,
        );

        if (rooms.length === 0) {
            return;
        }

        const sockets = await this.server
            .in(rooms)
            .fetchSockets();

        await Promise.all(
            sockets.map(async (socket) => {
                const localSocket =
                    this.server.sockets.sockets.get(socket.id);

                if (!localSocket) {
                    return;
                }

                if (!(await this.isSessionValid(localSocket))) {
                    localSocket.disconnect(true);
                    return;
                }

                if (localSocket.connected) {
                    localSocket.emit('message:created', message);
                }
            }),
        );
    }


    async handleConnection(client: Socket): Promise<void> {
        const userId: unknown = client.data.userId;

        if (typeof userId !== 'string' || !userId) {
            client.disconnect(true);
            return;
        }

        await client.join(`user:${userId}`);
    }

    private async getAuthenticatedUserId(
        socket: Socket,
    ): Promise<string | null> {
        const cookie = socket.handshake.headers.cookie;

        if (!cookie) {
            return null;
        }

        const headers = new Headers();
        headers.set('cookie', cookie);

        const session = await this.authService.api.getSession({
            headers,
            query: {
                disableCookieCache: true,
                disableRefresh: true,
            },
        });

        return session?.user?.id ?? null;
    }

    private async isSessionValid(
        socket: Socket,
    ): Promise<boolean> {
        try {
            const userId =
                await this.getAuthenticatedUserId(socket);

            return (
                userId !== null &&
                userId === socket.data.userId
            );
        } catch {
            return false;
        }
    }
}
