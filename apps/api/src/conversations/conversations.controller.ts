import {
  Body, Controller, ForbiddenException, Get, Headers, Param, Post, Res,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { parseConversationId, parseDirectConversation } from './conversation.dto';
import { ConversationsService } from './conversations.service';
import { Throttle } from '@nestjs/throttler';

@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('direct')
  async direct(
    @Session() session: UserSession,
    @Headers('origin') origin: string | undefined,
    @Headers('content-type') contentType: string | undefined,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (!origin || origin !== process.env.FRONTEND_URL) {
      throw new ForbiddenException('Conversation creation requires a trusted origin.');
    }
    if (contentType?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      throw new UnsupportedMediaTypeException('Send application/json.');
    }
    const result = await this.conversations.direct(session.user.id, parseDirectConversation(body));
    response.status(result.created ? 201 : 200);
    return result.conversation;
  }

  @Get()
  list(@Session() session: UserSession) {
    return this.conversations.list(session.user.id);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.conversations.findOne(session.user.id, parseConversationId(id));
  }
}
