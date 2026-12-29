import { BadRequestException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import type { UserSession } from '@thallesp/nestjs-better-auth';

import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController', () => {
  it('passes the verified session user ID to the service', async () => {
    const profile = { id: 'user-1', name: 'Jamie', username: 'jamie', image: null };
    const findMe = jest.fn<UsersService['findMe']>().mockResolvedValue(profile);
    const module = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: { findMe } }],
    }).compile();
    const now = new Date();
    const session: UserSession = {
      user: {
        id: profile.id,
        name: profile.name,
        email: 'jamie@example.com',
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
      },
      session: {
        id: 'session-1',
        userId: profile.id,
        token: 'test-token',
        expiresAt: now,
        createdAt: now,
        updatedAt: now,
      },
    };

    await expect(module.get(UsersController).findMe(session)).resolves.toEqual(profile);
    expect(findMe).toHaveBeenCalledWith(profile.id);
  });

  it('validates the target ID before calling the service', async () => {
    const findPublicProfile = jest.fn<UsersService['findPublicProfile']>();
    const module = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: { findPublicProfile } }],
    }).compile();
    const controller = module.get(UsersController);

    expect(() => controller.findPublicProfile('invalid')).toThrow(BadRequestException);
    expect(findPublicProfile).not.toHaveBeenCalled();

    for (const id of ['Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op56', 'c' + 'a'.repeat(24), '12345678-abcd-abcd-abcd-123456789abc']) {
      const profile = { id, name: 'Jamie', username: 'jamie', image: null };
      findPublicProfile.mockResolvedValueOnce(profile);
      await expect(controller.findPublicProfile(id)).resolves.toEqual(profile);
      expect(findPublicProfile).toHaveBeenLastCalledWith(id);
    }
  });
});
