import { ApiProperty } from '@nestjs/swagger';

/** Contrato público padronizado das respostas HTTP de erro. */
export class ErrorResponseDto {
  /** Status HTTP associado à falha. */
  @ApiProperty({ example: 400 })
  statusCode!: number;

  /** Mensagem pública para o consumidor da API. */
  @ApiProperty({ example: 'Não foi possível processar a solicitação.' })
  message!: string;

  /** Informação pública complementar quando disponível. */
  @ApiProperty({ type: String, nullable: true })
  detail!: string | null;
}
