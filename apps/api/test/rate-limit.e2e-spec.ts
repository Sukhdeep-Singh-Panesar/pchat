
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { nextTestIp } from './test-ip';

const origin = 'http://localhost:3200';

describe('API rate limiting', () => {
    let app: INestApplication<App>;

    const http = () => request(app.getHttpServer());

    async function register() {
        const username = 'rate_' + randomUUID().replaceAll('-', '');

        const response = await http()
            .post('/api/auth/sign-up/email')
            .set('Origin', origin)
            .set('X-Forwarded-For', nextTestIp())
            .send({
                name: 'Rate Limit Test',
                username,
                email: `${username}@example.com`,
                password: randomUUID(),
            })
            .expect(200);

        const cookies: unknown = response.headers['set-cookie'];

        if (!Array.isArray(cookies)) {
            throw new Error('Expected cookies');
        }

        const cookie: string | undefined = cookies
            .find((value: string) =>
                value.startsWith('better-auth.session_token=')
            )?.split(';', 1)[0];

        if (!cookie) {
            throw new Error('Expected session cookie');
        }

        const id: string = response.body.user.id;

        return { cookie, id };
    }

    beforeAll(async () => {
        const module = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = module.createNestApplication({
            bodyParser: false,
        });

        app.getHttpAdapter().getInstance()
            .set('trust proxy', 'loopback');

        await app.init();
    });

    afterAll(async () => {
        await app?.close();
    });

    it('enforces the global rate limit', async () => {
        const ip = nextTestIp();

        for (let i = 0; i < 120; i++) {
            await http()
                .get('/health')
                .set('X-Forwarded-For', ip)
                .expect(200);
        }

        await http()
            .get('/health')
            .set('X-Forwarded-For', ip)
            .expect(429);

        await http()
            .get('/health')
            .set('X-Forwarded-For', nextTestIp())
            .expect(200);
    });

    it('limits registration attempts per IP', async () => {
        const ip = nextTestIp();

        const signUp = (address: string) => {
            const username = 'rate_' + randomUUID().replaceAll('-', '');

            return http()
                .post('/api/auth/sign-up/email')
                .set('Origin', origin)
                .set('X-Forwarded-For', address)
                .send({
                    name: 'Rate Limit Test',
                    username,
                    email: `${username}@example.com`,
                    password: randomUUID(),
                });
        };

        for (let i = 0; i < 5; i++) {
            await signUp(ip).expect(200);
        }

        await signUp(ip).expect(429);
        await signUp(nextTestIp()).expect(200);
    });

    it('limits login attempts per IP', async () => {
        const ip = nextTestIp();
        const email = `${randomUUID()}@example.com`;

        const login = (address: string) =>
            http()
                .post('/api/auth/sign-in/email')
                .set('Origin', origin)
                .set('X-Forwarded-For', address)
                .send({
                    email,
                    password: randomUUID(),
                });

        for (let i = 0; i < 5; i++) {
            await login(ip).expect(401);
        }

        await login(ip).expect(429);
        await login(nextTestIp()).expect(401);
    });

    it('limits user search requests per IP', async () => {
        const actor = await register();
        const ip = nextTestIp();

        const search = (address: string) =>
            http()
                .get('/users/search')
                .query({ q: 'Test' })
                .set('Cookie', actor.cookie)
                .set('X-Forwarded-For', address);

        for (let i = 0; i < 30; i++) {
            await search(ip).expect(200);
        }

        await search(ip).expect(429);
        await search(nextTestIp()).expect(200);
    });

    it('limits direct conversation requests per IP', async () => {
        const first = await register();
        const second = await register();
        const ip = nextTestIp();

        const direct = (address: string) =>
            http()
                .post('/conversations/direct')
                .set('Origin', origin)
                .set('Cookie', first.cookie)
                .set('X-Forwarded-For', address)
                .send({ userId: second.id });

        await direct(ip).expect(201);

        for (let i = 1; i < 20; i++) {
            await direct(ip).expect(200);
        }

        await direct(ip).expect(429);
        await direct(nextTestIp()).expect(200);
    });

    it('limits message requests per IP', async () => {
        const first = await register();
        const second = await register();
        const ip = nextTestIp();

        const conversation = await http()
            .post('/conversations/direct')
            .set('Origin', origin)
            .set('Cookie', first.cookie)
            .set('X-Forwarded-For', nextTestIp())
            .send({ userId: second.id })
            .expect(201);

        const send = (address: string) =>
            http()
                .post(`/conversations/${conversation.body.id}/messages`)
                .set('Origin', origin)
                .set('Cookie', first.cookie)
                .set('X-Forwarded-For', address)
                .send({
                    content: 'Rate limit test',
                    clientMessageId: randomUUID(),
                });

        for (let i = 0; i < 60; i++) {
            await send(ip).expect(201);
        }

        await send(ip).expect(429);
        await send(nextTestIp()).expect(201);
    });
});
