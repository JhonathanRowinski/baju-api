import { Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { DeviceDetectionService } from './device-detection.service';
import { IpGeolocationService } from './ip-geolocation.service';
import { ClientIpService } from './client-ip.service';

/** Reúne informações de rede, localização e dispositivo de uma requisição. */
@Injectable()
export class ClientInfoService {
  constructor(
    private readonly clientIpService: ClientIpService,
    private readonly ipGeolocationService: IpGeolocationService,
    private readonly deviceDetectionService: DeviceDetectionService,
  ) {}

  /**
   * Identifica o IP, consulta sua localização e analisa o User-Agent.
   *
   * @param request Requisição HTTP recebida do cliente.
   * @returns IP e metadados detectados, com null quando indisponíveis.
   */
  getClientInfo(request: Request) {
    const ipAddress = this.clientIpService.getClientIp(request);
    const location = this.ipGeolocationService.locate(ipAddress);
    const device = this.deviceDetectionService.detect(
      request.get('User-Agent'),
    );

    return { ipAddress, location, device };
  }
}
