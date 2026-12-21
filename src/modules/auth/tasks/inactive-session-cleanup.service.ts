import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { AuthSessionRepository } from '../repositories/auth-session.repository';

/** Intervalo de sete dias entre as chamadas da tarefa, em milissegundos. */
const CLEANUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Remove periodicamente os registros inativos. A rejeição de sessões vencidas ou revogadas
 * independe da execução dessa limpeza.
 */
@Injectable()
export class InactiveSessionCleanupService {
  private readonly logger = new Logger(InactiveSessionCleanupService.name);
  /** Evita limpezas simultâneas na mesma instância da API. */
  private running = false;

  /**
   * Conecta o agendamento à remoção de sessões inativas.
   *
   * @param authSessionRepository Aplica os critérios de expiração e revogação na exclusão.
   */
  constructor(private readonly authSessionRepository: AuthSessionRepository) {}

  /**
   * Exclui sessões inativas a cada intervalo, inclusive na primeira execução após sete
   * dias. Se uma limpeza ainda estiver em curso nesta instância, ignora a nova chamada.
   *
   * Registra falhas sem propagar a exceção e libera a próxima execução.
   */
  @Interval(CLEANUP_INTERVAL_MS)
  async cleanInactiveSessions(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;
    try {
      const count = await this.authSessionRepository.deleteInactive(new Date());
      this.logger.log(`Sessões inativas removidas: ${count}.`);
    } catch (error) {
      const type =
        error instanceof Error ? error.constructor.name : typeof error;
      this.logger.error(`Falha ao remover sessões inativas (${type}).`);
    } finally {
      this.running = false;
    }
  }
}
