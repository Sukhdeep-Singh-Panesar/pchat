import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { hashPassword } from 'better-auth/crypto';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { nextTestIp } from './test-ip';
const origin = 'http://localhost:3200';

function registration() {
  const username = `test_${randomUUID().replaceAll('-', '')}`;
  return {
    name: ' PChat Test ',
    username: ` ${username.toUpperCase()} `,
    email: `${username}@example.com`,
    password: randomUUID(),
  };
}

function sessionCookie(headers: Record<string, unknown>) {
  const cookies = headers['set-cookie'];
  if (!Array.isArray(cookies)) throw new Error('Expected a session cookie');
  const cookie = cookies.find((value: string) => value.startsWith('better-auth.session_token='));
  if (!cookie) throw new Error('Expected a Better Auth session cookie');
  return cookie.split(';', 1)[0];
}

describe('Better Auth HTTP routes', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication({ bodyParser: false });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  const post = (path: string) => request(app.getHttpServer())
      .post(`/api/auth/${path}`)
      .set('Origin', origin)
      .set('X-Forwarded-For', nextTestIp());

  const getSession = () => request(app.getHttpServer()).get('/api/auth/get-session');

  describe('GET /users/search', () => {
    const key = randomUUID().replaceAll('-', '');
    const search = () => request(app.getHttpServer()).get('/users/search');
    let cookie: string;
    const authenticated = () => search().set('Cookie', cookie);
    const names = ["O'Neil " + key + '% _ \\end', key + '% X \\end', key + '% _ end'];
    const profiles = Array.from({ length: 22 }, (_, index) => ({
      id: randomUUID(),
      username: 'group' + key + String(index).padStart(2, '0'),
      name: names[index] ?? 'Member ' + key + 'X X end',
      image: index === 0 ? 'https://example.com/avatar.png' : null,
    }));

    beforeAll(async () => {
      const response = await post('sign-up/email').send({ ...registration(), name: 'Caller ' + key }).expect(200);
      cookie = sessionCookie(response.headers);
      await app.get(PrismaService).user.createMany({
        data: profiles.map(profile => ({ ...profile, email: profile.id + '@example.com' })).reverse(),
      });
    });

    it('matches partial usernames regardless of case and returns only public fields', async () => {
      await authenticated().query({ q: '  OUP' + key.toUpperCase() + '01  ' }).expect(200, [profiles[1]]);
    });

    it('matches partial display names including apostrophes', async () => {
      await authenticated().query({ q: "'nEiL " + key }).expect(200, [profiles[0]]);
    });

    it('excludes the caller even when their display name matches', async () => {
      await authenticated().query({ q: 'Caller ' + key }).expect(200, []);
    });

    it('orders by username before limiting to 20 profiles', async () => {
      await authenticated().query({ q: key }).expect(200, profiles.slice(0, 20));
    });

    it.each(['%', '% _', '% _ \\', '% _ \\end'])('matches literal %s', async (suffix) => {
      const expected = profiles.filter(profile => profile.name.includes(key + suffix));
      await authenticated().query({ q: key + suffix }).expect(200, expected);
    });

    it.each(['😀界', key + '😀'.repeat(80 - key.length)])('accepts Unicode boundaries with no matches for %s', async (q) => {
      await authenticated().query({ q }).expect(200, []);
    });

    it.each([
      {}, { q: '' }, { q: '  ' }, { q: ' 😀 ' }, { q: '😀'.repeat(81) },
      { q: ['ab', 'cd'] }, { q: 'ab', userId: 'other' }, { q: 'ab\0' },
    ])('rejects invalid queries %j', async (query) => {
      await authenticated().query(query).expect(400);
    });

    it('rejects anonymous, invalid and revoked sessions', async () => {
      await search().query({ q: key }).expect(401);
      await search().set('Cookie', 'better-auth.session_token=invalid').query({ q: key }).expect(401);
      const response = await post('sign-up/email').send(registration()).expect(200);
      const revoked = sessionCookie(response.headers);
      await post('sign-out').set('Cookie', revoked).expect(200);
      await search().set('Cookie', revoked).query({ q: key }).expect(401);
    });
  });

  describe('GET /users/me', () => {
    const getMe = () => request(app.getHttpServer()).get('/users/me');

    it('returns only profile fields for the authenticated account, regardless of query parameters', async () => {
      const first = registration();
      const second = { ...registration(), name: 'Different User', image: 'https://example.com/avatar.png' };
      const firstResponse = await post('sign-up/email').send(first).expect(200);
      const secondResponse = await post('sign-up/email').send(second).expect(200);
      const firstId: string = firstResponse.body.user.id;
      const secondId: string = secondResponse.body.user.id;
      expect(firstId).not.toBe(secondId);

      await getMe().set('Cookie', sessionCookie(firstResponse.headers))
        .query({ userId: secondId })
        .expect(200, {
          id: firstId,
          name: first.name.trim(),
          username: first.username.trim().toLowerCase(),
          image: null,
        });

      await getMe().set('Cookie', sessionCookie(secondResponse.headers))
        .query({ userId: firstId })
        .expect(200, {
          id: secondId,
          name: second.name,
          username: second.username.trim().toLowerCase(),
          image: second.image,
        });
    });

    it('rejects unauthenticated requests and invalid session cookies', async () => {
      await getMe().expect(401);
      await getMe().set('Cookie', 'better-auth.session_token=invalid').expect(401);
    });

    it('rejects a previously valid cookie after logout', async () => {
      const response = await post('sign-up/email').send(registration()).expect(200);
      const cookie = sessionCookie(response.headers);
      await getMe().set('Cookie', cookie).expect(200);
      await post('sign-out').set('Cookie', cookie).expect(200);
      await getMe().set('Cookie', cookie).expect(401);
    });
  });

  describe('GET /users/:id', () => {
    const getProfile = (id: string) => request(app.getHttpServer()).get(`/users/${id}`);

    it('returns exactly the public profile fields for the requested account', async () => {
      const caller = await post('sign-up/email').send(registration()).expect(200);
      const target = { ...registration(), name: 'Public Profile', image: 'https://example.com/profile.png' };
      const created = await post('sign-up/email').send(target).expect(200);
      const id: string = created.body.user.id;
      await getProfile(id).set('Cookie', sessionCookie(caller.headers)).expect(200, {
        id,
        name: target.name,
        username: target.username.trim().toLowerCase(),
        image: target.image,
      });
      await request(app.getHttpServer()).get('/users').set('Cookie', sessionCookie(caller.headers)).expect(404);
    });

    it('rejects malformed IDs and returns 404 for a missing valid ID', async () => {
      const caller = await post('sign-up/email').send(registration()).expect(200);
      const cookie = sessionCookie(caller.headers);
      await getProfile('invalid-id').set('Cookie', cookie).expect(400);
      await getProfile(randomUUID()).set('Cookie', cookie).expect(404);
    });

    it('rejects anonymous, forged and revoked sessions', async () => {
      const signedIn = await post('sign-up/email').send(registration()).expect(200);
      const id: string = signedIn.body.user.id;
      const cookie = sessionCookie(signedIn.headers);
      await getProfile(id).expect(401);
      await getProfile(id).set('Cookie', 'better-auth.session_token=invalid').expect(401);
      await post('sign-out').set('Cookie', cookie).expect(200);
      await getProfile(id).set('Cookie', cookie).expect(401);
    });
  });

  describe('PATCH /users/me', () => {
    const patchMe = () => request(app.getHttpServer()).patch('/users/me');
    const getMe = (cookie: string) => request(app.getHttpServer()).get('/users/me').set('Cookie', cookie);
    let profile: { id: string; name: string; username: string; image: string | null };
    let cookie: string;

    beforeAll(async () => {
      const response = await post('sign-up/email').send(registration()).expect(200);
      cookie = sessionCookie(response.headers);
      const { id, name, username, image } = response.body.user;
      profile = { id, name, username, image };
    });

    const authenticatedPatch = () => patchMe().set('Origin', origin).set('Cookie', cookie);

    it('trims and persists the name, returns only profile fields, and refreshes session reads', async () => {
      const name = 'Updated Name';
      await authenticatedPatch().send({ name: `  ${name}  ` }).expect(200, { ...profile, name });
      await getMe(cookie).expect(200, { ...profile, name });
      await getSession().set('Cookie', cookie).expect(200)
        .expect(({ body }) => expect(body.user.name).toBe(name));
    });

    it('accepts 80 characters after trimming and rejects 81', async () => {
      const name = 'x'.repeat(80);
      await authenticatedPatch().send({ name: ` ${name} ` }).expect(200, { ...profile, name });
      await authenticatedPatch().send({ name: 'x'.repeat(81) }).expect(400);
      await getMe(cookie).expect(200, { ...profile, name });
    });

    it.each([{}, { name: '' }, { name: '   ' }, { name: 42 }, { name: null }, { name: ['Jamie'] }])(
      'rejects invalid names in %j',
      async (body) => {
        await authenticatedPatch().send(body).expect(400);
      },
    );

    it.each(['id', 'email', 'username', 'image', 'password', 'extra'])(
      'rejects the forbidden field %s',
      async (field) => {
        await authenticatedPatch().send({ name: 'Ignored', [field]: 'forbidden' }).expect(400);
      },
    );

    it('rejects empty, malformed, non-object, and non-JSON bodies', async () => {
      await authenticatedPatch().type('json').expect(400);
      await authenticatedPatch().type('json').send('{"name":').expect(400);
      await authenticatedPatch().type('json').send('["Jamie"]').expect(400);
      await authenticatedPatch().type('form').send({ name: 'Jamie' }).expect(415);
    });

    it('rejects anonymous, invalid, and revoked sessions', async () => {
      await patchMe().set('Origin', origin).send({ name: 'Ignored' }).expect(401);
      await patchMe().set('Origin', origin).set('Cookie', 'better-auth.session_token=invalid')
        .send({ name: 'Ignored' }).expect(401);

      const response = await post('sign-up/email').send(registration()).expect(200);
      const revoked = sessionCookie(response.headers);
      await post('sign-out').set('Cookie', revoked).expect(200);
      await patchMe().set('Origin', origin).set('Cookie', revoked).send({ name: 'Ignored' }).expect(401);
    });

    it('rejects foreign, null, and missing origins even with a valid cookie', async () => {
      const before = (await getMe(cookie).expect(200)).body;
      for (const foreign of ['https://example.com', 'null']) {
        await patchMe().set('Cookie', cookie).set('Origin', foreign).send({ name: 'Ignored' }).expect(403);
      }
      await patchMe().set('Cookie', cookie).send({ name: 'Ignored' }).expect(403);
      await getMe(cookie).expect(200, before);
    });

    it('rejects a target ID in the body and ignores a target ID in the query', async () => {
      const response = await post('sign-up/email').send(registration()).expect(200);
      const otherCookie = sessionCookie(response.headers);
      const { id, name, username, image } = response.body.user;
      await authenticatedPatch().send({ id, name: 'Ignored' }).expect(400);
      await authenticatedPatch().query({ userId: id }).send({ name: 'Own Profile' })
        .expect(200, { ...profile, name: 'Own Profile' });
      await getMe(otherCookie).expect(200, { id, name, username, image });
    });

    it('blocks the alternative Better Auth profile update endpoint', async () => {
      const before = (await getMe(cookie).expect(200)).body;
      await post('update-user').set('Cookie', cookie)
        .send({ name: '', username: 'unvalidated', image: 'https://example.com/avatar.png' }).expect(404);
      await post('update-user/').set('Cookie', cookie).send({ name: 'Ignored' }).expect(404);
      await getMe(cookie).expect(200, before);
    });
  });

  it('registers a user, normalizes their name and username, and issues a session', async () => {
    const user = registration();
    const response = await post('sign-up/email').send(user).expect(200);
    expect(response.body.user).toMatchObject({
      name: user.name.trim(),
      username: user.username.trim().toLowerCase(),
    });
    await getSession().set('Cookie', sessionCookie(response.headers))
      .expect(200)
      .expect(({ body }) => expect(body.user.id).toBe(response.body.user.id));
  });

  it('rejects a blank display name', async () => {
    await post('sign-up/email').send({ ...registration(), name: '   ' })
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('DISPLAY_NAME_REQUIRED'));
  });

  it('rejects characters outside the username format', async () => {
    await post('sign-up/email').send({ ...registration(), username: 'not-valid!' })
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('INVALID_USERNAME'));
  });

  it('rejects passwords shorter than 12 characters on registration', async () => {
    await post('sign-up/email').send({ ...registration(), password: '12345678901' })
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('PASSWORD_TOO_SHORT'));
  });

  it('rejects duplicate email addresses', async () => {
    const user = registration();
    await post('sign-up/email').send(user).expect(200);
    await post('sign-up/email').send({ ...registration(), email: user.email })
      .expect(422)
      .expect(({ body }) => expect(body.code).toBe('USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'));
  });

  it('rejects a duplicate username after normalization, even for a different email', async () => {
    const user = registration();
    await post('sign-up/email').send(user).expect(200);
    await post('sign-up/email').send({ ...registration(), username: user.username.trim().toLowerCase() })
      .expect(409)
      .expect(({ body }) => expect(body.code).toBe('USERNAME_TAKEN'));
  });

  it('signs in with the correct password and rejects an incorrect password', async () => {
    const { email, password } = registration();
    await post('sign-up/email').send({ ...registration(), email, password }).expect(200);
    await post('sign-in/email').send({ email, password: randomUUID() })
      .expect(401)
      .expect(({ body }) => expect(body.code).toBe('INVALID_EMAIL_OR_PASSWORD'));
    const response = await post('sign-in/email').send({ email, password }).expect(200);
    await getSession().set('Cookie', sessionCookie(response.headers))
      .expect(200)
      .expect(({ body }) => expect(body.user.email).toBe(email));
  });

  it('still signs in an existing account with a shorter password', async () => {
    const prisma = app.get(PrismaService);
    const { email, username } = registration();
    const id = randomUUID();
    const password = 'old-pass';
    await prisma.user.create({
      data: {
        id,
        name: 'Existing PChat User',
        username: username.trim().toLowerCase(),
        email,
        accounts: {
          create: {
            id: randomUUID(),
            accountId: id,
            providerId: 'credential',
            password: await hashPassword(password),
          },
        },
      },
    });
    await post('sign-in/email').send({ email, password }).expect(200);
  });

  it('returns no session for an anonymous or forged cookie', async () => {
    await getSession().expect(200).expect('null');
    const response = await post('sign-up/email').send(registration()).expect(200);
    const cookie = sessionCookie(response.headers);
    const separator = cookie.indexOf('=') + 1;
    const forged = cookie.slice(0, separator) + (cookie[separator] === 'a' ? 'b' : 'a') + cookie.slice(separator + 1);
    await getSession().set('Cookie', forged).expect(200).expect('null');
  });

  it('revokes the session on logout and rejects replay of the original cookie', async () => {
    const response = await post('sign-up/email').send(registration()).expect(200);
    const cookie = sessionCookie(response.headers);
    await getSession().set('Cookie', cookie).expect(200)
      .expect(({ body }) => expect(body.session).toBeDefined());
    await post('sign-out').set('Cookie', cookie).expect(200);
    await getSession().expect(200).expect('null');
    await getSession().set('Cookie', cookie).expect(200).expect('null');
  });
});
