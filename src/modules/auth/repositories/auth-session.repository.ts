import { Injectable } from '@nestjs/common';
import type { AuthSession, Prisma } from '@prisma/client';

import { PrismaService } from '../../../infra/database/prisma.service';

/**
 * Persiste as sessões e aplica os mesmos critérios de vigência às consultas de acesso, à
 * rotação, à revogação e à limpeza.
 *
 * A busca por hash também pode retornar registros inativos. As falhas de persistência são
 * propagadas ao chamador.
 */
@Injectable()
export class AuthSessionRepository {
  /**
   * Configura o acesso aos registros de sessão.
   *
   * @param prismaService Cliente que executa as consultas e alterações no banco.
   */
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * Registra a sessão aberta no login com o hash da credencial de renovação.
   *
   * @param session Dados da conta, prazos, hash e metadados disponíveis do acesso.
   * @throws Propaga falhas de inserção no banco de dados.
   */
  async create(session: Prisma.AuthSessionUncheckedCreateInput): Promise<void> {
    await this.prismaService.authSession.create({ data: session });
  }

  /**
   * Localiza o registro pelo hash único, sem filtrar por vigência nem alterar a credencial.
   * Cabe ao chamador avaliar as datas e a revogação.
   *
   * @param refreshTokenHash Hash derivado do refresh token apresentado.
   * @returns Registro correspondente, inclusive se inativo, ou null se o hash não existir.
   * @throws Propaga falhas de consulta ao banco de dados.
   */
  findByRefreshTokenHash(
    refreshTokenHash: string,
  ): Promise<AuthSession | null> {
    return this.prismaService.authSession.findUnique({
      where: { refreshTokenHash },
    });
  }

  /**
   * Troca o hash e o prazo de renovação em uma única atualização condicionada à vigência da
   * sessão e ao hash anterior.
   *
   * A condição impede que duas renovações com a mesma credencial substituam o hash
   * sucessivamente.
   *
   * @param refreshTokenHash Hash que ainda deve constar no registro.
   * @param nextHash Hash da nova credencial de renovação.
   * @param now Instante UTC de referência para a vigência.
   * @param expiresAt Novo vencimento do refresh token.
   * @returns true se exatamente uma sessão foi atualizada. Retorna false se a sessão perdeu
   *   a vigência ou o hash deixou de corresponder.
   * @throws Propaga falhas de atualização no banco de dados.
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
   * Registra a revogação apenas enquanto a sessão estiver ativa.
   *
   * @param id Identificador da sessão que deve perder o acesso.
   * @param now Instante UTC usado para verificar a vigência e registrar a revogação.
   * @returns true se a sessão foi revogada ou false se não existir ou já estiver inativa.
   * @throws Propaga falhas de atualização no banco de dados.
   */
  async revoke(id: string, now: Date): Promise<boolean> {
    const { count } = await this.prismaService.authSession.updateMany({
      where: { id, ...this.activeAt(now) },
      data: { revokedAtUtc: now },
    });
    return count === 1;
  }

  /**
   * Verifica se o ID apresentado no JWT ainda corresponde a uma sessão ativa.
   *
   * @param id Identificador extraído do access token.
   * @param now Instante UTC de referência para os dois prazos da sessão.
   * @returns true se a sessão existir, estiver vigente e não tiver sido revogada.
   * @throws Propaga falhas de consulta ao banco de dados.
   */
  async isActive(id: string, now: Date): Promise<boolean> {
    const session = await this.prismaService.authSession.findFirst({
      where: { id, ...this.activeAt(now) },
      select: { id: true },
    });
    return session !== null;
  }

  /**
   * Exclui os registros revogados e aqueles que atingiram o limite absoluto ou o vencimento
   * do refresh token.
   *
   * @param now Instante UTC usado para selecionar as sessões inativas.
   * @returns Quantidade de registros removidos, inclusive zero quando todos estão ativos.
   * @throws Propaga falhas de exclusão no banco de dados.
   */
  async deleteInactive(now: Date): Promise<number> {
    const { count } = await this.prismaService.authSession.deleteMany({
      where: { NOT: this.activeAt(now) },
    });
    return count;
  }

  /**
   * Define a vigência usada nas operações condicionais e, por exclusão, na limpeza.
   *
   * @param now Instante UTC em que a sessão precisa estar ativa.
   * @returns Filtro para sessões sem revogação e com ambos os vencimentos no futuro.
   */
  private activeAt(now: Date): Prisma.AuthSessionWhereInput {
    return {
      revokedAtUtc: null,
      refreshTokenExpiresAtUtc: { gt: now },
      absoluteExpiresAtUtc: { gt: now },
    };
  }
}
