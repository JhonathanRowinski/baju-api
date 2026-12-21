import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';

import type { AuthTokens } from './auth-token.service';

/** Cookie HttpOnly que transporta o JWT nas rotas da API. */
export const ACCESS_TOKEN_COOKIE = 'access_token';
/** Cookie HttpOnly usado para localizar a sessão pelo refresh token. */
export const REFRESH_TOKEN_COOKIE = 'refresh_token';
/** Cookie HttpOnly com a identidade temporária assinada para o login. */
export const PRE_SESSION_COOKIE = 'pre_session';
/** Cookie legível pelo cliente nos contextos temporário e autenticado. */
export const CSRF_TOKEN_COOKIE = 'XSRF-TOKEN';

/** Escopo do cookie de acesso nas rotas da API. */
const API_PATH = '/api';
/** Escopo comum ao refresh token e à pré-sessão. */
const AUTH_PATH = '/api/auth';
/** Permite que o cliente leia o CSRF também fora das rotas da API. */
const ROOT_PATH = '/';
/** Conjunto completo de cookies a expirar após a revogação da sessão. */
const COOKIE_NAMES = [
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  PRE_SESSION_COOKIE,
  CSRF_TOKEN_COOKIE,
] as const;

/** Restringe a leitura e remoção aos cookies com política definida pela API. */
type AuthCookieName = (typeof COOKIE_NAMES)[number];

/**
 * Centraliza a leitura, a emissão e a remoção dos cookies de autenticação e CSRF.
 *
 * Cada cookie mantém o mesmo caminho e domínio ao ser removido. Apenas o token CSRF fica
 * disponível ao JavaScript para que o cliente o copie para o cabeçalho.
 */
@Injectable()
export class AuthCookieService {
  /** Política de cada cookie, compartilhada pela emissão e pela remoção. */
  private readonly options: Record<AuthCookieName, CookieOptions>;

  /**
   * Associa cada nome ao caminho e à política de acesso usados pelo navegador.
   *
   * @param configService Fornece o domínio e as opções Secure e SameSite validadas na
   *   inicialização.
   */
  constructor(private readonly configService: ConfigService) {
    this.options = {
      [ACCESS_TOKEN_COOKIE]: this.createOptions(API_PATH),
      [REFRESH_TOKEN_COOKIE]: this.createOptions(AUTH_PATH),
      [PRE_SESSION_COOKIE]: this.createOptions(AUTH_PATH),
      [CSRF_TOKEN_COOKIE]: this.createOptions(ROOT_PATH, false),
    };
  }

  /**
   * Obtém o JWT que identifica a sessão nas rotas protegidas e na preparação do login.
   *
   * @param request Requisição que pode conter o cookie de acesso.
   * @returns Valor do cookie ou undefined se estiver ausente ou não for texto.
   */
  getAccessToken(request: Request): string | undefined {
    return this.getCookie(request, ACCESS_TOKEN_COOKIE);
  }

  /**
   * Lê a credencial usada para procurar uma sessão recuperável mesmo sem JWT válido.
   *
   * @param request Requisição de inicialização do pré-CSRF ou de renovação.
   * @returns Refresh token apresentado ou undefined se o cookie faltar ou não for texto.
   */
  getRefreshToken(request: Request): string | undefined {
    return this.getCookie(request, REFRESH_TOKEN_COOKIE);
  }

  /**
   * Recupera o identificador temporário para conferência pelo CsrfService.
   *
   * @param request Requisição anterior à autenticação.
   * @returns Identificador ainda não validado ou undefined quando ausente.
   */
  getPreSessionId(request: Request): string | undefined {
    return this.getCookie(request, PRE_SESSION_COOKIE);
  }

  /**
   * Obtém o valor que deve corresponder ao cabeçalho enviado pelo cliente.
   *
   * @param request Requisição com os cookies do navegador.
   * @returns Token CSRF bruto ou undefined quando indisponível.
   */
  getCsrfToken(request: Request): string | undefined {
    return this.getCookie(request, CSRF_TOKEN_COOKIE);
  }

