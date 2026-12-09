import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

import { IS_PUBLIC_KEY } from '../../../core/decorators/public.decorator';
import { AuthSessionRepository } from '../repositories/auth-session.repository';
import { ACCESS_TOKEN_COOKIE } from '../services/auth-cookie.service';

const SESSION_ID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** Requisição com o identificador da sessão validada pelo guard. */
export interface AuthenticatedRequest extends Request {
  authSessionId: string;
}

/** Exige um JWT de sessão ativa nas rotas protegidas por padrão. */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly authSessionRepository: AuthSessionRepository,
  ) {}

  /**
   * Libera endpoints marcados com Public. Nos demais, valida o JWT do
   * cookie e inclui o identificador da sessão vigente na requisição.
   *
   * @param context Contexto da execução HTTP.
   * @returns true ao autorizar a requisição.
   * @throws {UnauthorizedException} O cookie ou a sessão é inválido ou ausente.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.get<boolean>(
      IS_PUBLIC_KEY,
      context.getHandler(),
    );

    if (isPublic === true) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token: unknown = request.cookies?.[ACCESS_TOKEN_COOKIE];

    if (typeof token !== 'string' || !token) {
      throw new UnauthorizedException();
    }

    let claims: { sid?: unknown; exp?: unknown };
    try {
      claims = await this.jwtService.verifyAsync<{
        sid?: unknown;
        exp?: unknown;
      }>(token);
    } catch {
      throw new UnauthorizedException();
    }

    const id = claims.sid;

    if (
      typeof claims.exp !== 'number' ||
      typeof id !== 'string' ||
      !SESSION_ID_PATTERN.test(id)
    ) {
      throw new UnauthorizedException();
    }

    if (!(await this.authSessionRepository.isActive(id, new Date()))) {
      throw new UnauthorizedException();
    }

    request.authSessionId = id;
    return true;
  }
}
