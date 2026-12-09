import { Injectable } from '@nestjs/common';
import type { AuthSession, Prisma } from '@prisma/client';

import { PrismaService } from '../../../infra/database/prisma.service';

/** Mantém os registros de autenticação e seus critérios de vigência. */
@Injectable()
export class AuthSessionRepository {
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * Insere uma sessão com as datas e os metadados fornecidos.
   *
   * @param session Dados a persistir, incluindo o hash do refresh token.
   */
  async create(session: Prisma.AuthSessionUncheckedCreateInput): Promise<void> {
    await this.prismaService.authSession.create({ data: session });
  }

  /**
   * Busca uma sessão pela coluna única do hash do refresh token.
   *
   * @param refreshTokenHash Hash usado como critério de consulta.
   * @returns Sessão encontrada ou null quando não houver correspondência.
   */
  findByRefreshTokenHash(
    refreshTokenHash: string,
  ): Promise<AuthSession | null> {
    return this.prismaService.authSession.findUnique({
      where: { refreshTokenHash },
    });
  }

  /**
   * Atualiza o hash e a expiração do refresh token em uma única operação.
   * O registro deve ter o hash anterior e estar vigente no instante informado.
   *
   * @param refreshTokenHash Hash que deve constar no registro.
   * @param nextHash Hash a persistir.
   * @param now Instante UTC usado para filtrar registros vigentes.
   * @param expiresAt Nova expiração do refresh token.
   * @returns true quando exatamente um registro é atualizado.
   */
  async rotateRefreshTokenHash(
    refreshTokenHash: string,
    nextHash: string,
    now: Date,
    expiresAt: Date,
  ): Promise<boolean> {
    const { count } = await this.prismaService.authSession.updateMany({
      where: { refreshTokenHash, ...this.activeAt(now) },
      data: { refreshTokenHash: nextHash, refreshTokenExpiresAtUtc: expiresAt },
    });
    return count === 1;
  }

  /**
   * Grava a data de revogação apenas em uma sessão vigente.
   *
   * @param id Identificador único da sessão.
   * @param now Instante UTC usado no filtro e no valor persistido.
   * @returns true quando exatamente um registro é atualizado.
   */
  async revoke(id: string, now: Date): Promise<boolean> {
    const { count } = await this.prismaService.authSession.updateMany({
      where: { id, ...this.activeAt(now) },
      data: { revokedAtUtc: now },
    });
    return count === 1;
  }

  /**
   * Consulta se há uma sessão vigente com o identificador informado.
   *
   * @param id Identificador único da sessão.
   * @param now Instante UTC usado para filtrar registros vigentes.
   * @returns true se a consulta encontrar um registro.
   */
  async isActive(id: string, now: Date): Promise<boolean> {
    const session = await this.prismaService.authSession.findFirst({
      where: { id, ...this.activeAt(now) },
      select: { id: true },
    });
    return session !== null;
  }

  /**
   * Remove sessões revogadas ou com expiração absoluta ou do refresh token
   * atingida.
   *
   * @param now Instante UTC de referência para comparar as expirações.
   * @returns Quantidade de sessões removidas.
   */
  async deleteInactive(now: Date): Promise<number> {
    const { count } = await this.prismaService.authSession.deleteMany({
      where: { NOT: this.activeAt(now) },
    });
    return count;
  }

  /** Filtra sessões sem revogação e com as duas expirações futuras. */
  private activeAt(now: Date): Prisma.AuthSessionWhereInput {
    return {
      revokedAtUtc: null,
      refreshTokenExpiresAtUtc: { gt: now },
      absoluteExpiresAtUtc: { gt: now },
    };
  }
}
