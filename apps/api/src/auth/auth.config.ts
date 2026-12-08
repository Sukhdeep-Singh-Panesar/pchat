import 'dotenv/config';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import type { PrismaService } from '../prisma/prisma.service';

export function createAuth(prisma: PrismaService) {
    return betterAuth({
        appName: 'PChat',
        baseURL: process.env.BETTER_AUTH_URL,
        secret: process.env.BETTER_AUTH_SECRET,
        trustedOrigins: [
            process.env.FRONTEND_URL!,
        ],
        database: prismaAdapter(prisma, {
            provider: 'postgresql',
        }),
        emailAndPassword: {
            enabled: true,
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