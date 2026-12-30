import { ConversationsModule } from './conversations/conversations.module';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { MessagesModule } from './messages/messages.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { createAuth } from './auth/auth.config';
import { PrismaService } from './prisma/prisma.service';
import { RealtimeModule } from './realtime/realtime.module';
import { APP_GUARD } from '@nestjs/core';
import {
  ThrottlerModule,
  ThrottlerGuard,
} from '@nestjs/throttler';

const isIsolatedBrowserE2e =
  process.env.PCHAT_E2E === '1' && process.env.NODE_ENV === 'test';

@Module({
  imports: [
    PrismaModule,
    UsersModule,
    ConversationsModule,
    MessagesModule,
    AuthModule.forRootAsync({
      imports: [PrismaModule],
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => ({
        auth: createAuth(prisma),
        // Use main.ts CORS configuration, which allows PATCH preflights.
        disableTrustedOriginsCors: true,
        bodyParser: {
          json: { limit: '32kb' },
          urlencoded: { limit: '8kb', extended: true },
        },
      }),
    }),
    RealtimeModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    ...(!isIsolatedBrowserE2e
      ? [{ provide: APP_GUARD, useClass: ThrottlerGuard }]
      : []),
  ],
})
export class AppModule {}
