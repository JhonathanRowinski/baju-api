import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { MAX_EXPIRATION_MS, MINUTE_MS } from '../../../config/auth-lifetime.config';
import { AppException } from '../../../core/exceptions/app.exception';
import { ErrorCode } from '../../../core/exceptions/error-code';
import { AuthService } from '../../../modules/auth/services/auth.service';
import { AuthCookieService } from '../auth-cookie.service';

/** Cabeçalho em que o cliente apresenta a cópia do token CSRF. */
export const CSRF_HEADER = 'X-XSRF-TOKEN';
/**
 * Domínio de assinatura dos identificadores temporários, distinto das identidades usadas
 * para assinar tokens CSRF.
 */
const PRE_SESSION_CONTEXT = 'pre_session';

/**
 * Prepara o contexto temporário do cadastro e do login e autentica os valores CSRF usados antes e depois
 * da abertura da sessão.
 *
 * A assinatura vincula o token à identidade escolhida pelo guard. O serviço devolve ao
 * controller os valores que precisam ser emitidos em cookies.
 */
@Injectable()
export class CsrfService {
  /** Chave exclusiva do CSRF, independente da chave de assinatura do JWT. */
  private readonly signingKey: string;
  /** Duração aplicada aos novos contextos temporários, em milissegundos. */
  private readonly preSessionLifetimeMs: number;

  /**
   * Carrega a chave e a duração validadas na inicialização da API.
   *
   * @param configService Fornece a chave de CSRF e a duração da pré-sessão em minutos.
   * @param authService Verifica se o navegador já possui uma sessão ativa ou recuperável.
   * @param authCookieService Lê os cookies usados na decisão de emitir um novo par
   *   temporário.
   */
  constructor(
    configService: ConfigService,
    private readonly authService: AuthService,
    private readonly authCookieService: AuthCookieService,
  ) {
    this.signingKey = configService.getOrThrow<string>('CSRF_SIGNING_KEY');

    const lifetimeMinutes = configService.getOrThrow<number>('CSRF_PRE_SESSION_LIFETIME_MINUTES');
    this.preSessionLifetimeMs = lifetimeMinutes * MINUTE_MS;
  }

  /**
   * Prepara a proteção CSRF do cadastro e do login, consultando o acesso antes de procurar uma sessão
   * recuperável pelo refresh token.
   *
   * Preserva os cookies quando uma dessas consultas identifica uma sessão vigente. Também
   * reaproveita a pré-sessão válida se o token do cookie estiver assinado para ela, sem
   * prorrogar seu prazo.
   *
   * @param request Requisição com as credenciais e os cookies temporários do navegador.
   * @returns Identificador, token CSRF e expiração da nova pré-sessão, ou null quando o
   *   controller deve manter os cookies atuais.
   * @throws Propaga falhas de infraestrutura que impeçam identificar a sessão atual.
   */
  async initializePreSession(
    request: Request,
  ): Promise<{ preSessionId: string; expiresAt: Date; csrfToken: string } | null> {
    const accessSessionId = await this.authService.getSessionIdByAccessToken(request);

    if (accessSessionId) {
      return null;
    }

    const refreshToken = this.authCookieService.getRefreshToken(request);
    const refreshSession = await this.authService.getSessionByRefreshToken(refreshToken);

    if (refreshSession) {
      return null;
    }

    const preSessionId = this.authCookieService.getPreSessionId(request);
    const isValidPreSession = this.validatePreSessionId(preSessionId);

    if (preSessionId && isValidPreSession) {
      const csrfToken = this.authCookieService.getCsrfToken(request);

      if (this.verifyContextSignature(preSessionId, csrfToken)) {
        return null;
      }
    }

    const preSession = this.createPreSession();
    const preCsrfToken = this.createCsrfToken(preSession.preSessionId);

    return { ...preSession, csrfToken: preCsrfToken };
  }

  /**
   * Cria uma identidade temporária com o prazo incluído na assinatura para que o servidor
   * possa verificar a vigência no cadastro e no login.
   *
   * @returns Identificador assinado e expiração UTC comum aos cookies de pré-sessão e CSRF.
   */
  createPreSession(): { preSessionId: string; expiresAt: Date } {
    const expiresAt = new Date(Math.min(Date.now() + this.preSessionLifetimeMs, MAX_EXPIRATION_MS));
    const preSessionId = this.signContext(PRE_SESSION_CONTEXT, expiresAt);

    return { preSessionId, expiresAt };
  }

