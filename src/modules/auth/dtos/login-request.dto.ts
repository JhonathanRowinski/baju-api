import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';
import { IsEmail, IsString, Matches } from 'class-validator';

import { EMAIL_PATTERN, LOGIN_PASSWORD_PATTERN } from '../../../core/constants/validation-patterns';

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
  @ApiProperty({ description: 'E-mail cadastrado na conta.', example: 'conta@example.com', format: 'email' })
  @Expose()
  @Transform(({ obj }) => {
    const email = getCaseInsensitiveValue(obj, 'email');
    return typeof email === 'string' ? email.trim() : email;
  })
  @IsString()
  @IsEmail({ allow_utf8_local_part: false })
  @Matches(EMAIL_PATTERN)
  email!: string;

  /** Senha apresentada para comparação com o hash da conta. */
  @ApiProperty({ description: 'Senha da conta.', format: 'password', writeOnly: true })
  @Expose()
  @Transform(({ obj }) => getCaseInsensitiveValue(obj, 'password'))
  @IsString()
  @Matches(LOGIN_PASSWORD_PATTERN)
  password!: string;
}
