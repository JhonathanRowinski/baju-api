import { Module } from '@nestjs/common';

import { DeviceDetectionService } from './device-detection.service';
import { IpGeolocationService } from './ip-geolocation.service';
import { ClientIpService } from './client-ip.service';
import { ClientInfoService } from './client-info.service';

/** Disponibiliza as informações do cliente e o suporte a proxies do Express. */
@Module({
  providers: [
    ClientInfoService,
    ClientIpService,
    IpGeolocationService,
    DeviceDetectionService,
  ],
  exports: [ClientInfoService, ClientIpService],
})
export class ClientInfoModule {}
