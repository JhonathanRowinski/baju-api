
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';

import { validateEnvironment } from './config/environment.validation';
import { HttpExceptionFilter } from './core/exceptions/http-exception.filter';
import { PrismaModule } from './infra/database/prisma.module';
import { AuthModule } from './modules/auth/auth.module';

/** Carrega e valida as variáveis de ambiente da aplicação. */
export const environmentConfig = ConfigModule.forRoot({
  isGlobal: true,
  validate: validateEnvironment,
});

/** Compõe os módulos e registra os providers globais da aplicação. */
@Module({
  imports: [
    environmentConfig,
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule {}
