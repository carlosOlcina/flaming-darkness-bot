import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient, createPrismaAdapter } from '@flaming-darkness/database';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({ adapter: createPrismaAdapter(process.env.DATABASE_URL) });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      await this.$queryRaw`SELECT 1 AS value`;
    } catch {
      try {
        await this.$disconnect();
      } catch {
        throw new Error('PostgreSQL connection unavailable and cleanup failed');
      }
      throw new Error('PostgreSQL connection unavailable');
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.$disconnect();
    } catch {
      throw new Error('PostgreSQL connection could not be closed');
    }
  }
}
