import { DiscordDiagnosticsService } from './discord-diagnostics.service.js';
import { DiscordInteractionService } from './discord-interaction.service.js';

const guildId = '123456789012345678';

describe('Discord interaction service', () => {
  it('R10 R12 delegates allowed ping and replies privately', () => {
    const diagnostics = new DiscordDiagnosticsService();
    const ping = vi.spyOn(diagnostics, 'ping');
    const service = new DiscordInteractionService(
      { mode: 'mock', guildId },
      diagnostics,
    );
    expect(service.handlePing(guildId)).toEqual({
      status: 'ok',
      content: 'Pong!',
      ephemeral: true,
    });
    expect(ping).toHaveBeenCalledOnce();
    ping.mockReturnValue('Service response');
    expect(service.handlePing(guildId).content).toBe('Service response');
  });

  it.each(['987654321098765432', null, undefined, 'invalid'])(
    'R11 denies foreign and direct-message interactions before delegation (%s)',
    (foreignGuild) => {
      const diagnostics = new DiscordDiagnosticsService();
      const ping = vi.spyOn(diagnostics, 'ping');
      const service = new DiscordInteractionService(
        { mode: 'mock', guildId },
        diagnostics,
      );
      expect(service.handlePing(foreignGuild)).toEqual({
        status: 'forbidden',
        content: 'Este bot solo está disponible en el servidor autorizado.',
        ephemeral: true,
      });
      expect(ping).not.toHaveBeenCalled();
    },
  );
});
