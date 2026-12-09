
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { readFileSync } from 'node:fs';

import { AppModule, environmentConfig } from './app.module';
import { configureSwagger } from './config/swagger.config';
import { ClientIpService } from './infra/client-info/client-ip.service';

/** Inicializa a API e configura os recursos globais do servidor HTTP. */
async function bootstrap(): Promise<void> {
  await environmentConfig;

  const certPath = process.env.HTTPS_CERT_PATH?.trim();
  const keyPath = process.env.HTTPS_KEY_PATH?.trim();

  const httpsOptions =
    certPath && keyPath
      ? { cert: readFileSync(certPath), key: readFileSync(keyPath) }
      : undefined;

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    httpsOptions,
    abortOnError: false,
  });

  const configService = app.get(ConfigService);
  const clientIpService = app.get(ClientIpService);

  app.set('trust proxy', (address: string) =>
    clientIpService.isTrustedProxy(address),
  );

  const origins = configService.getOrThrow<string[]>('CORS_ORIGINS');

  if (origins.length) {
    app.enableCors({
      origin: origins,
      credentials: true,
    });
  }

  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true }),
  );

  if (configService.getOrThrow<boolean>('SWAGGER_ENABLED')) {
    configureSwagger(app);
  }

  app.enableShutdownHooks();

  await app.listen(configService.getOrThrow<number>('PORT'));
}

void bootstrap().catch((error: unknown) => {
  const logger = new Logger('Bootstrap');
  const errorType = error instanceof Error ? error.name : typeof error;

  logger.error(`Não foi possível inicializar a API. Tipo: ${errorType}.`);

  process.exit(1);
});
