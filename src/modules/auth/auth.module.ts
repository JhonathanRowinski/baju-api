import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../../infra/auth/access-token.guard';
import { AuthCookieService } from '../../infra/auth/auth-cookie.service';
import { AuthTokenService } from '../../infra/auth/auth-token.service';
import { CsrfService } from '../../infra/auth/csrf/csrf.service';
import { CsrfGuard } from '../../infra/auth/csrf/csrf.guard';
import { ClientInfoModule } from '../../infra/client-info/client-info.module';
import { PasswordHasherModule } from '../../infra/password-hasher/password-hasher.module';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthController } from './controllers/auth.controller';
import { InactiveSessionCleanupService } from './tasks/inactive-session-cleanup.service';
import { AuthSessionRepository } from './repositories/auth-session.repository';
import { AuthService } from './services/auth.service';

/**
 * Configura a autenticação por cookies e registra os guards globais na ordem de execução. O
 * AccessTokenGuard pode fornecer o ID usado pelo CsrfGuard antes que a requisição alcance o
 * controller.
 *
 * O módulo também reúne a emissão de credenciais, a persistência e a limpeza periódica das
 * sessões.
 */
@Module({
  imports: [
    AccountsModule,
    ClientInfoModule,
    PasswordHasherModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      /**
       * Alinha a assinatura e a verificação do JWT com o mesmo emissor, público e
       * algoritmo.
       *
       * @param configService Configuração validada da chave e dos identificadores do JWT.
       * @returns Opções de emissão e verificação com tolerância de 30 segundos na validação
       *   temporal.
       */
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SIGNING_KEY'),
        signOptions: {
          algorithm: 'HS256',
          issuer: configService.getOrThrow<string>('JWT_ISSUER'),
          audience: configService.getOrThrow<string>('JWT_AUDIENCE'),
        },
        verifyOptions: {
          algorithms: ['HS256'],
          issuer: configService.getOrThrow<string>('JWT_ISSUER'),
          audience: configService.getOrThrow<string>('JWT_AUDIENCE'),
          clockTolerance: 30,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    CsrfService,
    AuthCookieService,
    AuthService,
    AuthSessionRepository,
    AuthTokenService,
    InactiveSessionCleanupService,
  ],
})
export class AuthModule {}
