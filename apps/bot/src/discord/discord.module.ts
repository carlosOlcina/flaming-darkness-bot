import { Module, type DynamicModule } from '@nestjs/common';
import { GatewayIntentBits } from 'discord.js';
import { NecordModule } from 'necord';
import { DISCORD_CONFIG, type DiscordConfig } from './discord.config.js';
import { DiscordDiagnosticsService } from './discord-diagnostics.service.js';
import { DiscordInteractionService } from './discord-interaction.service.js';
import { DiscordMockController } from './discord-mock.controller.js';
import { DiscordInteractions } from './discord.interactions.js';

@Module({})
export class DiscordModule {
  static register(config: DiscordConfig): DynamicModule {
    const providers = [
      { provide: DISCORD_CONFIG, useValue: config },
      DiscordDiagnosticsService,
      DiscordInteractionService,
    ];

    if (config.mode === 'mock') {
      return {
        module: DiscordModule,
        providers,
        controllers: [DiscordMockController],
      };
    }

    return {
      module: DiscordModule,
      imports: [
        NecordModule.forRoot({
          token: config.token,
          intents: [GatewayIntentBits.Guilds],
          development: [config.guildId],
        }),
      ],
      providers: [...providers, DiscordInteractions],
    };
  }
}
