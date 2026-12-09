import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

/** Lê a última chave equivalente sem distinguir maiúsculas e minúsculas. */
function getCaseInsensitiveValue(body: unknown, name: string): unknown {
  if (!body || typeof body !== 'object') {
    return undefined;
  }

  const key = Object.keys(body)
    .reverse()
    .find((entry) => entry.toLowerCase() === name);
  return key ? (body as Record<string, unknown>)[key] : undefined;
}

/** Credenciais de entrada com e-mail em formato válido e senha preenchida. */
export class LoginRequestDto {
  @ApiProperty({
    description: 'E-mail cadastrado na conta.',
    example: 'conta@example.com',
  })
  @Expose()
  @Transform(({ obj }) => getCaseInsensitiveValue(obj, 'email'))
  @IsString()
  @Matches(/^[^@\r\n]+@[^@\r\n]+$(?![\s\S])/)
  email!: string;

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
