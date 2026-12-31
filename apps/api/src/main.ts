import 'dotenv/config';
import type { NextFunction, Request, Response } from 'express';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { validateEnvironment } from './config/environment';

async function bootstrap() {
  const environment = validateEnvironment();
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });
  // The production process is loopback-only and sits behind Nginx on this host.
  // Trusting only loopback keeps public clients from spoofing forwarded headers.
  app.getHttpAdapter().getInstance().set('trust proxy', 'loopback');
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'private, no-store');
    next();
  });
  app.enableCors({
    origin: environment.frontendUrl,
    credentials: true,
  });
  app.enableShutdownHooks();
  await app.listen(environment.port, environment.host);
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown startup error.';
  console.error(`PChat API failed to start: ${message}`);
  process.exitCode = 1;
});
