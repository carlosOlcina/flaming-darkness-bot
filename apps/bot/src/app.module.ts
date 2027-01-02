import { Module, type DynamicModule } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { type DiscordConfig } from './discord/discord.config.js';
import { DiscordModule } from './discord/discord.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {
  static register(config: DiscordConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [DiscordModule.register(config)],
    };
  }
}
