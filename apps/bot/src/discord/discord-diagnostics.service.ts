import { Injectable } from '@nestjs/common';

@Injectable()
export class DiscordDiagnosticsService {
  ping(): string {
    return 'Pong!';
  }
}
