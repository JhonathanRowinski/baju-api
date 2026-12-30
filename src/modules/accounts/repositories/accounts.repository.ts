import { Injectable } from '@nestjs/common';
import type { Account, Prisma } from '@prisma/client';

import { PrismaService } from '../../../infra/database/prisma.service';

/** Centraliza a criação e a consulta das contas. */
@Injectable()
export class AccountsRepository {
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * Insere a conta com o hash da senha.
   *
   * @param account Identificador, nome, e-mail normalizado e hash da senha.
   * @throws Propaga falhas de inserção no banco de dados.
   */
  async create(account: Prisma.AccountUncheckedCreateInput): Promise<void> {
    await this.prismaService.account.create({
      data: account,
      select: { id: true },
    });
  }

  /**
   * Busca uma conta pelo e-mail, com a comparação definida no banco.
   *
   * @param email Endereço de e-mail usado como critério de consulta.
   * @returns Conta encontrada ou null quando não houver correspondência.
   */
  findByEmail(email: string): Promise<Account | null> {
    return this.prismaService.account.findUnique({ where: { email } });
  }

  /**
   * Busca uma conta pelo seu identificador único.
   *
   * @param id Identificador da conta.
   * @returns Conta encontrada ou null caso não exista.
   */
  findById(id: string): Promise<Account | null> {
    return this.prismaService.account.findUnique({ where: { id } });
  }
}
