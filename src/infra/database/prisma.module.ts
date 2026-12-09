import { Global, Module } from '@nestjs/common';

import { PrismaService } from './prisma.service';

/** Disponibiliza um único cliente Prisma aos repositórios da aplicação. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
