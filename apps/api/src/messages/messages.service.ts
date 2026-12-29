import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { ConversationsService } from '../conversations/conversations.service';
import { Prisma } from '../generated/client';
import { PrismaService } from '../prisma/prisma.service';
import type { SendMessageDto } from './message.dto';

const messageFields = {
  id: true,
  conversationId: true,
  senderId: true,
  content: true,
  createdAt: true,
} satisfies Prisma.MessageSelect;

const pageSize = 30;

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: ConversationsService,
  ) {}

  async send(senderId: string, conversationId: string, { content, clientMessageId }: SendMessageDto) {
    try {
      return await this.prisma.$transaction(async (db) => {
        await this.conversations.findOne(senderId, conversationId, db);
        const key = { conversationId, senderId, clientMessageId };

        // PostgreSQL resolves concurrent retries using the unique key without aborting the transaction.
        const [created] = await db.message.createManyAndReturn({
          data: { ...key, content },
          skipDuplicates: true,
          select: messageFields,
        });

        if (created) {
          // The condition is rechecked after concurrent row updates. Older sends cannot rewind activity.
          await db.conversation.updateMany({
            where: { id: conversationId, updatedAt: { lt: created.createdAt } },
            data: { updatedAt: created.createdAt },
          });
          return { created: true, message: created };
        }

        // This statement sees the winning insert after it commits at Read Committed.
        const existing = await db.message.findUniqueOrThrow({
          where: { conversationId_senderId_clientMessageId: key },
          select: messageFields,
        });
        if (existing.content !== content) {
          throw new ConflictException('This clientMessageId already belongs to different content.');
        }
        return { created: false, message: existing };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2003' || error.code === 'P2025')) {
        throw new NotFoundException('Conversation or message no longer exists.');
      }
      throw error;
    }
  }

  history(callerId: string, conversationId: string, before?: string) {
    return this.prisma.$transaction(async (db) => {
      await this.conversations.findOne(callerId, conversationId, db);
      let earlier: Prisma.MessageWhereInput = {};

      if (before) {
        const cursor = await db.message.findUnique({
          where: { id: before, conversationId },
          select: { id: true, createdAt: true },
        });
        if (!cursor) throw new BadRequestException('Invalid conversation message cursor.');

        earlier = {
          OR: [
            { createdAt: { lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, id: { lt: cursor.id } },
          ],
        };
      }

      const rows = await db.message.findMany({
        where: { conversationId, ...earlier },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: pageSize + 1,
        select: messageFields,
      });
      const messages = rows.slice(0, pageSize).reverse();
      return {
        messages,
        nextCursor: rows.length > pageSize ? messages[0].id : null,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }
}
