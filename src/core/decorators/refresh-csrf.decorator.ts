import { SetMetadata } from '@nestjs/common';

/** Chave que identifica o contexto de renovação nos metadados da rota. */
export const REFRESH_CSRF_KEY = 'refreshCsrf';

/**
 * Orienta o CsrfGuard a obter a sessão pelo refresh token. A dispensa do access token
 * depende de Public.
 *
 * @returns Decorator de método que seleciona o contexto de renovação.
 */
export const RefreshCsrf = (): MethodDecorator => SetMetadata(REFRESH_CSRF_KEY, true);
