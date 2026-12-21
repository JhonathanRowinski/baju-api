import { SetMetadata } from '@nestjs/common';

/** Chave que permite ao AccessTokenGuard reconhecer uma rota pública. */
export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Dispensa a validação do access token sem dispensar a proteção CSRF das escritas.
 *
 * @returns Decorator de método que sinaliza a dispensa ao AccessTokenGuard.
 */
export const Public = (): MethodDecorator => SetMetadata(IS_PUBLIC_KEY, true);