  /**
   * Verifica se o identificador temporário pode ser reutilizado na inicialização ou aceito
   * como contexto do cadastro e do login.
   *
   * Confere a assinatura antes de interpretar a expiração. O identificador assinado
   * completo continua sendo o contexto do token CSRF.
   *
   * @param preSessionId Valor recebido no cookie HttpOnly de pré-sessão.
   * @returns true quando a assinatura é válida e o prazo ainda não venceu. Retorna false se
   *   o valor estiver ausente, adulterado, malformado ou expirado.
   */
  validatePreSessionId(preSessionId: string | undefined): boolean {
    const isValidSignature = this.verifyContextSignature(PRE_SESSION_CONTEXT, preSessionId);
    
    if (!preSessionId || !isValidSignature) {
      return false;
    }

    const [signedValue] = preSessionId.split('.');
    const [, expiration] = signedValue.split(':');
    const expiresAt = Number(expiration);

    return Number.isSafeInteger(expiresAt) && expiresAt > Date.now();
  }

  /**
   * Gera o token que será apresentado nas escritas, tanto na pré-sessão quanto na
   * troca da pré-sessão pela sessão autenticada.
   *
   * @param csrfContextId Identificador assinado da pré-sessão ou ID da sessão persistida.
   * @returns Valor aleatório assinado para esse contexto, sem incluir o ID da sessão no
   *   token.
   */
  createCsrfToken(csrfContextId: string): string {
    return this.signContext(csrfContextId);
  }

  /**
   * Confere a integridade do valor no contexto informado. A inicialização usa essa
   * verificação para reaproveitar o par de cookies, e o guard a utiliza por meio das
   * validações de pré-sessão e de CSRF.
   *
   * A comparação das assinaturas de mesmo tamanho usa tempo constante. A verificação do
   * prazo da pré-sessão cabe a validatePreSessionId.
   *
   * @param csrfContextId Contexto esperado para o valor recebido.
   * @param signedValue Identificador temporário ou token CSRF acompanhado da assinatura.
   * @returns true se a assinatura corresponder ao valor e ao contexto. Retorna false se o
   *   valor faltar, o formato for inválido ou a assinatura divergir.
   */
  verifyContextSignature(csrfContextId: string, signedValue: string | undefined): boolean {
    if (!signedValue) {
      return false;
    }

    const [value, signature, extra] = signedValue.split('.');

    if (!value || !signature || extra !== undefined) {
      return false;
    }

    const expectedSignature = this.calculateContextSignature(csrfContextId, value);
    const expected = Buffer.from(expectedSignature);
    const received = Buffer.from(signature);

    return expected.length === received.length && timingSafeEqual(expected, received);
  }

  /**
   * Autoriza a escrita somente se o cabeçalho reproduzir o cookie e a assinatura pertencer
   * ao contexto escolhido pelo guard.
   *
   * @param csrfToken Valor do cookie XSRF-TOKEN enviado pelo navegador.
   * @param headerToken Cópia apresentada no cabeçalho X-XSRF-TOKEN.
   * @param csrfContextId Identificador da pré-sessão validada ou da sessão vigente.
   * @throws {AppException} O contexto ou o token está ausente, os valores divergem ou a
   *   assinatura não corresponde ao contexto.
   */
  validateCsrfToken(
    csrfToken: string | undefined,
    headerToken: string | undefined,
    csrfContextId: string | undefined,
  ): void {
    if (
      !csrfContextId ||
      !csrfToken ||
      csrfToken !== headerToken ||
      !this.verifyContextSignature(csrfContextId, csrfToken)
    ) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.CSRF_TOKEN_INVALID,
        'Token CSRF ausente ou inválido.',
      );
    }
  }

  /**
   * Assina um valor aleatório novo a cada emissão. Apenas o identificador temporário
   * incorpora um prazo próprio, pois a validade do token CSRF depende do contexto.
   *
   * @param csrfContextId Domínio reservado à pré-sessão ou identidade que vincula o CSRF.
   * @param expiresAt Prazo a incluir na emissão do identificador temporário.
   * @returns Valor e assinatura separados por ponto, no formato aceito por
   *   verifyContextSignature.
   */
  private signContext(csrfContextId: string, expiresAt?: Date): string {
    const nonce = randomBytes(32).toString('base64url');
    const value = expiresAt ? nonce + ':' + expiresAt.getTime() : nonce;
    const signature = this.calculateContextSignature(csrfContextId, value);

    return value + '.' + signature;
  }

  /**
   * Calcula o HMAC-SHA256 usado na emissão e na verificação de identificadores temporários
   * e tokens CSRF. A serialização mantém separados o contexto e o valor assinado.
   *
   * @param csrfContextId Contexto ao qual a assinatura deve vincular o valor.
   * @param value Conteúdo assinado, incluindo o prazo quando aplicável.
   * @returns Assinatura codificada em Base64 URL-safe.
   */
  private calculateContextSignature(csrfContextId: string, value: string): string {
    const payload = JSON.stringify([csrfContextId, value]);

    return createHmac('sha256', this.signingKey).update(payload).digest('base64url');
  }
}
