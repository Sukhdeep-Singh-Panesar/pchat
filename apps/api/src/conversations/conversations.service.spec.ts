import { ConflictException, ForbiddenException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { Prisma } from '../generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationsService } from './conversations.service';

const caller = 'Z'.repeat(32);
const userId = 'a'.repeat(32);
const row = {
  id: 'c' + '0'.repeat(24), directKey: caller + ':' + userId,
  createdAt: new Date(), updatedAt: new Date(),
  members: [caller, userId].map(id => ({ user: { id, name: 'Test', username: id, image: null } })),
  messages: [],
};

function duplicate(index: string) {
  return new Prisma.PrismaClientKnownRequestError('Duplicate', {
    code: 'P2002', clientVersion: 'test',
    meta: { driverAdapterError: { cause: { constraint: { index } } } },
  });
}

describe('ConversationsService', () => {
  const findUnique = jest.fn<() => Promise<typeof row | null>>();
  const create = jest.fn<() => Promise<typeof row>>();
  let service: ConversationsService;

  beforeEach(async () => {
    findUnique.mockReset();
    create.mockReset();
    const module = await Test.createTestingModule({
      providers: [
        ConversationsService,
        {
          provide: PrismaService,
          useValue: {
            conversation: { findUnique, create },
            user: { findUnique: async () => ({ id: userId }) },
          },
        },
      ],
    }).compile();
    service = module.get(ConversationsService);
  });

  it('looks up the canonical pair again after losing the unique index race', async () => {
    findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(row);
    create.mockRejectedValue(duplicate('Conversation_directKey_key'));
    await expect(service.direct(caller, { userId })).resolves.toMatchObject({
      created: false, conversation: { participant: row.members[1].user },
    });
    expect(findUnique).toHaveBeenCalledTimes(2);
    expect(findUnique).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { directKey: row.directKey },
    }));
  });

  it('fails closed if the winner lacks the requested member', async () => {
    findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      ...row, members: [row.members[0], row.members[0]],
    });
    create.mockRejectedValue(duplicate('Conversation_directKey_key'));
    await expect(service.direct(caller, { userId })).rejects.toThrow(ConflictException);
  });

  it('does not treat a membership conflict as a successful pair race', async () => {
    const error = duplicate('ConversationMember_pkey');
    findUnique.mockResolvedValue(null);
    create.mockRejectedValue(error);
    await expect(service.direct(caller, { userId })).rejects.toBe(error);
    expect(findUnique).toHaveBeenCalledTimes(1);
  });

  it('denies nonmembers even when the key contains their ID', async () => {
    findUnique.mockResolvedValue({ ...row, members: [row.members[1]] });
    await expect(service.findOne(caller, row.id)).rejects.toThrow(ForbiddenException);
  });
});
