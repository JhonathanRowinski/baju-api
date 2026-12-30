import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { readFileSync } from 'node:fs';

import { AppModule, environmentConfig } from './app.module';
import { configureSwagger } from './config/swagger.config';
import { createValidationException } from './core/exceptions/validation-exception.factory';
import { ClientIpService } from './infra/client-info/client-ip.service';

/**
 * Prepara o servidor HTTP após a validação do ambiente. Habilita credenciais para as
 * origens configuradas e disponibiliza os cookies aos guards antes da execução dos
 * controllers.
 *
 * @throws Propaga falhas de configuração, leitura dos certificados ou inicialização do
 *   servidor.
 */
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

  app.use(
    '/api/auth',
    /**
     * Impede que o cliente reutilize uma resposta de autenticação armazenada em cache.
     *
     * @param _request Requisição sob o prefixo de autenticação.
     * @param response Resposta que recebe a diretiva no-store.
     * @param next Encaminha a requisição aos demais middlewares.
     */
    (_request: Request, response: Response, next: NextFunction) => {
      response.setHeader('Cache-Control', 'no-store');
      next();
    },
  );
  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      dismissDefaultMessages: true,
      validationError: { target: false, value: false },
      exceptionFactory: createValidationException,
    }),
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
