import { Module } from '@nestjs/common';

import { PasswordHasherService } from './password-hasher.service';

/** Disponibiliza a geração e a verificação de hashes de senhas. */
@Module({
  providers: [PasswordHasherService],
  exports: [PasswordHasherService],
})
export class PasswordHasherModule {}
