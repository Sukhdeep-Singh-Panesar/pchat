import {
  Body, Controller, ForbiddenException, Get, Headers, Param, Post, Query, Res,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';

import { parseConversationId } from '../conversations/conversation.dto';
import { parseHistoryCursor, parseSendMessage } from './message.dto';
import { MessagesService } from './messages.service';
import { Throttle } from '@nestjs/throttler';

@Controller('conversations/:id/messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post()
  async send(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Headers('origin') origin: string | undefined,
    @Headers('content-type') contentType: string | undefined,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (!origin || origin !== process.env.FRONTEND_URL) {
      throw new ForbiddenException('Sending messages requires a trusted origin.');
    }
    if (contentType?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      throw new UnsupportedMediaTypeException('Send application/json.');
    }
    const result = await this.messages.send(session.user.id, parseConversationId(id), parseSendMessage(body));
    response.status(result.created ? 201 : 200);
    return result.message;
  }

  @Get()
  history(@Session() session: UserSession, @Param('id') id: string, @Query() query: unknown) {
    return this.messages.history(session.user.id, parseConversationId(id), parseHistoryCursor(query));
  }
}
