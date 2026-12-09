import { HttpException } from '@nestjs/common';

import type { ErrorResponseDto } from '../dtos/error-response.dto';

/** Transporta uma falha pública com a opção de guardar sua causa interna. */
export class AppException extends HttpException {
  /**
   * Define o conteúdo público e associa a causa para diagnóstico interno.
   *
   * @param statusCode Código HTTP da falha.
   * @param message Mensagem pública.
   * @param detail Informação pública complementar.
   * @param cause Causa interna que pode ser utilizada no diagnóstico.
   */
  constructor(
    statusCode: number,
    message: string,
    detail: string | null = null,
    cause?: unknown,
  ) {
    const response: ErrorResponseDto = { statusCode, message, detail };
    super(response, statusCode, { cause });
  }
}
