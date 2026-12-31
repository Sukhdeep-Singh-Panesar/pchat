import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { io, Socket } from 'socket.io-client';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { ConversationsService } from '../src/conversations/conversations.service';
import { MessagesService } from '../src/messages/messages.service';
import { RealtimeGateway } from '../src/realtime/realtime.gateway';
import { nextTestIp } from './test-ip';
const origin = 'http://localhost:3200';

describe('Realtime messaging', () => {
    let app: INestApplication<App>;
    let url: string;

    const sockets: Socket[] = [];

    const http = () => request(app.getHttpServer());

    async function register() {
        const username =
            'realtime_' + randomUUID().replaceAll('-', '');

        const response = await http()
            .post('/api/auth/sign-up/email')
            .set('Origin', origin)
            .set('X-Forwarded-For', nextTestIp())
            .send({
                name: 'Realtime Test',
                username,
                email: `${username}@example.com`,
                password: randomUUID(),
            })
            .expect(200);

        const cookies: unknown =
            response.headers['set-cookie'];

        if (!Array.isArray(cookies)) {
            throw new Error('Expected cookies');
        }

        const cookie: string | undefined = cookies
            .find((value: string) =>
                value.startsWith('better-auth.session_token='),
            )
            ?.split(';', 1)[0];

        if (!cookie) {
            throw new Error('Expected session cookie');
        }

        const id: string = response.body.user.id;

        return { cookie, id };
    }

    function connect(
        cookie?: string,
        requestOrigin = origin,
    ): Promise<Socket> {
        const socket = io(url, {
            autoConnect: false,
            forceNew: true,
            reconnection: false,
            timeout: 2000,
            transports: ['websocket'],
            extraHeaders: {
                Origin: requestOrigin,
                ...(cookie ? { Cookie: cookie } : {}),
            },
        });

        sockets.push(socket);

        return new Promise((resolve, reject) => {
            socket.once('connect', () => resolve(socket));
            socket.once('connect_error', reject);
            socket.connect();
        });
    }


    type Actor = Awaited<ReturnType<typeof register>>;

    async function createPair(a: Actor, b: Actor) {
        const response = await http()
            .post('/conversations/direct')
            .set('Origin', origin)
            .set('Cookie', a.cookie)
            .send({ userId: b.id })
            .expect(201);

        const id: string = response.body.id;

        return id;
    }

    function waitForMessage(socket: Socket): Promise<unknown> {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                socket.off('message:created', listener);
                reject(new Error('Message delivery timed out'));
            }, 2000);

            function listener(message: unknown) {
                clearTimeout(timeout);
                resolve(message);
            }

            socket.once('message:created', listener);
        });
    }


    it('delivers a persisted message to both participants and their tabs', async () => {
        const first = await register();
        const second = await register();

        const conversationId = await createPair(first, second);

        const firstSocket = await connect(first.cookie);
        const secondSocket = await connect(second.cookie);
        const secondTab = await connect(second.cookie);

        const received = Promise.all([
            waitForMessage(firstSocket),
            waitForMessage(secondSocket),
            waitForMessage(secondTab),
        ]);

        const sending = http()
            .post(`/conversations/${conversationId}/messages`)
            .set('Origin', origin)
            .set('Cookie', first.cookie)
            .send({
                content: 'Hello in real time!',
                clientMessageId: randomUUID(),
            })
            .expect(201);

        const [response, messages] = await Promise.all([
            sending,
            received,
        ]);

        for (const message of messages) {
            expect(message).toEqual(response.body);
        }
    });


    it('does not deliver private messages to outsiders or broadcast duplicate retries', async () => {
        const first = await register();
        const second = await register();
        const outsider = await register();

        const conversationId = await createPair(first, second);

        const recipient = await connect(second.cookie);
        const outsiderSocket = await connect(outsider.cookie);

        const recipientMessages: unknown[] = [];
        const outsiderMessages: unknown[] = [];

        recipient.on('message:created', (message: unknown) => {
            recipientMessages.push(message);
        });

        outsiderSocket.on('message:created', (message: unknown) => {
            outsiderMessages.push(message);
        });

        const dto = {
            content: 'Private message',
            clientMessageId: randomUUID(),
        };

        const send = () =>
            http()
                .post(`/conversations/${conversationId}/messages`)
                .set('Origin', origin)
                .set('Cookie', first.cookie)
                .send(dto);

        const [response, received] = await Promise.all([
            send().expect(201),
            waitForMessage(recipient),
        ]);

        expect(received).toEqual(response.body);

        await send().expect(200);

        await new Promise((resolve) => setTimeout(resolve, 200));

        expect(recipientMessages).toEqual([response.body]);
        expect(outsiderMessages).toHaveLength(0);
    });


    it('blocks message delivery to an already-connected revoked session', async () => {
        const first = await register();
        const second = await register();

        const conversationId = await createPair(first, second);

        const recipient = await connect(second.cookie);
        const received: unknown[] = [];

        recipient.on('message:created', (message: unknown) => {
            received.push(message);
        });

        await http()
            .post('/api/auth/sign-out')
            .set('Origin', origin)
            .set('Cookie', second.cookie)
            .expect(200);

        const disconnected = new Promise<void>((resolve) => {
            recipient.once('disconnect', () => resolve());
        });

        await http()
            .post(`/conversations/${conversationId}/messages`)
            .set('Origin', origin)
            .set('Cookie', first.cookie)
            .send({
                content: 'Message after session revocation',
                clientMessageId: randomUUID(),
            })
            .expect(201);

        await disconnected;

        expect(received).toHaveLength(0);
        expect(recipient.connected).toBe(false);
    });


    it('does not broadcast a message when its transaction rolls back', async () => {
        const first = await register();
        const second = await register();

        const conversationId = await createPair(first, second);
        const recipient = await connect(second.cookie);

        const received: unknown[] = [];

        recipient.on('message:created', (message: unknown) => {
            received.push(message);
        });

        const prisma = app.get(PrismaService);

        const extended = prisma.$extends({
            query: {
                conversation: {
                    updateMany() {
                        throw new Error('Test transaction failure');
                    },
                },
            },
        });

        const service = new MessagesService(
            extended as unknown as PrismaService,
            app.get(ConversationsService),
            app.get(RealtimeGateway),
        );

        const dto = {
            content: 'This message should roll back',
            clientMessageId: randomUUID(),
        };

        await expect(
            service.send(first.id, conversationId, dto),
        ).rejects.toThrow('Test transaction failure');

        expect(
            await prisma.message.count({
                where: {
                    conversationId,
                    clientMessageId: dto.clientMessageId,
                },
            }),
        ).toBe(0);

        await new Promise((resolve) => setTimeout(resolve, 200));

        expect(received).toHaveLength(0);
    });

    beforeAll(async () => {
        const module = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = module.createNestApplication({
            bodyParser: false,
        });

        await app.listen(0, '127.0.0.1');

        url = await app.getUrl();
    });

    afterEach(() => {
        for (const socket of sockets) {
            socket.disconnect();
        }

        sockets.length = 0;
    });

    afterAll(async () => {
        await app?.close();
    });

    it('accepts a valid authenticated connection', async () => {
        const actor = await register();
        const socket = await connect(actor.cookie);

        expect(socket.connected).toBe(true);
    });

    it('rejects anonymous connections', async () => {
        await expect(connect()).rejects.toThrow('Unauthorized');
    });

    it('rejects forged session cookies', async () => {
        await expect(
            connect('better-auth.session_token=invalid'),
        ).rejects.toThrow('Unauthorized');
    });

    it('rejects connections from untrusted origins', async () => {
        const actor = await register();

        await expect(
            connect(actor.cookie, 'https://example.org'),
        ).rejects.toThrow();
    });

    it('rejects revoked sessions', async () => {
        const actor = await register();

        await http()
            .post('/api/auth/sign-out')
            .set('Origin', origin)
            .set('Cookie', actor.cookie)
            .expect(200);

        await expect(
            connect(actor.cookie),
        ).rejects.toThrow('Unauthorized');
    });
});
