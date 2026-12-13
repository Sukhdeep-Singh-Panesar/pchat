import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { hashPassword } from 'better-auth/crypto';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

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
    .post(`/api/auth/${path}`).set('Origin', origin);
  const getSession = () => request(app.getHttpServer()).get('/api/auth/get-session');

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
