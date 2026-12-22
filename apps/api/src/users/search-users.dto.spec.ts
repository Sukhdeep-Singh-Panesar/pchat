import { BadRequestException } from '@nestjs/common';
import { parseSearchUsers } from './search-users.dto';

describe('parseSearchUsers', () => {
  it.each(['😀界', '😀'.repeat(80), 'a%_\\'])('trims and preserves %s', (q) => {
    expect(parseSearchUsers({ q: '  ' + q + '\t' })).toEqual({ q });
  });

  it.each([
    null, {}, { q: 123 }, { q: {} }, { q: ['ab', 'cd'] }, { q: 'ab', userId: 'other' },
    { q: '   ' }, { q: ' 😀 ' }, { q: '😀'.repeat(81) }, { q: 'ab\0' },
  ])('rejects %j', (query) => {
    expect(() => parseSearchUsers(query)).toThrow(BadRequestException);
  });
});
