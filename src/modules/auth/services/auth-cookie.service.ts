import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';

import { AuthSessionResponseDto } from '../dtos/auth-session-response.dto';
import type { AuthTokens } from './auth-token.service';

export const ACCESS_TOKEN_COOKIE = 'access_token';
const REFRESH_TOKEN_COOKIE = 'refresh_token';
const ACCESS_COOKIE_PATH = '/api';
const REFRESH_COOKIE_PATH = '/api/auth/refresh';

/** Centraliza a leitura, emissão e remoção dos cookies de autenticação. */
@Injectable()
export class AuthCookieService {
  constructor(private readonly configService: ConfigService) {}

  /**
   * Grava os tokens nos cookies e prepara os dados públicos da sessão.
   *
   * @param response Resposta que recebe os cabeçalhos Set-Cookie.
   * @param tokens Tokens emitidos no login ou na renovação.
   * @returns Datas usadas pelo frontend para controlar a sessão.
   */
  setCookies(response: Response, tokens: AuthTokens): AuthSessionResponseDto {
    response.cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken.value, {
      ...this.createOptions(ACCESS_COOKIE_PATH),
      expires: tokens.accessToken.expiresAt,
    });
    response.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken.value, {
      ...this.createOptions(REFRESH_COOKIE_PATH),
      expires: tokens.refreshToken.expiresAt,
    });
    return new AuthSessionResponseDto(
      tokens.accessToken.expiresAt,
      tokens.refreshToken.expiresAt,
    );
  }

  /**
   * Expira os cookies com os mesmos caminhos e domínio usados na emissão.
   *
   * @param response Resposta que recebe os cabeçalhos de remoção.
   */
  clearCookies(response: Response): void {
    response.clearCookie(
      ACCESS_TOKEN_COOKIE,
      this.createOptions(ACCESS_COOKIE_PATH),
    );
    response.clearCookie(
      REFRESH_TOKEN_COOKIE,
      this.createOptions(REFRESH_COOKIE_PATH),
    );
  }

  /**
   * Lê o refresh token enviado pelo navegador.
   *
   * @param request Requisição que pode conter o cookie de renovação.
   * @returns Token apresentado ou uma string vazia.
   */
  getRefreshToken(request: Request): string {
    const token: unknown = request.cookies?.[REFRESH_TOKEN_COOKIE];
    return typeof token === 'string' ? token : '';
  }

  private createOptions(path: string): CookieOptions {
    return {
      path,
      domain: this.configService.get<string>('COOKIE_DOMAIN') || undefined,
      httpOnly: true,
      secure: this.configService.getOrThrow<boolean>('COOKIE_SECURE'),
      sameSite:
        this.configService.getOrThrow<CookieOptions['sameSite']>(
          'COOKIE_SAME_SITE',
        ),
    };
  }
}
