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

@WebSocketGateway({
    cors: {
        origin: process.env.FRONTEND_URL,
        credentials: true,
    },
    allowRequest: (request, callback) => {
        const origin = request.headers.origin;

        callback(
            null,
            Boolean(process.env.FRONTEND_URL) &&
            origin === process.env.FRONTEND_URL,
        );
    },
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
