import { HttpException } from '@nestjs/common';

import type { ErrorResponseDto } from '../dtos/error-response.dto';
import type { ApiErrorCode } from './error-code';

/**
 * Define quais informações da falha o filtro HTTP pode devolver ao cliente. A causa
 * original permanece fora do contrato público.
 */
export class AppException extends HttpException {
  /**
   * Define o conteúdo público e associa a causa para diagnóstico interno.
   *
   * @param statusCode Código HTTP da falha.
   *
   * @param code Identificador da falha.
   * @param message Mensagem pública.
   * @param detail Informação pública complementar.
   * @param cause Causa interna que pode ser utilizada no diagnóstico.
   */
  constructor(
    statusCode: number,
    code: ApiErrorCode,
    message: string,
    detail: string | null = null,
    cause?: unknown,
  ) {
    const response: ErrorResponseDto = { statusCode, code, message, detail };
    super(response, statusCode, { cause });
  }
}
