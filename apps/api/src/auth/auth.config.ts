import 'dotenv/config';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import type { PrismaService } from '../prisma/prisma.service';

export function createAuth(prisma: PrismaService) {
    const browserE2eRateLimitIsolation =
        process.env.PCHAT_E2E === '1' && process.env.NODE_ENV === 'test';

    return betterAuth({
        appName: 'PChat',
        baseURL: process.env.BETTER_AUTH_URL,
        secret: process.env.BETTER_AUTH_SECRET,
        trustedOrigins: [
            process.env.FRONTEND_URL!,
        ],
        disabledPaths: ['/update-user'],
        rateLimit: {
            // Browser E2E tests run many independent accounts through localhost.
            // Only the explicitly isolated PCHAT_E2E test server uses this branch;
            // dedicated API rate-limit tests exercise these exact production limits.
            enabled: !browserE2eRateLimitIsolation,
            window: 60,
            max: 120,
            customRules: {
                '/sign-in/email': {
                    window: 60,
                    max: 5,
                },
                '/sign-up/email': {
                    window: 60,
                    max: 5,
                },
            },
        },
        session: { cookieCache: { enabled: false } },
        advanced: {
            useSecureCookies: process.env.NODE_ENV === 'production',
            ipAddress: {
                // In production the loopback-only API is reached through Nginx,
                // which must overwrite X-Real-IP. Never trust a browser-supplied
                // forwarded header directly at the public listener.
                ipAddressHeaders: process.env.NODE_ENV === 'production'
                    ? ['x-real-ip']
                    : ['x-forwarded-for'],
            },
        },
        database: prismaAdapter(prisma, {
            provider: 'postgresql',
        }),
        emailAndPassword: {
            enabled: true,
            minPasswordLength: 12,
        },
        hooks: {
            before: createAuthMiddleware(async (ctx) => {
                if (ctx.path !== '/sign-up/email') return;

                const name = typeof ctx.body?.name === 'string' ? ctx.body.name.trim() : '';
                if (!name) {
                    throw new APIError('BAD_REQUEST', {
                        code: 'DISPLAY_NAME_REQUIRED',
                        message: 'Enter a display name.',
                    });
                }

                const username = typeof ctx.body?.username === 'string' ? ctx.body.username.trim() : '';
                if (!/^[A-Za-z0-9_]+$/.test(username)) {
                    throw new APIError('BAD_REQUEST', {
                        code: 'INVALID_USERNAME',
                        message: 'Use letters, numbers, or underscores for your username.',
                    });
                }

                const normalizedUsername = username.toLowerCase();
                // The unique index also handles concurrent registrations.
                const existingUser = await prisma.user.findUnique({
                    where: { username: normalizedUsername },
                    select: { id: true },
                });
                if (existingUser) {
                    throw new APIError('CONFLICT', {
                        code: 'USERNAME_TAKEN',
                        message: 'This username is taken. Choose another one.',
                    });
                }

                return { context: { body: { ...ctx.body, name, username: normalizedUsername } } };
            }),
        },
        user: {
            additionalFields: {
                username: {
                    type: 'string',
                    required: true,
                    input: true,
                },
            },
        },
    });
}
