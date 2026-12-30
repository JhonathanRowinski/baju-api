import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

import { EMAIL_PATTERN, LOGIN_PASSWORD_PATTERN } from '../../../core/constants/validation-patterns';
import { trimText } from '../../../core/transformers/trim-text.transformer';

/** Valida o formato do e-mail e exige uma senha preenchida para o login. */
export class LoginRequestDto {
  /** Endereço que identifica a conta após a normalização no login. */
  @ApiProperty({
    description: 'E-mail cadastrado na conta.',
    example: 'conta@example.com',
    format: 'email',
    maxLength: 254,
  })
  @Transform(trimText)
  @Matches(EMAIL_PATTERN, { message: 'Informe um e-mail válido.' })
  email!: string;

  /** Senha apresentada para comparação com o hash da conta. */
  @ApiProperty({
    description: 'Senha da conta.',
    format: 'password',
    writeOnly: true,
    minLength: 1,
  })
  @Matches(LOGIN_PASSWORD_PATTERN, { message: 'Informe sua senha.' })
  password!: string;
}
