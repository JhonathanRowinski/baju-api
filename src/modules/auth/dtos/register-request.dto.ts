import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

import {
  EMAIL_PATTERN,
  NAME_PATTERN,
  REGISTER_PASSWORD_PATTERN,
} from '../../../core/constants/validation-patterns';

/**
 * Remove os espaços externos sem converter valores de outros tipos em texto.
 *
 * @param field Campo recebido antes da validação do nome ou do e-mail.
 * @returns Texto ajustado ou valor original para a validação de tipo.
 */
function trimText(field: { value: unknown }): unknown {
  return typeof field.value === 'string' ? field.value.trim() : field.value;
}

/** Define os dados do cadastro público e remove espaços externos do nome e do e-mail. */
export class RegisterRequestDto {
  /** Nome da pessoa, com pelo menos uma letra e sem caracteres de controle. */
  @ApiProperty({ description: 'Nome da pessoa.', example: 'Ana Silva', maxLength: 100 })
  @Transform(trimText)
  @IsString()
  @MaxLength(100)
  @Matches(NAME_PATTERN)
  name!: string;

  /** Endereço usado para identificar a conta no login. */
  @ApiProperty({ description: 'E-mail da conta.', example: 'conta@example.com', format: 'email' })
  @Transform(trimText)
  @IsString()
  @IsEmail({ allow_utf8_local_part: false })
  @Matches(EMAIL_PATTERN)
  email!: string;

  /** Senha preservada integralmente para a geração do hash. */
  @ApiProperty({
    description:
      'Senha com pelo menos oito caracteres, uma letra maiúscula, uma minúscula, um número e um caractere especial.',
    format: 'password',
    writeOnly: true,
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  @Matches(REGISTER_PASSWORD_PATTERN)
  password!: string;
}
