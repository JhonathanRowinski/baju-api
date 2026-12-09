import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { AuthSessionRepository } from '../repositories/auth-session.repository';

const CLEANUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

/** Remove sessões inativas periodicamente durante a execução da API. */
@Injectable()
export class InactiveSessionCleanupService {
  private readonly logger = new Logger(InactiveSessionCleanupService.name);
  private running = false;

  constructor(private readonly authSessionRepository: AuthSessionRepository) {}

  /**
   * Remove sessões revogadas ou expiradas após o intervalo inicial.
   * Evita execuções sobrepostas e preserva o agendamento após falhas.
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
