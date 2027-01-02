import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { CompositionDetails } from '@flaming-darkness/contracts';
import {
  CompositionCreateGuard,
  GuildAdminGuard,
  GuildMemberGuard,
  WebOriginGuard,
} from '../auth/auth.guards.js';
import { CompositionService } from './composition.service.js';

@Controller('api/guild/compositions')
export class CompositionController {
  constructor(
    @Inject(CompositionService)
    private readonly compositions: CompositionService,
  ) {}

  @Post()
  @UseGuards(WebOriginGuard, GuildMemberGuard, CompositionCreateGuard)
  create(@Body() body: unknown): Promise<CompositionDetails> {
    return this.compositions.create(body);
  }

  @Get()
  @UseGuards(GuildMemberGuard)
  list(): Promise<CompositionDetails[]> {
    return this.compositions.list();
  }

  @Get(':id')
  @UseGuards(GuildMemberGuard)
  get(@Param('id') id: string): Promise<CompositionDetails> {
    return this.compositions.get(id);
  }

  @Patch(':id')
  @UseGuards(WebOriginGuard, GuildMemberGuard, GuildAdminGuard)
  rename(
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<CompositionDetails> {
    return this.compositions.rename(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(WebOriginGuard, GuildMemberGuard, GuildAdminGuard)
  remove(@Param('id') id: string): Promise<void> {
    return this.compositions.remove(id);
  }
}
