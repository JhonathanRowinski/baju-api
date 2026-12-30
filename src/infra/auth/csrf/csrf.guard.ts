import { HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { AuthSession } from '@prisma/client';
import type { Request } from 'express';

import { PRE_CSRF_KEY } from '../../../core/decorators/pre-csrf.decorator';
import { REFRESH_CSRF_KEY } from '../../../core/decorators/refresh-csrf.decorator';
import { AppException } from '../../../core/exceptions/app.exception';
import { ErrorCode } from '../../../core/exceptions/error-code';
import type { AuthenticatedRequest } from '../../../modules/auth/guards/access-token.guard';
import { AuthService } from '../../../modules/auth/services/auth.service';
import { AuthCookieService } from '../auth-cookie.service';
import { CSRF_HEADER, CsrfService } from './csrf.service';

/** Requisição encaminhada ao endpoint de renovação após a validação do CSRF. */
export interface RefreshRequest extends Request {
  /**
   * Sessão localizada pelo hash do refresh token. O controller a entrega ao AuthService
   * para a rotação condicional sem repetir a consulta.
   */
  refreshSession: AuthSession;
}

/**
 * Durante a execução dos guards, a rota determina se a requisição recebe o ID de acesso ou
 * a sessão de renovação.
 */
type CsrfRequest = Request &
  Partial<Pick<AuthenticatedRequest, 'authSessionId'> & Pick<RefreshRequest, 'refreshSession'>>;

/**
 * Protege as operações de escrita contra CSRF, inclusive o cadastro, o login e a renovação, que
 * dispensam o access token.
 *
 * Executa após o AccessTokenGuard. A rota determina se a assinatura deve corresponder à
 * pré-sessão, à sessão recuperada pelo refresh token ou à sessão já autenticada.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  /**
   * Origens configuradas para a API, acrescidas da origem local do Swagger em
   * desenvolvimento.
   */
  private readonly allowedOrigins: Set<string>;

  /**
   * Define as origens confiáveis sem deduzi-las dos cabeçalhos de host ou de proxy.
   *
   * @param reflector Lê os metadados de seleção do contexto CSRF.
   * @param authCookieService Obtém os valores enviados pelo navegador.
   * @param authService Localiza a sessão recuperável sem rotacionar as credenciais.
   * @param csrfService Verifica a pré-sessão e a assinatura do token de escrita.
   * @param configService Fornece as origens autorizadas e os dados da API local.
   */
  constructor(
    private readonly reflector: Reflector,
    private readonly authCookieService: AuthCookieService,
    private readonly authService: AuthService,
    private readonly csrfService: CsrfService,
    configService: ConfigService,
  ) {
    const origins = configService.getOrThrow<string[]>('CORS_ORIGINS');
    const environment = configService.getOrThrow<string>('NODE_ENV');

    this.allowedOrigins = new Set(origins);

    // O Swagger local usa a própria origem da API, independente do proxy do Angular.
    if (environment === 'development') {
      const protocol = configService.get<string>('HTTPS_CERT_PATH') ? 'https' : 'http';
      const port = configService.getOrThrow<number>('PORT');
      const localOrigin = new URL(protocol + '://localhost:' + port);

      this.allowedOrigins.add(localOrigin.origin);
    }
  }

  /**
   * Decide se a requisição pode chegar ao controller. GET, HEAD e OPTIONS passam sem
   * verificação de origem ou token por este guard.
   *
   * Nos demais métodos, verifica a origem e identifica o contexto da rota. No cadastro e no login,
   * rejeita a pré-sessão inválida antes de comparar o cookie com o cabeçalho e conferir a
   * assinatura comum a todas as escritas.
   *
   * @param context Execução HTTP que fornece a requisição e os metadados da rota.
   * @returns true quando o método está dispensado ou todas as verificações passam.
   * @throws {AppException} A origem, a pré-sessão ou o CSRF é inválido (403), ou a
   *   renovação não dispõe de uma sessão recuperável (401).
   * @throws Propaga falhas de infraestrutura ao consultar a sessão de renovação.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<CsrfRequest>();

    if (request.method === 'OPTIONS' || request.method === 'GET' || request.method === 'HEAD') {
      return true;
    }

    this.checkOrigin(request);

    let csrfContextId: string | undefined;
    
    const hasPreSession = this.reflector.get<boolean>(PRE_CSRF_KEY, context.getHandler());

    if (hasPreSession) {
      const preSessionId = this.authCookieService.getPreSessionId(request);

      if (!this.csrfService.validatePreSessionId(preSessionId)) {
        throw new AppException(
          HttpStatus.FORBIDDEN,
          ErrorCode.CSRF_TOKEN_INVALID,
          'Token CSRF ausente ou inválido.',
        );
      }

      csrfContextId = preSessionId;
    }
    
    if (!hasPreSession) {
      csrfContextId = await this.getCsrfContextId(context, request);
    }

    const csrfToken = this.authCookieService.getCsrfToken(request);
    const headerToken = request.get(CSRF_HEADER);

    this.csrfService.validateCsrfToken(csrfToken, headerToken, csrfContextId);

    return true;
  }

  /**
   * Identifica a sessão que vincula o CSRF nas rotas que não usam pré-sessão.
   *
   * Na renovação, guarda a sessão consultada em refreshSession para que o controller
   * reutilize o registro e o hash original após a validação do token. Nas demais rotas,
   * aproveita o ID fornecido pelo AccessTokenGuard.
   *
   * @param context Execução cujos metadados indicam se a rota usa RefreshCsrf.
   * @param request Requisição com os cookies e, quando autenticada, o ID da sessão.
   * @returns ID da sessão recuperada ou autenticada. Sem RefreshCsrf e sem ID de acesso,
   *   retorna undefined e a validação comum rejeita a escrita.
   * @throws {AppException} O refresh token não identifica uma sessão vigente.
   * @throws Propaga falhas de consulta ao banco de dados.
   */
  private async getCsrfContextId(
    context: ExecutionContext,
    request: CsrfRequest,
  ): Promise<string | undefined> {
    const handler = context.getHandler();

    if (this.reflector.get<boolean>(REFRESH_CSRF_KEY, handler)) {
      const refreshToken = this.authCookieService.getRefreshToken(request);
      const session = await this.authService.getSessionByRefreshToken(refreshToken);

      if (!session) {
        throw new AppException(
          HttpStatus.UNAUTHORIZED,
          ErrorCode.REFRESH_TOKEN_INVALID,
          'Sessão inválida ou expirada.',
          'Faça login novamente para continuar.',
        );
      }

      request.refreshSession = session;

      return session.id;
    }

    return request.authSessionId;
  }

  /**
   * Compara Origin com as origens permitidas para a escrita. Na ausência de Origin, recusa
   * requisições marcadas como cross-site por Sec-Fetch-Site.
   *
   * @param request Requisição com os cabeçalhos de origem e de navegação disponíveis.
   * @throws {AppException} A origem não é permitida ou a requisição entre sites omitiu
   *   Origin.
   */
  private checkOrigin(request: Request): void {
    const origin = request.get('Origin');
    const crossSite = request.get('Sec-Fetch-Site') === 'cross-site';
    const denied = origin === undefined ? crossSite : !this.allowedOrigins.has(origin);

    if (denied) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.CSRF_TOKEN_INVALID,
        'Origem da requisição não permitida.',
      );
    }
  }
}
