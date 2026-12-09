import { SetMetadata } from '@nestjs/common';

/** Chave usada pelo guard global para identificar endpoints públicos. */
export const IS_PUBLIC_KEY = 'isPublic';

/** Dispensa a validação do access token no método decorado. */
export const Public = (): MethodDecorator => SetMetadata(IS_PUBLIC_KEY, true);
