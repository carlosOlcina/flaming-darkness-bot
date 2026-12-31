import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Post,
} from '@nestjs/common';
import { isDiscordGuildId } from './discord.config.js';
import {
  DiscordInteractionService,
  type DiscordInteractionResult,
} from './discord-interaction.service.js';

@Controller('discord/mock/interactions')
export class DiscordMockController {
  constructor(
    @Inject(DiscordInteractionService)
    private readonly interactions: DiscordInteractionService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  handle(@Body() body: unknown): DiscordInteractionResult {
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      !('command' in body) ||
      body.command !== 'ping' ||
      !('guildId' in body) ||
      (body.guildId !== null && !isDiscordGuildId(body.guildId))
    ) {
      throw new BadRequestException(
        'Expected command ping and a guild ID or null',
      );
    }

    const result = this.interactions.handlePing(body.guildId);
    if (result.status === 'forbidden') {
      throw new HttpException(result, HttpStatus.FORBIDDEN);
    }
    return result;
  }
}
