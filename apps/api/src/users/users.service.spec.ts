import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { jest } from '@jest/globals';

import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const findUnique = jest.fn<() => Promise<{ id: string; name: string; username: string; image: string | null } | null>>();
  let service: UsersService;

  beforeEach(async () => {
    findUnique.mockReset();
    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: { user: { findUnique } } },
      ],
    }).compile();
    service = module.get(UsersService);
  });

  it('selects only the current user profile fields', async () => {
    const profile = { id: 'user-1', name: 'Jamie', username: 'jamie', image: null };
    findUnique.mockResolvedValue(profile);

    await expect(service.findMe(profile.id)).resolves.toEqual(profile);
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: profile.id },
      select: { id: true, name: true, username: true, image: true },
    });
  });

  it('throws a 404 exception when the user is missing', async () => {
    findUnique.mockResolvedValue(null);
    await expect(service.findMe('missing-user')).rejects.toBeInstanceOf(NotFoundException);
  });
});
