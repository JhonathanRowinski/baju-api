import { SetMetadata } from '@nestjs/common';

/** Chave consultada pelo CsrfGuard para identificar o uso da pré-sessão. */
export const PRE_CSRF_KEY = 'preCsrf';

/**
 * Seleciona a identidade temporária para validar o CSRF do cadastro e do login.
 *
 * @returns Decorator de método que registra a escolha do contexto no guard.
 */
export const PreCsrf = (): MethodDecorator => SetMetadata(PRE_CSRF_KEY, true);
