import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { isUserId } from '../common/user-id';
import type { DirectConversationDto } from './conversation.dto';

const select = {
  id: true, createdAt: true, updatedAt: true, directKey: true,
  members: {
    select: { user: { select: { id: true, name: true, username: true, image: true } } },
  },
  messages: {
    take: 1,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { senderId: true, content: true, createdAt: true },
  },
} satisfies Prisma.ConversationSelect;

type DirectRow = Prisma.ConversationGetPayload<{ select: typeof select }>;

function pairKey(first: string, second: string) {
  return [first, second].sort().join(':');
}

function publicConversation(row: DirectRow, caller: string, target?: string) {
  const { id, createdAt, updatedAt, members, directKey, messages } = row;
  if (members.length !== 2 || !members.some(({ user }) => user.id === caller)) return null;
  const participant = members.find(({ user }) => user.id !== caller)?.user;
  if (!participant || (target !== undefined && participant.id !== target) ||
      !isUserId(caller) || !isUserId(participant.id) ||
      directKey !== pairKey(caller, participant.id)) return null;
  const latestMessage = messages[0];
  return {
    id,
    createdAt,
    updatedAt,
    participant,
    latestMessage: latestMessage
      ? { senderId: latestMessage.senderId, content: latestMessage.content, createdAt: latestMessage.createdAt }
      : null,
  };
}

function isPairConflict(error: Prisma.PrismaClientKnownRequestError) {
  if (error.code !== 'P2002') return false;
  // Prisma's PostgreSQL driver adapter reports the constraint under cause.
  const adapter = error.meta?.driverAdapterError as {
    cause?: { constraint?: { fields?: string[]; index?: string } };
  } | undefined;
  if (adapter?.cause?.constraint?.index === 'Conversation_directKey_key') return true;
  const fields = error.meta?.target ?? adapter?.cause?.constraint?.fields;
  return Array.isArray(fields) && fields.length === 1 && fields[0] === 'directKey';
}

@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  async direct(caller: string, { userId }: DirectConversationDto) {
    if (caller === userId || !isUserId(caller) || !isUserId(userId)) {
      throw new BadRequestException('Two distinct valid participants are required.');
    }
    const directKey = pairKey(caller, userId);
    const lookup = () => this.prisma.conversation.findUnique({ where: { directKey }, select });
    let row = await lookup();
    let created = false;
    if (!row) {
      try {
        // The membership foreign keys check both users in the same atomic write.
        row = await this.prisma.conversation.create({
          data: { directKey, members: { create: [{ userId: caller }, { userId }] } },
          select,
        });
        created = true;
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
        if (error.code === 'P2003') throw new NotFoundException('Participant not found.');
        if (!isPairConflict(error)) throw error;
        // The failed nested write has rolled back. Read the winner in a fresh query.
        row = await lookup();
      }
    }
    const conversation = row && publicConversation(row, caller, userId);
    if (!conversation) {
      // A deleted user can leave an incomplete conversation with the old key.
      const target = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
      if (!target) throw new NotFoundException('Participant not found.');
      throw new ConflictException('Direct conversation unavailable.');
    }
    return { created, conversation };
  }

  async list(caller: string) {
    const rows = await this.prisma.conversation.findMany({
      where: { members: { some: { userId: caller } } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      take: 50,
      // A third member is enough to disqualify a malformed direct conversation.
      select: { ...select, members: { ...select.members, take: 3 } },
    });
    return rows.map(row => publicConversation(row, caller)).filter(item => item !== null);
  }

  async findOne(caller: string, id: string, db: Pick<Prisma.TransactionClient, 'conversation'> = this.prisma) {
    const row = await db.conversation.findUnique({ where: { id }, select });
    if (!row) throw new NotFoundException();
    if (!row.members.some(({ user }) => user.id === caller)) throw new ForbiddenException();
    const conversation = publicConversation(row, caller);
    if (!conversation) throw new ConflictException('Direct conversation unavailable.');
    return conversation;
  }
}
