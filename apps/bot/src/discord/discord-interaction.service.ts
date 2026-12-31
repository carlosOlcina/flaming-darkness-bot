import { Inject, Injectable } from '@nestjs/common';
import { DISCORD_CONFIG, type DiscordConfig } from './discord.config.js';
import { DiscordDiagnosticsService } from './discord-diagnostics.service.js';

export type DiscordInteractionResult =
  | {
      readonly status: 'ok';
      readonly content: string;
      readonly ephemeral: true;
    }
  | {
      readonly status: 'forbidden';
      readonly content: string;
      readonly ephemeral: true;
    };

@Injectable()
export class DiscordInteractionService {
  constructor(
    @Inject(DISCORD_CONFIG) private readonly config: DiscordConfig,
    @Inject(DiscordDiagnosticsService)
    private readonly diagnostics: DiscordDiagnosticsService,
  ) {}

  handlePing(guildId: string | null | undefined): DiscordInteractionResult {
    if (guildId !== this.config.guildId) {
      return {
        status: 'forbidden',
        content: 'Este bot solo está disponible en el servidor autorizado.',
        ephemeral: true,
      };
    }
    return { status: 'ok', content: this.diagnostics.ping(), ephemeral: true };
  }
}
