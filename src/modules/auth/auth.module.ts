import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';

import { ClientInfoModule } from '../../infra/client-info/client-info.module';
import { PasswordHasherModule } from '../../infra/password-hasher/password-hasher.module';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthController } from './controllers/auth.controller';
import { AccessTokenGuard } from './guards/access-token.guard';
import { InactiveSessionCleanupService } from './tasks/inactive-session-cleanup.service';
import { AuthSessionRepository } from './repositories/auth-session.repository';
import { AuthCookieService } from './services/auth-cookie.service';
import { AuthTokenService } from './services/auth-token.service';
import { AuthService } from './services/auth.service';

/** Reúne os fluxos de autenticação e as dependências usadas pela sessão. */
@Module({
  imports: [
    AccountsModule,
    ClientInfoModule,
    PasswordHasherModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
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
    AuthCookieService,
    AuthService,
    AuthSessionRepository,
    AuthTokenService,
    InactiveSessionCleanupService,
  ],
})
export class AuthModule {}