  /**
   * Emite os cookies HttpOnly de acesso e renovação após o login ou a rotação do refresh
   * token.
   *
   * Cada credencial conserva seu próprio prazo. A operação não modifica os cookies de
   * pré-sessão e CSRF.
   *
   * @param response Resposta HTTP que entrega as credenciais ao navegador.
   * @param tokens Tokens emitidos e seus respectivos limites de validade.
   */
  setAccessRefreshToken(response: Response, tokens: AuthTokens): void {
    response.cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken.value, {
      ...this.options[ACCESS_TOKEN_COOKIE],
      expires: tokens.accessToken.expiresAt,
    });
    response.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken.value, {
      ...this.options[REFRESH_TOKEN_COOKIE],
      expires: tokens.refreshToken.expiresAt,
    });
  }

  /**
   * Guarda o contexto temporário até a autenticação ou o vencimento.
   *
   * @param response Resposta de inicialização do pré-CSRF.
   * @param preSessionId Identificador com prazo assinado pelo CsrfService.
   * @param expiresAt Limite de validade compartilhado com o CSRF temporário.
   */
  setPreSession(response: Response, preSessionId: string, expiresAt: Date): void {
    response.cookie(PRE_SESSION_COOKIE, preSessionId, {
      ...this.options[PRE_SESSION_COOKIE],
      expires: expiresAt,
    });
  }

  /**
   * Emite o cookie legível que o cliente copia para o cabeçalho nas operações de escrita.
   *
   * @param response Resposta de inicialização do pré-CSRF ou de login.
   * @param csrfToken Valor assinado para a identidade temporária ou autenticada.
   * @param expiresAt Expiração da pré-sessão ou limite absoluto da sessão.
   */
  setCsrfToken(response: Response, csrfToken: string, expiresAt: Date): void {
    response.cookie(CSRF_TOKEN_COOKIE, csrfToken, { ...this.options[CSRF_TOKEN_COOKIE], expires: expiresAt });
  }

  /**
   * Expira um cookie no escopo original, inclusive ao descartar a pré-sessão no login.
   *
   * @param response Resposta que instrui o navegador a remover o cookie.
   * @param name Nome que seleciona a política de emissão correspondente.
   */
  clearCookie(response: Response, name: AuthCookieName): void {
    response.clearCookie(name, this.options[name]);
  }

  /**
   * Remove credenciais e contexto CSRF após a revogação no logout.
   *
   * @param response Resposta que encerra a sessão no navegador.
   */
  clearCookies(response: Response): void {
    for (const name of COOKIE_NAMES) {
      this.clearCookie(response, name);
    }
  }

  /**
   * Restringe a leitura a valores textuais antes de encaminhá-los à validação.
   *
   * @param request Requisição processada pelo middleware de cookies.
   * @param name Cookie de autenticação ou CSRF que o fluxo precisa consultar.
   * @returns Texto recebido ou undefined se o cookie estiver ausente ou tiver outro tipo.
   */
  private getCookie(request: Request, name: AuthCookieName): string | undefined {
    const value: unknown = request.cookies?.[name];

    return typeof value === 'string' ? value : undefined;
  }

  /**
   * Aplica a política validada na inicialização tanto na emissão quanto na remoção.
   *
   * @param path Escopo fixo associado ao nome do cookie.
   * @param httpOnly Restringe o acesso pelo JavaScript, salvo para o token CSRF.
   * @returns Opções comuns sem prazo, definido apenas ao emitir o cookie.
   */
  private createOptions(path: string, httpOnly = true): CookieOptions {
    return {
      path,
      httpOnly,
      domain: this.configService.get<string>('COOKIE_DOMAIN') || undefined,
      secure: this.configService.getOrThrow<boolean>('COOKIE_SECURE'),
      sameSite: this.configService.getOrThrow<CookieOptions['sameSite']>('COOKIE_SAME_SITE'),
    };
  }
}
