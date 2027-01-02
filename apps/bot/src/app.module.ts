import { Module, type DynamicModule } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { type DiscordConfig } from './discord/discord.config.js';
import { DiscordModule } from './discord/discord.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import type { AuthConfig } from './auth/auth.config.js';
import { CompositionModule } from './composition/composition.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {
  static register(config: DiscordConfig, auth: AuthConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        DiscordModule.register(config),
        CompositionModule.register(AuthModule.register(auth)),
      ],
    };
  }
}
