import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';

import { parseHistoryCursor, parseSendMessage } from './message.dto';

const clientMessageId = randomUUID();

describe('message validation', () => {
  it('trims text, preserves interior formatting and accepts 2,000 Unicode code points', () => {
    const content = '😀'.repeat(1_998) + '\n!';
    expect(parseSendMessage({ content: ` ${content}\t`, clientMessageId: clientMessageId.toUpperCase() }))
      .toEqual({ content, clientMessageId });
  });

  it.each([null, [], {}, { content: 1, clientMessageId }, { content: '', clientMessageId },
    { content: ' \n ', clientMessageId }, { content: 'hello\0world', clientMessageId },
    { content: '😀'.repeat(2_001), clientMessageId }, { content: 'hello', clientMessageId: 'invalid' },
    { content: 'hello', clientMessageId, senderId: 'forged' },
  ])('rejects invalid send body %#', (body) => {
    expect(() => parseSendMessage(body)).toThrow(BadRequestException);
  });

  it('accepts an empty query or one valid cursor', () => {
    const before = 'c' + 'a'.repeat(24);
    expect(parseHistoryCursor({})).toBeUndefined();
    expect(parseHistoryCursor({ before })).toBe(before);
  });

  it.each([null, { before: '' }, { before: ['c', 'c'] }, { before: { id: 'c' } },
    { before: 'c' + 'a'.repeat(24), take: '10' },
  ])('rejects malformed cursor query %#', (query) => {
    expect(() => parseHistoryCursor(query)).toThrow(BadRequestException);
  });
});
