import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { nextTestIp } from './test-ip';

const origin = 'http://localhost:3200';
const key = (...ids: string[]) => ids.sort().join(':');

describe('Direct conversations', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const post = () => http()
      .post('/conversations/direct')
      .set('X-Forwarded-For', nextTestIp());  const list = () => http().get('/conversations');
  const get = (id: string) => http().get('/conversations/' + id);

  async function register() {
    const username = 'u' + randomUUID().replaceAll('-', '');
    const profile = { username, name: 'Test', image: 'https://example.com/test.png' };
    const response = await http().post('/api/auth/sign-up/email')
        .set('Origin', origin)
        .set('X-Forwarded-For', nextTestIp())
      .send({ ...profile, email: username + '@example.com', password: randomUUID() }).expect(200);
    const cookies: unknown = response.headers['set-cookie'];
    if (!Array.isArray(cookies)) throw new Error('Expected cookies');
    const cookie: string | undefined = cookies.find((value: string) =>
      value.startsWith('better-auth.session_token='))?.split(';')[0];
    if (!cookie) throw new Error('Expected session cookie');
    const id: string = response.body.user.id;
    expect(id).toMatch(/^[A-Za-z0-9]{32}$/);
    return { cookie, id, profile: { id, ...profile } };
  }

  type Actor = Awaited<ReturnType<typeof register>>;
  let a: Actor, b: Actor, c: Actor;
  const direct = (actor: Actor, userId: string) =>
    post().set('Origin', origin).set('Cookie', actor.cookie).send({ userId });

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication({ bodyParser: false });

    app.getHttpAdapter().getInstance().set('trust proxy', 'loopback');

    await app.init();
    prisma = app.get(PrismaService);
    [a, b, c] = await Promise.all([register(), register(), register()]);
  });
  afterAll(async () => { await app.close(); });

  it('creates both memberships, reuses the pair and returns only public fields to members', async () => {
    const { body } = await direct(a, b.id).expect(201);
    const row = await prisma.conversation.findUniqueOrThrow({
      where: { directKey: key(a.id, b.id) }, include: { members: true },
    });
    expect(row.members.map(m => m.userId).sort()).toEqual([a.id, b.id].sort());
    const expected = {
      id: row.id, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
      participant: b.profile, latestMessage: null,
    };
    expect(body).toEqual(expected);
    await direct(a, b.id).expect(200, expected);
    await direct(b, a.id).expect(200, { ...expected, participant: a.profile });
    await get(row.id).set('Cookie', a.cookie).expect(200, expected);
    await get(row.id).set('Cookie', c.cookie).expect(403);
    await list().set('Cookie', c.cookie).expect(200, []);
    await list().set('Cookie', a.cookie).expect(200, [expected]);
  });

  it('persists one pair across concurrent requests in both directions', async () => {
    const first = await register();
    const responses = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      i % 2 ? direct(first, b.id) : direct(b, first.id)));
    expect(responses.map(r => r.status).sort()).toEqual([200, 200, 200, 200, 200, 200, 200, 201]);
    const rows = await prisma.conversation.findMany({
      where: { directKey: key(first.id, b.id) }, include: { members: true },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].members).toHaveLength(2);
    responses.forEach(({ body }, i) => {
      expect(body.id).toBe(rows[0].id);
      expect(body.participant).toEqual(i % 2 ? b.profile : first.profile);
    });
  });

  it('rejects self and rolls back the nested write on a missing user foreign key', async () => {
    await direct(a, a.id).expect(400);
    const missing = randomUUID();
    await direct(a, missing).expect(404);
    expect(await prisma.conversation.count({ where: { directKey: key(a.id, missing) } })).toBe(0);
    await prisma.conversation.create({
      data: { directKey: key(a.id, missing), members: { create: [{ userId: a.id }] } },
    });
    await direct(a, missing).expect(404);
    await get('invalid').set('Cookie', a.cookie).expect(400);
    await get('c' + '0'.repeat(24)).set('Cookie', a.cookie).expect(404);
  });

  it('requires trusted JSON and an exact body', async () => {
    const send = () => post().set('Cookie', a.cookie);
    await send().send({ userId: b.id }).expect(403);
    await send().set('Origin', 'https://example.org').send({ userId: b.id }).expect(403);
    await send().set('Origin', origin).type('form').send({ userId: b.id }).expect(415);
    for (const body of [{}, [], { userId: 1 }, { userId: ' ' }, { userId: b.id, senderId: c.id }]) {
      await send().set('Origin', origin).send(body).expect(400);
    }
    await send().set('Origin', origin).type('json').send('{').expect(400);
  });

  it('rejects anonymous, invalid and revoked sessions on each route', async () => {
    const actor = await register();
    await http().post('/api/auth/sign-out').set('Origin', origin).set('Cookie', actor.cookie).expect(200);
    for (const route of [list, () => get('c' + '0'.repeat(24)),
      () => post().set('Origin', origin).send({ userId: b.id })]) {
      await route().expect(401);
      await route().set('Cookie', 'better-auth.session_token=invalid').expect(401);
      await route().set('Cookie', actor.cookie).expect(401);
    }
  });

  it('excludes incomplete, mismatched and overfull rows without repairing them', async () => {
    const actor = await register();
    for (const [target, ids] of [[a.id, [actor.id]], [b.id, [actor.id, a.id]],
      [c.id, [actor.id, b.id, c.id]]] as const) {
      const row = await prisma.conversation.create({
        data: { directKey: key(actor.id, target), members: { create: ids.map(userId => ({ userId })) } },
      });
      await direct(actor, target).expect(409);
      await get(row.id).set('Cookie', actor.cookie).expect(409);
      expect(await prisma.conversationMember.count({ where: { conversationId: row.id } })).toBe(ids.length);
    }
    await list().set('Cookie', actor.cookie).expect(200, []);
  });

  it('orders by newest update then ascending ID and caps results at 50', async () => {
    const actor = await register();
    const users = await prisma.user.createManyAndReturn({
      data: Array.from({ length: 52 }, () => {
        const username = randomUUID();
        return { username, name: 'Test', email: username + '@example.com' };
      }),
      select: { id: true },
    });
    const prefix = 'c' + randomUUID().replaceAll('-', '').slice(0, 22);
    const rows = await Promise.all(users.map(({ id }, i) => prisma.conversation.create({
      data: {
        id: prefix + String(i).padStart(2, '0'), updatedAt: new Date(i === 51 ? 2000 : 1000),
        directKey: key(id, actor.id), members: { create: [{ userId: actor.id }, { userId: id }] },
      },
    })));
    const { body } = await list().set('Cookie', actor.cookie).expect(200);
    expect(body.map((item: { id: string }) => item.id))
      .toEqual([rows[51], ...rows.slice(0, 49)].map(row => row.id));
  });
});
