import { Injectable } from '@nestjs/common';
import type { Account } from '@prisma/client';

import { PrismaService } from '../../../infra/database/prisma.service';

/** Centraliza as consultas ao cadastro de contas persistido. */
@Injectable()
export class AccountsRepository {
  constructor(private readonly prismaService: PrismaService) {}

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
