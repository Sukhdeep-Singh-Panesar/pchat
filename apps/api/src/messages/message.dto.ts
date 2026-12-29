import { BadRequestException } from '@nestjs/common';
import { isCuid } from '../common/user-id';

export interface SendMessageDto {
  content: string;
  clientMessageId: string;
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function parseSendMessage(body: unknown): SendMessageDto {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).length !== 2 || !Object.hasOwn(body, 'content') ||
      !Object.hasOwn(body, 'clientMessageId') ||
      !('content' in body) || typeof body.content !== 'string' ||
      !('clientMessageId' in body) || typeof body.clientMessageId !== 'string' ||
      !uuid.test(body.clientMessageId)) {
    throw new BadRequestException('Provide only content and a UUID clientMessageId.');
  }
  const content = body.content.trim();
  if (!content || content.includes('\0') || [...content].length > 2_000) {
    throw new BadRequestException('Message content must contain 1–2,000 characters and no null characters.');
  }
  return { content, clientMessageId: body.clientMessageId.toLowerCase() };
}

export function parseHistoryCursor(query: unknown): string | undefined {
  if (!query || typeof query !== 'object' || Array.isArray(query)) {
    throw new BadRequestException('Provide at most one before cursor.');
  }

  const keys = Object.keys(query);
  if (keys.length === 0) return undefined;
  if (keys.length !== 1 || keys[0] !== 'before' ||
      !('before' in query) || typeof query.before !== 'string' || !isCuid(query.before)) {
    throw new BadRequestException('Provide at most one valid before cursor.');
  }
  return query.before;
}
