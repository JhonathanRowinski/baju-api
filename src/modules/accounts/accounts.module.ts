import { Module } from '@nestjs/common';

import { AccountsRepository } from './repositories/accounts.repository';

/** Registra e exporta o repository de contas. */
@Module({
  providers: [AccountsRepository],
  exports: [AccountsRepository],
})
export class AccountsModule {}
