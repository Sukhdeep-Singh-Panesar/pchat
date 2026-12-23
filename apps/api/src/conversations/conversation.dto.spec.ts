import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { parseConversationId, parseDirectConversation } from './conversation.dto';

const cuid = 'c' + '1'.repeat(24);
const authId = 'aB12'.repeat(8);

describe('Conversation DTOs', () => {
  it.each([cuid, authId, randomUUID()])('preserves supported user ID %s', userId => {
    expect(parseDirectConversation({ userId })).toEqual({ userId });
  });

  it('rejects malformed bodies and inherited or extra fields', () => {
    for (const body of [
      undefined, null, [], {}, authId, Object.create({ userId: authId }),
      { userId: authId, directKey: 'other' }, { userId: authId, id: cuid },
    ]) {
      expect(() => parseDirectConversation(body)).toThrow(BadRequestException);
    }
  });

  it.each([null, 1, true, {}, [authId], '', ' ', 'bad', authId + ' ', 'x'.repeat(500),
    'a'.repeat(31) + ':', authId + '\0'])('rejects invalid userId %j', userId => {
    expect(() => parseDirectConversation({ userId })).toThrow(BadRequestException);
  });

  it('accepts only conversation CUIDs', () => {
    expect(parseConversationId(cuid)).toBe(cuid);
    for (const id of [authId, randomUUID(), '', cuid + ' ', 'c123']) {
      expect(() => parseConversationId(id)).toThrow(BadRequestException);
    }
  });
});
