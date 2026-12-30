import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Matches, MaxLength } from 'class-validator';

import {
  EMAIL_PATTERN,
  NAME_PATTERN,
  REGISTER_PASSWORD_PATTERN,
} from '../../../core/constants/validation-patterns';
import { trimText } from '../../../core/transformers/trim-text.transformer';

/** Define os dados do cadastro público e remove espaços externos do nome e do e-mail. */
export class RegisterRequestDto {
  /** Nome com letras, algarismos e espaços simples entre palavras. */
  @ApiProperty({
    description: 'Nome com letras, números e espaços simples entre palavras.',
    example: 'Ana Silva',
    maxLength: 100,
  })
  @Transform(trimText)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.normalize('NFC') : value))
  @MaxLength(100, { message: 'O nome deve ter no máximo 100 caracteres.' })
  @Matches(NAME_PATTERN, {
    message: 'Use apenas letras e números no nome, com um único espaço entre palavras.',
  })
  name!: string;

  /** Endereço usado para identificar a conta no login. */
  @ApiProperty({
    description: 'E-mail da conta.',
    example: 'conta@example.com',
    format: 'email',
    maxLength: 254,
  })
  @Transform(trimText)
  @Matches(EMAIL_PATTERN, { message: 'Informe um e-mail válido.' })
  email!: string;

  /** Senha preservada integralmente para a geração do hash. */
  @ApiProperty({
    description:
      'Senha com pelo menos 8 caracteres, uma letra maiúscula, uma minúscula, um número e um caractere especial.',
    format: 'password',
    writeOnly: true,
    minLength: 8,
  })
  @Matches(REGISTER_PASSWORD_PATTERN, {
    message:
      'A senha deve ter pelo menos 8 caracteres e incluir uma letra maiúscula, uma minúscula, um número e um caractere especial.',
  })
  password!: string;
}
