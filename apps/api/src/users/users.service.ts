import {
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { Prisma } from '../generated/client';
import { PrismaService } from '../prisma/prisma.service';

import type { SearchUsersDto } from './search-users.dto';
import type { UpdateProfileDto } from './update-profile.dto';

const profileFields = { id: true, name: true, username: true, image: true } as const;

@Injectable()
export class UsersService {
    constructor(private readonly prisma: PrismaService) {}

    async searchUsers(userId: string, { q }: SearchUsersDto) {
        // PostgreSQL ILIKE uses backslash to escape pattern characters.
        const contains = q.replace(/[\\%_]/g, '\\$&');
        const match = { contains, mode: 'insensitive' } as const;

        return this.prisma.user.findMany({
            where: {
                id: { not: userId },
                OR: [{ username: match }, { name: match }],
            },
            orderBy: { username: 'asc' },
            take: 20,
            select: profileFields,
        });
    }

    findMe(userId: string) {
        return this.findPublicProfile(userId);
    }

    async findPublicProfile(userId: string) {
        const user = await this.prisma.user.findUnique({
            where: {
                id: userId,
            },
            select: profileFields,
        });

        if (!user) {
            throw new NotFoundException('User not found');
        }

        return user;
    }

    async updateMe(userId: string, profile: UpdateProfileDto) {
        try {
            return await this.prisma.user.update({
                where: { id: userId },
                data: { name: profile.name },
                select: profileFields,
            });
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new NotFoundException('User not found');
            }
            throw error;
        }
    }
}
