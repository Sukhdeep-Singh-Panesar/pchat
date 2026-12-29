import { BadRequestException } from '@nestjs/common';
import { isCuid, isUserId } from '../common/user-id';

export interface DirectConversationDto {
  userId: string;
}

export function parseDirectConversation(body: unknown): DirectConversationDto {
  if (
    !body || typeof body !== 'object' || Array.isArray(body) ||
    Object.keys(body).length !== 1 || !Object.hasOwn(body, 'userId') ||
    !('userId' in body) || typeof body.userId !== 'string' || !isUserId(body.userId)
  ) {
    throw new BadRequestException('Provide exactly one valid userId.');
  }
  return { userId: body.userId };
}

export function parseConversationId(id: string) {
  if (!isCuid(id)) throw new BadRequestException('Invalid conversation ID.');
  return id;
}
