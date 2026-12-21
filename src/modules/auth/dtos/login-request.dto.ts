import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

/**
 * Aceita variações de maiúsculas e minúsculas nos nomes dos campos do login antes de
 * validar as credenciais.
 *
 * @param body Corpo recebido antes da transformação em DTO.
 * @param name Nome em minúsculas do campo procurado.
 * @returns Valor da última chave equivalente ou undefined quando o corpo não for um objeto
 *   ou o campo estiver ausente.
 */
function getCaseInsensitiveValue(body: unknown, name: string): unknown {
  if (!body || typeof body !== 'object') {
    return undefined;
  }

  const key = Object.keys(body)
    .reverse()
    .find((entry) => entry.toLowerCase() === name);
  return key ? (body as Record<string, unknown>)[key] : undefined;
}

/**
 * Define os campos aceitos no login. A validação do formato antecede a consulta da conta e
 * a verificação da senha.
 */
export class LoginRequestDto {
  /** Endereço que identifica a conta após a normalização no login. */
  @ApiProperty({
    description: 'E-mail cadastrado na conta.',
    example: 'conta@example.com',
  })
  @Expose()
  @Transform(({ obj }) => getCaseInsensitiveValue(obj, 'email'))
  @IsString()
  @Matches(/^[^@\r\n]+@[^@\r\n]+$(?![\s\S])/)
  email!: string;

  /** Senha apresentada para comparação com o hash da conta. */
  @ApiProperty({
    description: 'Senha da conta.',
    format: 'password',
    writeOnly: true,
  })
  @Expose()
  @Transform(({ obj }) => getCaseInsensitiveValue(obj, 'password'))
  @IsString()
  @Matches(/\S/)
  password!: string;
}
