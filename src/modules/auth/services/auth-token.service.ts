import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { MINUTE_MS } from '../../../config/auth-lifetime.config';

export interface AuthToken {
  value: string;
  expiresAt: Date;
}

export interface AuthTokens {
  accessToken: AuthToken;
  refreshToken: AuthToken;
}

/** Emite JWTs e gera os refresh tokens opacos e seus hashes. */
@Injectable()
export class AuthTokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Assina o access token com a duração em minutos, limitada pela expiração
   * absoluta da sessão.
   *
   * @param account Conta autenticada.
   * @param sessionId Identificador persistido da sessão.
   * @param absoluteExpiresAt Limite UTC que o token nunca pode ultrapassar.
   * @returns JWT assinado e sua data de expiração.
   */
  createAccessToken(
    account: { id: string; email: string },
    sessionId: string,
    absoluteExpiresAt: Date,
  ): AuthToken {
    const now = Date.now();
    const lifetimeMinutes = this.configService.getOrThrow<number>(
      'ACCESS_TOKEN_LIFETIME_MINUTES',
    );
    const expiresAt = new Date(
      Math.min(now + lifetimeMinutes * MINUTE_MS, absoluteExpiresAt.getTime()),
    );
    const issuedAt = Math.floor(now / 1000);

    const value = this.jwtService.sign(
      {
        sub: account.id,
        email: account.email,
        jti: randomUUID(),
        sid: sessionId,
        nbf: issuedAt,
        exp: Math.floor(expiresAt.getTime() / 1000),
      },
      { noTimestamp: true },
    );
    return { value, expiresAt };
  }

  /**
   * Cria um refresh token opaco com 64 bytes aleatórios em Base64 URL-safe.
   *
   * @param expiresAt Limite de validade definido pelo fluxo da sessão.
   * @returns Token para envio no cookie e sua data de expiração.
   */
  createRefreshToken(expiresAt: Date): AuthToken {
    return { value: randomBytes(64).toString('base64url'), expiresAt };
  }

  /**
   * Deriva o SHA-256 em hexadecimal maiúsculo para busca e armazenamento.
   *
   * @param token Refresh token recebido ou recém-emitido.
   * @returns Hash do token.
   */
  hashRefreshToken(token: string): string {
    return createHash('sha256')
      .update(token, 'utf8')
      .digest('hex')
      .toUpperCase();
  }
}
