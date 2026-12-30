import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { ConversationsService } from '../src/conversations/conversations.service';
import { MessagesService } from '../src/messages/messages.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RealtimeGateway } from '../src/realtime/realtime.gateway';
import { nextTestIp } from './test-ip';

const origin = 'http://localhost:3200';
const payload = (content = 'Hello!') => ({ content, clientMessageId: randomUUID() });

describe('Persistent messages', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const history = (id: string) => http().get(`/conversations/${id}/messages`);
  const send = (id: string) => http().post(`/conversations/${id}/messages`);

  async function register() {
    const username = 'messages_' + randomUUID().replaceAll('-', '');
    const response = await http().post('/api/auth/sign-up/email').set('Origin', origin)
      .set('X-Forwarded-For', nextTestIp())
      .send({ name: 'Messages Test', username, email: `${username}@example.com`, password: randomUUID() })
      .expect(200);
    const cookies: unknown = response.headers['set-cookie'];
    if (!Array.isArray(cookies)) throw new Error('Expected cookies');
    const cookie: string | undefined = cookies
      .find((value: string) => value.startsWith('better-auth.session_token='))?.split(';', 1)[0];
    if (!cookie) throw new Error('Expected session cookie');
    const id: string = response.body.user.id;
    return { cookie, id };
  }

  type Actor = Awaited<ReturnType<typeof register>>;
  let first: Actor;
  let second: Actor;
  let outsider: Actor;
  let conversationId: string;

  const post = (actor: Actor, id = conversationId) => send(id).set('Cookie', actor.cookie).set('Origin', origin);
  const get = (actor: Actor, id = conversationId) => history(id).set('Cookie', actor.cookie);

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

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication({ bodyParser: false });
    await app.init();
    prisma = app.get(PrismaService);
    [first, second, outsider] = await Promise.all([register(), register(), register()]);
    conversationId = await createPair(first, second);
  });

  afterAll(async () => { await app?.close(); });

  it('returns empty history to both participants and rejects unrelated users', async () => {
    for (const member of [first, second]) {
      await get(member).expect(200, { messages: [], nextCursor: null });
    }
    await get(outsider).expect(403);
    await post(outsider).send(payload()).expect(403);
    expect(await prisma.message.count({ where: { conversationId } })).toBe(0);
  });

  it('persists plain text, returns only public fields, and advances conversation activity', async () => {
    const initial = new Date('2026-01-01T00:00:00.000Z');
    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: initial } });
    const content = '<b>hello</b>\nsecond line';
    const dto = payload(`  ${content}  `);
    const { body } = await post(first).send(dto).expect(201);
    const row = await prisma.message.findUniqueOrThrow({ where: { id: body.id } });
    expect(row.clientMessageId).toBe(dto.clientMessageId);
    expect(row.createdAt.getTime()).toBeGreaterThan(initial.getTime());
    expect(body).toEqual({
      id: row.id, conversationId, senderId: first.id, content, createdAt: row.createdAt.toISOString(),
    });

    const conversation = await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    expect(conversation.updatedAt).toEqual(row.createdAt);
    const sidebar = await http().get('/conversations').set('Cookie', first.cookie).expect(200);
    expect(sidebar.body[0].latestMessage).toEqual({
      senderId: first.id, content, createdAt: row.createdAt.toISOString(),
    });
    expect(Object.keys(sidebar.body[0]).sort()).toEqual(['createdAt', 'id', 'latestMessage', 'participant', 'updatedAt']);
    for (const member of [first, second]) {
      await get(member).expect(200, { messages: [body], nextCursor: null });
    }

    await post(first).send({ ...dto, content, clientMessageId: dto.clientMessageId.toUpperCase() }).expect(200, body);
    await post(first).send({ ...dto, content: 'Different' }).expect(409);
    const unchanged = await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    expect(unchanged.updatedAt).toEqual(conversation.updatedAt);
    expect(await prisma.message.count({ where: { conversationId } })).toBe(1);
  });

  it('returns only each latest preview and keeps the list ordered by conversation activity', async () => {
    const firstParticipant = await register();
    const secondParticipant = await register();
    const firstConversation = await createPair(first, firstParticipant);
    const secondConversation = await createPair(first, secondParticipant);
    await prisma.conversation.update({
      where: { id: secondConversation }, data: { updatedAt: new Date('2026-01-01T00:00:00.000Z') },
    });
    const sent = await post(first, firstConversation).send(payload('Latest preview')).expect(201);

    const { body } = await http().get('/conversations').set('Cookie', first.cookie).expect(200);
    const firstIndex = body.findIndex((item: { id: string }) => item.id === firstConversation);
    const secondIndex = body.findIndex((item: { id: string }) => item.id === secondConversation);
    expect(firstIndex).toBeGreaterThanOrEqual(0);
    expect(secondIndex).toBeGreaterThan(firstIndex);
    expect(body[firstIndex].latestMessage).toEqual({
      senderId: first.id, content: 'Latest preview', createdAt: sent.body.createdAt,
    });
    expect(body[secondIndex].latestMessage).toBeNull();
    expect(Object.keys(body[firstIndex].latestMessage).sort()).toEqual(['content', 'createdAt', 'senderId']);
  });

  it('rejects anonymous, forged and revoked sessions on both routes', async () => {
    const revoked = await register();
    await http().post('/api/auth/sign-out').set('Origin', origin).set('Cookie', revoked.cookie).expect(200);
    for (const route of [() => history(conversationId), () => send(conversationId).set('Origin', origin).send(payload())]) {
      await route().expect(401);
      await route().set('Cookie', 'better-auth.session_token=invalid').expect(401);
      await route().set('Cookie', revoked.cookie).expect(401);
    }
  });

  it('requires trusted JSON and rejects invalid content and forged fields', async () => {
    const before = await prisma.message.count({ where: { conversationId } });
    await send(conversationId).set('Cookie', first.cookie).send(payload()).expect(403);
    await post(first).set('Origin', 'https://example.org').send(payload()).expect(403);
    await post(first).type('form').send(payload()).expect(415);
    await post(first).type('json').send('{').expect(400);
    for (const body of [{}, [], payload(' \n '), payload('a\0b'), payload('😀'.repeat(2_001)),
      { ...payload(), senderId: second.id }, { ...payload(), conversationId }, { ...payload(), clientMessageId: 'oops' },
    ]) {
      await post(first).send(body).expect(400);
    }
    expect(await prisma.message.count({ where: { conversationId } })).toBe(before);
  });

  it('rejects invalid, missing and non-direct conversations before accessing message data', async () => {
    const incomplete = await prisma.conversation.create({
      data: {
        directKey: [first.id, outsider.id].sort().join(':'),
        members: { create: [{ userId: first.id }] },
      },
    });
    for (const [id, status] of [['invalid', 400], ['c' + '0'.repeat(24), 404], [incomplete.id, 409]] as const) {
      await get(first, id).expect(status);
      await post(first, id).send(payload()).expect(status);
    }
  });

  it('creates one message for concurrent retries, and scopes a client ID to its sender and conversation', async () => {
    const dto = payload('Concurrent retry');
    const responses = await Promise.all(Array.from({ length: 8 }, () => post(first).send(dto)));
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 200, 200, 200, 200, 200, 200, 201]);
    responses.forEach(({ body }) => expect(body).toEqual(responses[0].body));
    expect(await prisma.message.count({ where: { conversationId, clientMessageId: dto.clientMessageId } })).toBe(1);

    await post(second).send(dto).expect(201);
    const other = await createPair(second, outsider);
    await post(second, other).send(dto).expect(201);
  });

  it('keeps activity monotonic during concurrent sends', async () => {
    const actor = await register();
    const id = await createPair(first, actor);
    await prisma.conversation.update({ where: { id }, data: { updatedAt: new Date('2026-01-01') } });
    const responses = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      post(i % 2 === 0 ? first : actor, id).send(payload(`Message ${i}`)).expect(201)));
    const timestamps = responses.map(({ body }) => Date.parse(body.createdAt));
    const updated = await prisma.conversation.findUniqueOrThrow({ where: { id } });
    expect(updated.updatedAt.getTime()).toBe(Math.max(...timestamps));

    const later = new Date(Date.now() + 60_000);
    await prisma.conversation.update({ where: { id }, data: { updatedAt: later } });
    await post(first, id).send(payload()).expect(201);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id } })).updatedAt).toEqual(later);
  });

  it('rolls back the insert if updating activity fails', async () => {
    const extended = prisma.$extends({
      query: { conversation: { updateMany() { throw new Error('Test activity failure'); } } },
    });
    const service = new MessagesService(
        extended as unknown as PrismaService,
        app.get(ConversationsService),
        app.get(RealtimeGateway),
    );
    const dto = payload('Roll back this message');
    await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date('2026-01-01') } });
    await expect(service.send(first.id, conversationId, dto)).rejects.toThrow('Test activity failure');
    expect(await prisma.message.count({ where: { conversationId, clientMessageId: dto.clientMessageId } })).toBe(0);
  });

  it('pages newest-first across pages and oldest-first within pages, including tied timestamps', async () => {
    const actor = await register();
    const id = await createPair(first, actor);
    const cursorPrefix = randomUUID().replaceAll('-', '').slice(0, 16);
    const rows = Array.from({ length: 65 }, (_, i) => ({
      id: 'c' + cursorPrefix + String(i).padStart(8, '0'),
      conversationId: id,
      senderId: i % 2 === 0 ? first.id : actor.id,
      content: `History ${i}`,
      clientMessageId: randomUUID(),
      createdAt: new Date(Date.UTC(2026, 0, 10, 0, 0, Math.floor(i / 13))),
    }));
    await prisma.message.createMany({ data: [...rows].reverse() });
    const ids = rows.map(row => row.id);
    const firstPage = await get(first, id).expect(200);
    expect(firstPage.body.messages.map((message: { id: string }) => message.id)).toEqual(ids.slice(35));
    expect(firstPage.body.nextCursor).toBe(ids[35]);

    await post(actor, id).send(payload('New after opening history')).expect(201);
    const middle = await get(first, id).query({ before: firstPage.body.nextCursor }).expect(200);
    expect(middle.body.messages.map((message: { id: string }) => message.id)).toEqual(ids.slice(5, 35));
    expect(middle.body.nextCursor).toBe(ids[5]);
    const oldest = await get(first, id).query({ before: middle.body.nextCursor }).expect(200);
    expect(oldest.body.messages.map((message: { id: string }) => message.id)).toEqual(ids.slice(0, 5));
    expect(oldest.body.nextCursor).toBeNull();
    await get(first, id).query({ before: ids[0] }).expect(200, { messages: [], nextCursor: null });

    for (const query of [{ before: ['x', 'y'] }, { before: '' }, { before: 'invalid' },
      { before: 'c' + '0'.repeat(24) }, { before: ids[35], limit: '10' },
    ]) {
      await get(first, id).query(query).expect(400);
    }
    await get(first).query({ before: ids[35] }).expect(400);
    await get(outsider, id).query({ before: ids[35] }).expect(403);
  });
});
