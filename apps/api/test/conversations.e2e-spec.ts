import { randomUUID } from 'node:crypto';

import { PrismaService } from '../src/prisma/prisma.service';

describe('Conversation database constraints', () => {
  const prisma = new PrismaService();
  let firstUserId: string;
  let secondUserId: string;
  let thirdUserId: string;

  const createConversation = () =>
    prisma.conversation.create({ data: { directKey: randomUUID() } });

  const addMember = (conversationId: string, userId: string) =>
    prisma.conversationMember.create({ data: { conversationId, userId } });

  beforeAll(async () => {
    await prisma.$connect();
    const suffix = randomUUID().replaceAll('-', '');
    const users = await Promise.all(
      ['first', 'second', 'third'].map((name) =>
        prisma.user.create({
          data: { name, username: `${name}_${suffix}`, email: `${name}_${suffix}@example.com` },
          select: { id: true },
        }),
      ),
    );
    [firstUserId, secondUserId, thirdUserId] = users.map(({ id }) => id);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates conversations and lets one user belong to multiple conversations', async () => {
    const first = await createConversation();
    const second = await createConversation();

    expect(first.id).toMatch(/^c[a-z0-9]+$/);
    expect(first.createdAt).toBeInstanceOf(Date);
    expect(first.updatedAt).toBeInstanceOf(Date);
    const membership = await addMember(first.id, firstUserId);
    expect(membership.joinedAt).toBeInstanceOf(Date);
    await addMember(first.id, secondUserId);
    await addMember(second.id, firstUserId);
    await addMember(second.id, thirdUserId);

    await expect(prisma.user.findUniqueOrThrow({
      where: { id: firstUserId },
      select: { conversationMemberships: { select: { conversationId: true } } },
    })).resolves.toEqual({
      conversationMemberships: expect.arrayContaining([
        { conversationId: first.id },
        { conversationId: second.id },
      ]),
    });
    await expect(prisma.conversationMember.count({ where: { conversationId: first.id } }))
      .resolves.toBe(2);
  });

  it('rejects duplicate direct keys and duplicate memberships', async () => {
    const conversation = await createConversation();
    await expect(prisma.conversation.create({ data: { directKey: conversation.directKey } }))
      .rejects.toMatchObject({ code: 'P2002' });
    await addMember(conversation.id, firstUserId);
    await expect(addMember(conversation.id, firstUserId))
      .rejects.toMatchObject({ code: 'P2002' });
  });

  it('requires both the referenced conversation and the referenced user to exist', async () => {
    const conversation = await createConversation();
    await expect(addMember(randomUUID(), firstUserId))
      .rejects.toMatchObject({ code: 'P2003' });
    await expect(addMember(conversation.id, randomUUID()))
      .rejects.toMatchObject({ code: 'P2003' });
  });

  it('cascades conversation deletion to its memberships and preserves other records', async () => {
    const removed = await createConversation();
    const retained = await createConversation();
    await addMember(removed.id, firstUserId);
    await addMember(removed.id, secondUserId);
    await addMember(retained.id, firstUserId);
    await addMember(retained.id, thirdUserId);

    await prisma.conversation.delete({ where: { id: removed.id } });

    await expect(prisma.conversationMember.count({ where: { conversationId: removed.id } }))
      .resolves.toBe(0);
    await expect(prisma.conversation.findUniqueOrThrow({
      where: { id: retained.id }, include: { _count: { select: { members: true } } },
    })).resolves.toMatchObject({ _count: { members: 2 } });
    await expect(prisma.user.count({ where: { id: { in: [firstUserId, secondUserId, thirdUserId] } } }))
      .resolves.toBe(3);
  });

  it('cascades user deletion to memberships across conversations and preserves other records', async () => {
    const suffix = randomUUID().replaceAll('-', '');
    const user = await prisma.user.create({
      data: { name: 'Temporary', username: `temporary_${suffix}`, email: `${suffix}@example.com` },
    });
    const first = await createConversation();
    const second = await createConversation();
    const unrelated = await createConversation();
    await addMember(first.id, user.id);
    await addMember(first.id, firstUserId);
    await addMember(second.id, user.id);
    await addMember(second.id, secondUserId);
    await addMember(unrelated.id, secondUserId);
    await addMember(unrelated.id, thirdUserId);

    await prisma.user.delete({ where: { id: user.id } });

    await expect(prisma.conversationMember.count({ where: { userId: user.id } }))
      .resolves.toBe(0);
    await expect(prisma.conversation.findMany({
      where: { id: { in: [first.id, second.id, unrelated.id] } },
      select: { id: true, members: { select: { userId: true } } },
    })).resolves.toEqual(expect.arrayContaining([
      { id: first.id, members: [{ userId: firstUserId }] },
      { id: second.id, members: [{ userId: secondUserId }] },
      { id: unrelated.id, members: expect.arrayContaining([
        { userId: secondUserId }, { userId: thirdUserId },
      ]) },
    ]));
    await expect(prisma.user.count({ where: { id: { in: [firstUserId, secondUserId, thirdUserId] } } }))
      .resolves.toBe(3);
  });
});
