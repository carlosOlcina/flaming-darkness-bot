import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { MessageFlags } from 'discord.js';
import {
  Context,
  On,
  SlashCommand,
  SlashCommandsService,
  type SlashCommandContext,
} from 'necord';
import { DiscordInteractionService } from './discord-interaction.service.js';
import { DISCORD_CONFIG, type DiscordConfig } from './discord.config.js';

@Injectable()
export class DiscordInteractions implements OnModuleInit {
  private readonly logger = new Logger(DiscordInteractions.name);

  constructor(
    @Inject(DiscordInteractionService)
    private readonly interactions: DiscordInteractionService,
    @Inject(DISCORD_CONFIG) private readonly config: DiscordConfig,
    @Inject(SlashCommandsService)
    private readonly commands: SlashCommandsService,
  ) {}

  onModuleInit(): void {
    // Login may emit clientReady before Necord's development-guild bootstrap hook.
    const ping = this.commands.get('ping');
    if (!ping) {
      throw new Error('Discord ping command metadata unavailable');
    }
    ping.setGuilds([this.config.guildId]);
  }

  @SlashCommand({ name: 'ping', description: 'Check the bot connection' })
  async ping(@Context() [interaction]: SlashCommandContext): Promise<void> {
    const result = this.interactions.handlePing(interaction.guildId);
    await interaction.reply({
      content: result.content,
      flags: MessageFlags.Ephemeral,
    });
  }

  @On('error')
  onError(): void {
    this.logger.error('Discord client operation failed');
  }
}
