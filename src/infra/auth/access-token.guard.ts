import { type CanActivate, type ExecutionContext, Injectable, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { IS_PUBLIC_KEY } from '../../core/decorators/public.decorator';
import { AppException } from '../../core/exceptions/app.exception';
import { ErrorCode } from '../../core/exceptions/error-code';
import { AuthService } from '../../modules/auth/services/auth.service';

/** Requisição de rota protegida após a confirmação do acesso pelo guard. */
export interface AuthenticatedRequest extends Request {
  /** ID da sessão ativa usado na validação CSRF e na revogação, sem reler o JWT. */
  authSessionId: string;
}

/**
 * Exige uma sessão vigente por padrão antes da execução do CsrfGuard.
 *
 * A marcação Public dispensa apenas o access token. As escritas públicas continuam sujeitas
 * ao CSRF e às credenciais específicas da rota.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  /**
   * Configura a verificação de acesso comum aos controllers.
   *
   * @param reflector Identifica os métodos marcados com Public.
   * @param authService Valida o JWT e consulta a vigência da sessão.
   */
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  /**
   * Autoriza a rota pública ou identifica a sessão pelo cookie de acesso. Nas rotas
   * protegidas, disponibiliza o ID da sessão na requisição para os demais componentes.
   *
   * @param context Execução HTTP com a requisição e os metadados do método.
   * @returns true se a rota for pública ou se o acesso estiver confirmado.
   * @throws {AppException} O acesso exigido não pôde ser confirmado (401
   *   ACCESS_TOKEN_INVALID).
   * @throws Propaga falhas de infraestrutura sem classificá-las como credenciais inválidas.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.get<boolean>(IS_PUBLIC_KEY, context.getHandler());

    if (isPublic === true) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const sessionId = await this.authService.getSessionIdByAccessToken(request);

    if (!sessionId) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.ACCESS_TOKEN_INVALID,
        'Não foi possível autenticar a requisição.',
      );
    }

    request.authSessionId = sessionId;

    return true;
  }
}
