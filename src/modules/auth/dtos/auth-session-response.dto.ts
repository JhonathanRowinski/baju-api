import { ApiProperty } from '@nestjs/swagger';

/** Datas de expiração dos tokens no corpo JSON da sessão. */
export class AuthSessionResponseDto {
  @ApiProperty({
    description: 'Expiração do access token em UTC.',
    type: String,
    format: 'date-time',
  })
  readonly accessTokenExpiresAtUtc: string;

  @ApiProperty({
    description: 'Expiração do refresh token em UTC.',
    type: String,
    format: 'date-time',
  })
  readonly refreshTokenExpiresAtUtc: string;

  /**
   * Converte os instantes de expiração para ISO 8601 em UTC.
   *
   * @param accessExpiresAt Data de expiração do access token.
   * @param refreshExpiresAt Data de expiração do refresh token.
   */
  constructor(accessExpiresAt: Date, refreshExpiresAt: Date) {
    this.accessTokenExpiresAtUtc = accessExpiresAt.toISOString();
    this.refreshTokenExpiresAtUtc = refreshExpiresAt.toISOString();
  }
}
