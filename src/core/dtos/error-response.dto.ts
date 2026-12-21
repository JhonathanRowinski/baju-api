import { ApiProperty } from '@nestjs/swagger';

import type { ApiErrorCode } from '../exceptions/error-code';

/**
 * Contrato de erro enviado pelo filtro HTTP. O cliente pode decidir como reagir à falha sem
 * interpretar a mensagem pública.
 */
export class ErrorResponseDto {
  /** Status da resposta HTTP, também disponível no corpo do erro. */
  @ApiProperty({ example: 400 })
  statusCode!: number;

  /** Distingue falhas com o mesmo status, como rejeições de acesso e de renovação. */
  @ApiProperty({ type: String, example: 'HTTP_400' })
  code!: ApiErrorCode;

  /** Explicação da falha destinada ao usuário da aplicação. */
  @ApiProperty({ example: 'Não foi possível processar a solicitação.' })
  message!: string;

  /** Orientação complementar ou null quando não há detalhe público. */
  @ApiProperty({ type: String, nullable: true })
  detail!: string | null;
}
