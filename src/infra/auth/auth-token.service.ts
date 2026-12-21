import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { MINUTE_MS } from '../../config/auth-lifetime.config';

/** Transporta uma credencial e o prazo que determina a expiração de seu cookie. */
export interface AuthToken {
  /** Valor reservado ao cookie HttpOnly correspondente. */
  value: string;

  /** Instante UTC limitado pela expiração absoluta da sessão. */
  expiresAt: Date;
}

/** Reúne as credenciais internas emitidas no login e na renovação. */
export interface AuthTokens {
  /** JWT apresentado para acessar as rotas protegidas. */
  accessToken: AuthToken;

  /** Credencial opaca cujo hash identifica a sessão na renovação. */
  refreshToken: AuthToken;
}

/**
 * Emite as credenciais de acesso e renovação para o AuthService.
 *
 * O JWT identifica a sessão nas rotas protegidas. O hash da credencial opaca permite
 * localizar e renovar a sessão sem armazenar o refresh token em claro.
 */
@Injectable()
export class AuthTokenService {
  /**
   * Configura a emissão das credenciais da sessão.
   *
   * @param jwtService Assina o access token conforme as opções do AuthModule.
   * @param configService Fornece a duração do access token em minutos.
   */
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Assina o JWT com o identificador da sessão que o guard usará para verificar a vigência
   * do acesso. A duração configurada não pode ultrapassar o limite da sessão.
   *
   * @param account Conta autenticada cujos dados identificam o titular no JWT.
   * @param sessionId ID persistido que vincula a credencial à sessão.
   * @param absoluteExpiresAt Limite UTC definido na abertura da sessão.
   * @returns JWT e data de expiração usada no cookie de acesso.
   * @throws Propaga falhas na assinatura do JWT.
   */
  createAccessToken(
    account: { id: string; email: string },
    sessionId: string,
    absoluteExpiresAt: Date,
  ): AuthToken {
    const now = Date.now();
    const lifetimeMinutes = this.configService.getOrThrow<number>('ACCESS_TOKEN_LIFETIME_MINUTES');

    const expiresAt = new Date(Math.min(now + lifetimeMinutes * MINUTE_MS, absoluteExpiresAt.getTime()));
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
   * Cria uma credencial opaca e aleatória para o login ou para substituir o refresh token
   * anterior na rotação.
   *
   * @param expiresAt Prazo de renovação já limitado pela duração absoluta da sessão.
   * @returns Valor destinado ao cookie HttpOnly e sua data de expiração.
   */
  createRefreshToken(expiresAt: Date): AuthToken {
    return { value: randomBytes(64).toString('base64url'), expiresAt };
  }

  /**
   * Deriva a mesma representação do refresh token para gravação, consulta e rotação
   * condicional da sessão.
   *
   * @param refreshToken Credencial recebida do navegador ou recém-emitida pela API.
   * @returns Hash SHA-256 em hexadecimal maiúsculo, no formato persistido.
   */
  hashRefreshToken(refreshToken: string): string {
    return createHash('sha256').update(refreshToken, 'utf8').digest('hex').toUpperCase();
  }
}
