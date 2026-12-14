import {
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { Prisma } from '../generated/client';
import { PrismaService } from '../prisma/prisma.service';

import type { UpdateProfileDto } from './update-profile.dto';

const profileFields = { id: true, name: true, username: true, image: true } as const;

@Injectable()
export class UsersService {
    constructor(private readonly prisma: PrismaService) {}

    async findMe(userId: string) {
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
