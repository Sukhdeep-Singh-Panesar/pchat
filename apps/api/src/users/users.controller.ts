import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, Param, Patch, Query, UnsupportedMediaTypeException } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { isUserId } from '../common/user-id';
import { parseSearchUsers } from './search-users.dto';
import { parseUpdateProfile } from './update-profile.dto';
import { UsersService } from './users.service';
import { Throttle } from '@nestjs/throttler';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get('search')
  searchUsers(@Session() session: UserSession, @Query() query: unknown) {
    return this.usersService.searchUsers(session.user.id, parseSearchUsers(query));
  }

  @Get('me')
  findMe(@Session() session: UserSession) {
    return this.usersService.findMe(session.user.id);
  }

  @Get(':id')
  findPublicProfile(@Param('id') id: string) {
    if (!isUserId(id)) throw new BadRequestException('Invalid user ID.');
    return this.usersService.findPublicProfile(id);
  }

  @Patch('me')
  updateMe(
    @Session() session: UserSession,
    @Headers('origin') origin: string | undefined,
    @Headers('content-type') contentType: string | undefined,
    @Body() body: unknown,
  ) {
    if (!origin || origin !== process.env.FRONTEND_URL) {
      throw new ForbiddenException('Profile updates require a trusted origin.');
    }
    if (contentType?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      throw new UnsupportedMediaTypeException('Send profile updates as application/json.');
    }
    return this.usersService.updateMe(session.user.id, parseUpdateProfile(body));
  }
}
