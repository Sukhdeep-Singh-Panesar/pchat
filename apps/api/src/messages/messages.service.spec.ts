import { jest } from '@jest/globals';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { ConversationsService } from '../conversations/conversations.service';
import { PrismaService } from '../prisma/prisma.service';
import { MessagesService } from './messages.service';

describe('MessagesService', () => {
  const senderId = 'sender';
  const conversationId = 'conversation';
  const dto = { content: 'Hello', clientMessageId: '12345678-1234-4234-8234-123456789abc' };
  const message = { id: 'message', senderId, conversationId, content: dto.content, createdAt: new Date() };
  const findOne = jest.fn<ConversationsService['findOne']>();
  const createManyAndReturn = jest.fn<() => Promise<typeof message[]>>();
  const findUniqueOrThrow = jest.fn<() => Promise<typeof message>>();
  const updateMany = jest.fn<() => Promise<{ count: number }>>();
  const db = { message: { createManyAndReturn, findUniqueOrThrow }, conversation: { updateMany } };
  const transaction = jest.fn(async (operation: (tx: typeof db) => Promise<unknown>) => operation(db));
  let service: MessagesService;

  beforeEach(async () => {
    jest.clearAllMocks();
    findOne.mockResolvedValue({
      id: conversationId, createdAt: new Date(), updatedAt: new Date(),
      participant: { id: 'other', username: 'other', name: 'Other', image: null },
      latestMessage: null,
    });
    createManyAndReturn.mockResolvedValue([message]);
    findUniqueOrThrow.mockResolvedValue(message);
    updateMany.mockResolvedValue({ count: 1 });
    const module = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: PrismaService, useValue: { $transaction: transaction } },
        { provide: ConversationsService, useValue: { findOne } },
      ],
    }).compile();
    service = module.get(MessagesService);
  });

  it('authorizes and writes inside one transaction, advancing activity conditionally', async () => {
    await expect(service.send(senderId, conversationId, dto)).resolves.toEqual({ created: true, message });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(findOne).toHaveBeenCalledWith(senderId, conversationId, db);
    expect(createManyAndReturn).toHaveBeenCalledWith({
      data: { senderId, conversationId, ...dto },
      skipDuplicates: true,
      select: { id: true, conversationId: true, senderId: true, content: true, createdAt: true },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: conversationId, updatedAt: { lt: message.createdAt } },
      data: { updatedAt: message.createdAt },
    });
  });

  it('returns a duplicate without touching activity and rejects different content', async () => {
    createManyAndReturn.mockResolvedValue([]);
    await expect(service.send(senderId, conversationId, dto)).resolves.toEqual({ created: false, message });
    await expect(service.send(senderId, conversationId, { ...dto, content: 'Different' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('never writes for a nonmember', async () => {
    findOne.mockRejectedValue(new ForbiddenException());
    await expect(service.send(senderId, conversationId, dto)).rejects.toBeInstanceOf(ForbiddenException);
    expect(createManyAndReturn).not.toHaveBeenCalled();
  });
});
