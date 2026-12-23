import { BadRequestException } from '@nestjs/common';

export interface DirectConversationDto {
  userId: string;
}

const cuid = /^c[a-z0-9]{24}$/;
const authId = /^[A-Za-z0-9]{32}$/;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function isUserId(id: string) {
  return authId.test(id) || cuid.test(id) || uuid.test(id);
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
  if (!cuid.test(id)) throw new BadRequestException('Invalid conversation ID.');
  return id;
}
