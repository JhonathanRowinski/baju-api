import {
  BadRequestException,
  HttpStatus,
  type ValidationError,
} from '@nestjs/common';

import { AppException } from './app.exception';

/**
 * Expõe a primeira mensagem pública do campo inválido. O pipe global desativa
 * as mensagens técnicas padrão dos validadores.
 *
 * @param errors Falhas de validação do DTO na ordem dos campos.
 * @returns Erro HTTP 400 com a mensagem do DTO ou a resposta genérica do filtro.
 */
export function createValidationException(
  errors: ValidationError[],
): AppException | BadRequestException {
  const message = Object.values(errors[0]?.constraints ?? {}).find(Boolean);

  if (!message) {
    return new BadRequestException();
  }

  return new AppException(HttpStatus.BAD_REQUEST, null, message);
}
