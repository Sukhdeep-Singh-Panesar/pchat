import { BadRequestException } from '@nestjs/common';

export interface UpdateProfileDto {
  name: string;
}

export function parseUpdateProfile(body: unknown): UpdateProfileDto {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('Provide a JSON object with a name.');
  }
  if (Object.keys(body).some((key) => key !== 'name')) {
    throw new BadRequestException('Only the name field can be updated.');
  }
  if (!Object.hasOwn(body, 'name') || !('name' in body) || typeof body.name !== 'string') {
    throw new BadRequestException('Name must be a string.');
  }

  const name = body.name.trim();
  if (!name || [...name].length > 80) {
    throw new BadRequestException('Name must contain between 1 and 80 characters.');
  }
  return { name };
}
