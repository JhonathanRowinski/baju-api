import {
  Injectable,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/** Compartilha o cliente Prisma e acompanha o ciclo de vida da aplicação. */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnApplicationShutdown
{
  /** Confirma a conexão com o banco durante a inicialização. */
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /** Encerra as conexões do cliente durante o desligamento. */
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
