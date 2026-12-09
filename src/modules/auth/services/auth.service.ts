import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';

import {
  MAX_EXPIRATION_MS,
  MINUTE_MS,
} from '../../../config/auth-lifetime.config';
import { AppException } from '../../../core/exceptions/app.exception';
import { ClientInfoService } from '../../../infra/client-info/client-info.service';
import { PasswordHasherService } from '../../../infra/password-hasher/password-hasher.service';
import { AccountsRepository } from '../../accounts/repositories/accounts.repository';
import type { LoginRequestDto } from '../dtos/login-request.dto';
import { AuthSessionRepository } from '../repositories/auth-session.repository';
import { AuthTokenService, type AuthTokens } from './auth-token.service';

/** Coordena a abertura, renovação e revogação de sessões autenticadas. */
@Injectable()
export class AuthService {
  constructor(
    private readonly accountsRepository: AccountsRepository,
    private readonly authSessionRepository: AuthSessionRepository,
    private readonly passwordHasherService: PasswordHasherService,
    private readonly authTokenService: AuthTokenService,
    private readonly clientInfoService: ClientInfoService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Confere as credenciais e registra a sessão com os dados do cliente.
   * Os tokens emitidos respeitam a expiração absoluta da sessão criada.
   *
   * @param credentials Dados recebidos para autenticação.
   * @param request Requisição usada para identificar origem e dispositivo.
   * @returns Tokens emitidos e seus prazos de expiração.
   * @throws {AppException} As credenciais são inválidas ou o login falha.
   */
  async login(
    credentials: LoginRequestDto,
    request: Request,
  ): Promise<AuthTokens> {
    try {
      const email = credentials.email.trim().toLowerCase();
      const account = await this.accountsRepository.findByEmail(email);

      if (
        !account ||
        !(await this.passwordHasherService.verify(
          credentials.password,
          account.passwordHash,
        ))
      ) {
        throw new AppException(
          HttpStatus.UNAUTHORIZED,
          'Credenciais inválidas.',
          'Verifique seus dados e tente novamente.',
        );
      }

      const id = randomUUID();
      const now = new Date();
      const sessionLifetimeMinutes = this.configService.getOrThrow<number>(
        'SESSION_LIFETIME_MINUTES',
      );
      const absoluteExpiresAt = new Date(
        Math.min(
          now.getTime() + sessionLifetimeMinutes * MINUTE_MS,
          MAX_EXPIRATION_MS,
        ),
      );
      const accessToken = this.authTokenService.createAccessToken(
        account,
        id,
        absoluteExpiresAt,
      );
      const refreshToken = this.authTokenService.createRefreshToken(
        this.getRefreshExpiration(now, absoluteExpiresAt),
      );

      const clientInfo = this.clientInfoService.getClientInfo(request);

      await this.authSessionRepository.create({
        id,
        accountId: account.id,
        refreshTokenHash: this.authTokenService.hashRefreshToken(
          refreshToken.value,
        ),
        createdAtUtc: now,
        refreshTokenExpiresAtUtc: refreshToken.expiresAt,
        absoluteExpiresAtUtc: absoluteExpiresAt,
        ...clientInfo.location,
        ...clientInfo.device,
      });

      return { accessToken, refreshToken };
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }

      throw this.operationFailed('Não foi possível concluir o login.', error);
    }
  }

  /**
   * Confere o refresh token, a vigência da sessão e a existência da conta.
   * Troca o hash de forma atômica e mantém a expiração absoluta do login.
   *
   * @param currentRefreshToken Token recebido no cookie de renovação.
   * @returns Novos tokens e seus prazos de expiração.
   * @throws {AppException} A sessão é inválida ou a renovação falha.
   */
  async refresh(currentRefreshToken: string): Promise<AuthTokens> {
    try {
      if (!currentRefreshToken.trim()) {
        throw this.invalidSession();
      }

      const currentHash =
        this.authTokenService.hashRefreshToken(currentRefreshToken);
      const session =
        await this.authSessionRepository.findByRefreshTokenHash(currentHash);
      const now = new Date();

      if (
        !session ||
        session.revokedAtUtc !== null ||
        session.refreshTokenExpiresAtUtc <= now ||
        session.absoluteExpiresAtUtc <= now
      ) {
        throw this.invalidSession();
      }

      const account = await this.accountsRepository.findById(session.accountId);

      if (!account) {
        throw this.invalidSession();
      }

      const accessToken = this.authTokenService.createAccessToken(
        account,
        session.id,
        session.absoluteExpiresAtUtc,
      );
      const refreshToken = this.authTokenService.createRefreshToken(
        this.getRefreshExpiration(now, session.absoluteExpiresAtUtc),
      );

      const rotated = await this.authSessionRepository.rotateRefreshTokenHash(
        currentHash,
        this.authTokenService.hashRefreshToken(refreshToken.value),
        now,
        refreshToken.expiresAt,
      );

      if (!rotated) {
        throw this.invalidSession();
      }

      return { accessToken, refreshToken };
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }

      throw this.operationFailed('Não foi possível atualizar a sessão.', error);
    }
  }

  /**
   * Encerra a sessão identificada pelo guard antes da remoção dos cookies.
   *
   * @param sessionId Identificador da sessão autenticada.
   * @throws {AppException} A sessão é inválida ou a revogação falha.
   */
  async logout(sessionId: string): Promise<void> {
    try {
      if (!(await this.authSessionRepository.revoke(sessionId, new Date()))) {
        throw this.invalidSession();
      }
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }

      throw this.operationFailed('Não foi possível encerrar a sessão.', error);
    }
  }

  /** Limita a duração do refresh token à expiração absoluta da sessão. */
  private getRefreshExpiration(now: Date, absoluteExpiresAt: Date): Date {
    const slidingExpiresAt =
      now.getTime() +
      this.configService.getOrThrow<number>('REFRESH_TOKEN_LIFETIME_MINUTES') *
        MINUTE_MS;
    return new Date(Math.min(slidingExpiresAt, absoluteExpiresAt.getTime()));
  }

  private invalidSession(): AppException {
    return new AppException(
      HttpStatus.UNAUTHORIZED,
      'Sessão inválida ou expirada.',
      'Faça login novamente para continuar.',
    );
  }

  private operationFailed(message: string, cause: unknown): AppException {
    return new AppException(
      HttpStatus.INTERNAL_SERVER_ERROR,
      message,
      'Tente novamente mais tarde.',
      cause,
    );
  }
}
