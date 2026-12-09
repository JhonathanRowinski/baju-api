import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { isIP } from 'node:net';
import { parse, parseCIDR } from 'ipaddr.js';

type IpRange = ReturnType<typeof parseCIDR>;

/** Identifica o IP de origem respeitando a cadeia de proxies confiáveis. */
@Injectable()
export class ClientIpService {
  private readonly logger = new Logger(ClientIpService.name);
  private readonly trustedRanges: IpRange[];

  constructor(configService: ConfigService) {
    const proxies = configService.getOrThrow<string[]>('TRUSTED_PROXIES');
    this.trustedRanges = proxies.flatMap((proxy) => {
      const [address] = proxy.split('/');
      const family = isIP(address);
      if (!family) {
        this.logger.warn('Entrada inválida em TRUSTED_PROXIES ignorada.');
        return [];
      }

      try {
        return [
          parseCIDR(
            proxy.includes('/') ? proxy : `${proxy}/${family === 4 ? 32 : 128}`,
          ),
        ];
      } catch {
        this.logger.warn('Intervalo inválido em TRUSTED_PROXIES ignorado.');
        return [];
      }
    });
  }

  /**
   * Indica se o endereço pode encaminhar informações sobre a conexão original.
   *
   * @param address Endereço observado na conexão ou na cadeia de proxies.
   * @returns Indicação de que o endereço pertence a uma rede autorizada.
   */
  isTrustedProxy(address: string): boolean {
    if (!isIP(address)) {
      return false;
    }

    const ip = parse(address);
    return this.trustedRanges.some(
      ([network, bits]) =>
        ip.kind() === network.kind() && ip.match(network, bits),
    );
  }

  /**
   * Usa o IP do socket como referência e consulta a cadeia encaminhada
   * quando a conexão imediata vem de um proxy confiável.
   *
   * @param request Requisição com informações do socket e dos cabeçalhos.
   * @returns Endereço normalizado ou null se o socket não informar um IP válido.
   */
  getClientIp(request: Request): string | null {
    const remote = request.socket.remoteAddress;
    if (!remote || !isIP(remote)) {
      return null;
    }
    if (!this.isTrustedProxy(remote)) {
      return parse(remote).toString();
    }

    const forwarded = request.headers['x-forwarded-for'];
    const addresses = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
      ?.split(',')
      .map((address) => address.trim())
      .filter(Boolean);

    if (!addresses?.length) {
      return parse(remote).toString();
    }

    if (addresses.every((address) => isIP(address))) {
      return parse(request.ip ?? remote).toString();
    }

    const leftmost = addresses[0];
    const nearestUntrusted = addresses
      .reverse()
      .find((address) => isIP(address) && !this.isTrustedProxy(address));
    return parse(
      nearestUntrusted ?? (isIP(leftmost) ? leftmost : remote),
    ).toString();
  }
}
