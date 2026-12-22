import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { requireDatabaseUrl } from './database-url.js';

const CONNECTION_TIMEOUT_MS = 5000;

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const connectionString = requireDatabaseUrl(process.env.DATABASE_URL);
    super({
      adapter: new PrismaPg({
        connectionString,
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      }),
    });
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
