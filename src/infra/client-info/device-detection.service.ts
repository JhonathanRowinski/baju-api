import { Injectable, Logger } from '@nestjs/common';
import DeviceDetector from 'node-device-detector';

/** Infere navegador, sistema e dispositivo a partir do User-Agent. */
@Injectable()
export class DeviceDetectionService {
  private readonly logger = new Logger(DeviceDetectionService.name);
  private readonly detector = new DeviceDetector();

  /**
   * Identifica navegador e sistema operacional e inclui o tipo de
   * dispositivo quando o detector consegue inferi-lo.
   *
   * @param userAgent Valor recebido no cabeçalho User-Agent.
   * @returns Dados detectados ou null se o User-Agent não for reconhecido.
   */
  detect(userAgent: string | undefined) {
    if (!userAgent?.trim()) {
      return null;
    }

    try {
      if (this.detector.parseBot(userAgent)?.name) {
        return null;
      }

      const { client, os, device } = this.detector.detect(userAgent);
      if (client?.type !== 'browser' || !client.name || !os?.name) {
        return null;
      }

      return {
        browser: client.name,
        browserVersion: client.version ?? null,
        operatingSystem: os.name,
        operatingSystemVersion: os.version ?? null,
        deviceType: device?.type || null,
      };
    } catch (error) {
      const type =
        error instanceof Error ? error.constructor.name : typeof error;
      this.logger.warn(`Falha na identificação do dispositivo (${type}).`);
      return null;
    }
  }
}
