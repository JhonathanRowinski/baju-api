import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { open, type CityResponse, type Reader } from 'maxmind';

const PRIVATE_NETWORKS = [
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '127.0.0.0/8',
  '0.0.0.0/8',
  '224.0.0.0/4',
  '240.0.0.0/4',
  'fc00::/7',
  'fe80::/10',
  'ff00::/8',
  '::1/128',
  '::/128',
].map((network) => ipaddr.parseCIDR(network));

/** Consulta a base DB-IP City Lite por meio de um leitor MMDB local. */
@Injectable()
export class IpGeolocationService implements OnModuleInit {
  private readonly logger = new Logger(IpGeolocationService.name);
  private reader?: Reader<CityResponse>;

  constructor(private readonly configService: ConfigService) {}

  /** Abre a base local durante a inicialização, quando disponível. */
  async onModuleInit(): Promise<void> {
    const path = this.configService.get<string>('GEOIP_DATABASE_PATH');
    if (!path) {
      this.logger.warn('DB-IP City Lite sem caminho configurado.');
      return;
    }

    try {
      const reader = await open<CityResponse>(path);
      if (reader.metadata.databaseType !== 'DBIP-City-Lite') {
        this.logger.warn(
          'O arquivo MMDB configurado não é uma base DB-IP City Lite.',
        );
        return;
      }

      this.reader = reader;
      this.logger.log('Base DB-IP City Lite carregada.');
    } catch (error) {
      const type =
        error instanceof Error ? error.constructor.name : typeof error;
      this.logger.warn(
        `Não foi possível carregar a base DB-IP City Lite (${type}).`,
      );
    }
  }

  /**
   * Consulta a base local por um IP público e retorna os dados geográficos.
   *
   * @param address Endereço IP usado na consulta.
   * @returns Localização ou null quando a base ou o IP não permitir a consulta.
   */
  locate(address: string | null) {
    if (!this.reader || !address || !isIP(address)) {
      return null;
    }

    const ip = ipaddr.process(address);
    const isPrivate = PRIVATE_NETWORKS.some(
      ([network, bits]) =>
        ip.kind() === network.kind() && ip.match(network, bits),
    );
    if (isPrivate) {
      return null;
    }

    try {
      const result = this.reader.get(ip.toString());
      if (!result) {
        return null;
      }

      const state = result.subdivisions?.at(-1);

      return {
        country: result.country?.names?.en ?? null,
        countryCode: result.country?.iso_code ?? null,
        state: state?.names?.en ?? null,
        stateCode: state?.iso_code ?? null,
        city: result.city?.names?.en ?? null,
      };
    } catch (error) {
      const type =
        error instanceof Error ? error.constructor.name : typeof error;
      this.logger.warn(`Falha em consulta à base DB-IP City Lite (${type}).`);
      return null;
    }
  }
}
