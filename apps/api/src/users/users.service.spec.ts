import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { jest } from '@jest/globals';

import { Prisma } from '../generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const findUnique = jest.fn<() => Promise<{ id: string; name: string; username: string; image: string | null } | null>>();
  const findMany = jest.fn<UsersService['searchUsers']>();
  const update = jest.fn<UsersService['updateMe']>();
  let service: UsersService;

  beforeEach(async () => {
    findUnique.mockReset();
    findMany.mockReset();
    update.mockReset();
    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: { user: { findUnique, findMany, update } } },
      ],
    }).compile();
    service = module.get(UsersService);
  });

  it('escapes ILIKE metacharacters and restricts discovery to public profiles of other users', async () => {
    findMany.mockResolvedValue([]);
    const match = { contains: 'a\\%\\_\\\\', mode: 'insensitive' };
    await expect(service.searchUsers('caller', { q: 'a%_\\' })).resolves.toEqual([]);
    expect(findMany).toHaveBeenCalledWith({
      where: { id: { not: 'caller' }, OR: [{ username: match }, { name: match }] },
      select: { id: true, name: true, username: true, image: true },
      orderBy: { username: 'asc' },
      take: 20,
    });
  });

  it.each(['findMe', 'findPublicProfile'] as const)('%s selects only public profile fields', async (method) => {
    const profile = { id: 'user-1', name: 'Jamie', username: 'jamie', image: null };
    findUnique.mockResolvedValue(profile);

    await expect(service[method](profile.id)).resolves.toEqual(profile);
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: profile.id },
      select: { id: true, name: true, username: true, image: true },
    });
  });

  it.each(['findMe', 'findPublicProfile'] as const)('%s throws a 404 for missing users', async (method) => {
    findUnique.mockResolvedValue(null);
    await expect(service[method]('missing-user')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('updates only the display name and selects only profile fields', async () => {
    const profile = { id: 'user-1', name: 'New Name', username: 'jamie', image: null };
    update.mockResolvedValue(profile);
    await expect(service.updateMe(profile.id, { name: profile.name })).resolves.toEqual(profile);
    expect(update).toHaveBeenCalledWith({
      where: { id: profile.id },
      data: { name: profile.name },
      select: { id: true, name: true, username: true, image: true },
    });
  });

  it('maps a missing update target to 404', async () => {
    update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Record not found', {
      code: 'P2025', clientVersion: 'test',
    }));
    await expect(service.updateMe('missing-user', { name: 'New Name' }))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('propagates unexpected database errors', async () => {
    const error = new Error('Database unavailable');
    update.mockRejectedValue(error);
    await expect(service.updateMe('user-1', { name: 'New Name' })).rejects.toBe(error);
  });
});
