import { BadRequestException } from '@nestjs/common';

export interface SearchUsersDto {
  q: string;
}

export function parseSearchUsers(query: unknown): SearchUsersDto {
  if (
    !query || typeof query !== 'object' || Array.isArray(query) ||
    Object.keys(query).length !== 1 || !Object.hasOwn(query, 'q') ||
    !('q' in query) || typeof query.q !== 'string'
  ) {
    throw new BadRequestException('Provide exactly one q query parameter.');
  }

  const q = query.q.trim();
  const length = [...q].length;
  if (length < 2 || length > 80 || q.includes('\0')) {
    throw new BadRequestException('Search text must contain 2–80 characters and no null bytes.');
  }
  return { q };
}
