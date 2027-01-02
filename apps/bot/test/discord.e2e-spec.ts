import { type INestApplication } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import {
  Client,
  MessageFlags,
  REST,
  type ChatInputCommandInteraction,
} from 'discord.js';
import { Server } from 'node:net';
import request from 'supertest';
import { type App } from 'supertest/types.js';
import { type MockInstance } from 'vitest';
import { bootstrap } from '../src/bootstrap.js';
import { DiscordDiagnosticsService } from '../src/discord/discord-diagnostics.service.js';
import { DiscordInteractionService } from '../src/discord/discord-interaction.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const guildId = '123456789012345678';
const foreignGuild = '987654321098765432';
const token = 'synthetic-discord-token';
const forbidden = {
  status: 'forbidden',
  content: 'Este bot solo está disponible en el servidor autorizado.',
  ephemeral: true,
};
const mockEnv = {
  NODE_ENV: 'test',
  DISCORD_MODE: 'mock',
  DISCORD_GUILD_ID: guildId,
  DISCORD_ADMIN_ROLE_ID: '123456789012345679',
  WEB_ORIGIN: 'http://localhost:5173',
  PORT: '0',
};
const realEnv = {
  ...mockEnv,
  DISCORD_MODE: 'real',
  DISCORD_BOT_TOKEN: token,
  DISCORD_CLIENT_ID: '123456789012345680',
  DISCORD_CLIENT_SECRET: 'synthetic-oauth-secret',
};

function isolatePersistence() {
  vi.stubEnv('DATABASE_URL', 'postgresql://test:test@localhost/example');
  vi.spyOn(PrismaService.prototype, 'onModuleInit').mockResolvedValue();
  return vi
    .spyOn(PrismaService.prototype, 'onModuleDestroy')
    .mockResolvedValue();
}

function emitPing(client: Client, guild: string | null) {
  const reply = vi.fn().mockResolvedValue(undefined);
  const interaction = {
    commandName: 'ping',
    guildId: guild,
    isChatInputCommand: () => true,
    isAutocomplete: () => false,
    isContextMenuCommand: () => false,
    isMessageComponent: () => false,
    isModalSubmit: () => false,
    reply,
  };
  client.emit(
    'interactionCreate',
    interaction as unknown as ChatInputCommandInteraction,
  );
  return reply;
}

describe('Real Discord integration (isolated network)', () => {
  let app: INestApplication<App> | undefined;
  const register = vi.fn().mockResolvedValue(undefined);
  let client: Client;
  let login: MockInstance<Client['login']>;
  let rest: MockInstance<REST['request']>;
  let destroy: MockInstance<Client['destroy']>;

  beforeAll(async () => {
    isolatePersistence();
    rest = vi
      .spyOn(REST.prototype, 'request')
      .mockRejectedValue(new Error('Unexpected Discord request'));
    login = vi.spyOn(Client.prototype, 'login').mockImplementation(function (
      this: Client,
    ) {
      Object.defineProperty(this, 'application', {
        value: { partial: false, commands: { set: register } },
        configurable: true,
      });
      this.emit('clientReady', this as Client<true>);
      return Promise.resolve(token);
    });
    destroy = vi.spyOn(Client.prototype, 'destroy');
    app = await bootstrap(realEnv);
    client = app.get(Client);
  });

  afterAll(async () => {
    await app?.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('R1 R3 logs in through the real Necord module and starts HTTP', async () => {
    expect(login).toHaveBeenCalledExactlyOnceWith(token);
    await request(app!.getHttpServer()).get('/').expect(200, 'Hello World!');
  });

  it('R9 registers ping only in the authorized guild', async () => {
    await vi.waitFor(() => {
      expect(register).toHaveBeenCalledExactlyOnceWith(
        [expect.objectContaining({ name: 'ping' })],
        guildId,
      );
    });
    expect(rest).not.toHaveBeenCalled();
  });

  it('R10 delegates allowed ping and replies privately', async () => {
    const diagnostics = app!.get(DiscordDiagnosticsService);
    const ping = vi.spyOn(diagnostics, 'ping');
    const reply = emitPing(client, guildId);
    await vi.waitFor(() => {
      expect(reply).toHaveBeenCalledExactlyOnceWith({
        content: 'Pong!',
        flags: MessageFlags.Ephemeral,
      });
    });
    expect(ping).toHaveBeenCalledOnce();
    ping.mockRestore();
  });

  it.each([foreignGuild, null])(
    'R11 denies foreign and direct-message interactions before delegation (%s)',
    async (guild) => {
      const diagnostics = app!.get(DiscordDiagnosticsService);
      const ping = vi.spyOn(diagnostics, 'ping');
      const reply = emitPing(client, guild);
      await vi.waitFor(() => {
        expect(reply).toHaveBeenCalledExactlyOnceWith({
          content: forbidden.content,
          flags: MessageFlags.Ephemeral,
        });
      });
      expect(ping).not.toHaveBeenCalled();
      ping.mockRestore();
    },
  );

  it('R15 does not expose the mock route in real mode', async () => {
    await request(app!.getHttpServer())
      .post('/discord/mock/interactions')
      .send({ command: 'ping', guildId })
      .expect(404);
  });

  it('R2 destroys the Discord client on Nest shutdown', async () => {
    await app!.close();
    app = undefined;
    expect(destroy).toHaveBeenCalledOnce();
  });
});

describe('Simulated Discord integration', () => {
  let app: INestApplication<App>;
  let login: MockInstance<Client['login']>;
  let rest: MockInstance<REST['request']>;

  beforeAll(async () => {
    isolatePersistence();
    login = vi
      .spyOn(Client.prototype, 'login')
      .mockRejectedValue(new Error('Unexpected Discord login'));
    rest = vi
      .spyOn(REST.prototype, 'request')
      .mockRejectedValue(new Error('Unexpected Discord request'));
    app = await bootstrap(mockEnv);
  });

  afterAll(async () => {
    await app?.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('R3 preserves GET / in mock mode', async () => {
    await request(app.getHttpServer()).get('/').expect(200, 'Hello World!');
  });

  it('R12 R13 runs the mock flow without a Discord client or token', async () => {
    const dispatcher = vi.spyOn(
      app.get(DiscordInteractionService),
      'handlePing',
    );
    await request(app.getHttpServer())
      .post('/discord/mock/interactions')
      .send({ command: 'ping', guildId })
      .expect(200, { status: 'ok', content: 'Pong!', ephemeral: true });
    for (const guild of [foreignGuild, null]) {
      await request(app.getHttpServer())
        .post('/discord/mock/interactions')
        .send({ command: 'ping', guildId: guild })
        .expect(403, forbidden);
    }
    expect(dispatcher.mock.calls).toEqual([[guildId], [foreignGuild], [null]]);
    const modules = app.get(ModulesContainer);
    expect(
      [...modules.values()].some((module) => module.providers.has(Client)),
    ).toBe(false);
    expect(login).not.toHaveBeenCalled();
    expect(rest).not.toHaveBeenCalled();
    dispatcher.mockRestore();
  });

  it.each([
    undefined,
    [],
    { command: 'other', guildId },
    { command: 'ping' },
    { command: 'ping', guildId: 123 },
    { command: 'ping', guildId: 'invalid' },
  ])('R20 rejects malformed mock interaction %j', async (body) => {
    const dispatcher = vi.spyOn(
      app.get(DiscordInteractionService),
      'handlePing',
    );
    const call = request(app.getHttpServer()).post(
      '/discord/mock/interactions',
    );
    if (body !== undefined) call.send(body);
    await call.expect(400);
    expect(dispatcher).not.toHaveBeenCalled();
    dispatcher.mockRestore();
  });
});

describe('Discord startup failures', () => {
  let login: MockInstance<Client['login']>;
  let destroy: MockInstance<Client['destroy']>;
  let listen: MockInstance<Server['listen']>;
  let disconnectDatabase: MockInstance<PrismaService['onModuleDestroy']>;

  beforeEach(() => {
    disconnectDatabase = isolatePersistence();
    login = vi
      .spyOn(Client.prototype, 'login')
      .mockRejectedValue(new Error(`Login failed: ${token}`));
    destroy = vi.spyOn(Client.prototype, 'destroy');
    listen = vi.spyOn(Server.prototype, 'listen');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('R14 rejects mock outside development and test before starting HTTP', async () => {
    await expect(
      bootstrap({ ...mockEnv, NODE_ENV: 'production' }),
    ).rejects.toThrow('NODE_ENV');
    expect(login).not.toHaveBeenCalled();
    expect(listen).not.toHaveBeenCalled();
  });

  it('R1/R2/R30 refuses invalid OAuth startup configuration before HTTP or a Discord connection', async () => {
    await expect(
      bootstrap({ ...mockEnv, DISCORD_ADMIN_ROLE_ID: undefined }),
    ).rejects.toThrow('DISCORD_ADMIN_ROLE_ID');
    await expect(
      bootstrap({ ...realEnv, DISCORD_CLIENT_SECRET: undefined }),
    ).rejects.toThrow('DISCORD_CLIENT_SECRET');
    await expect(
      bootstrap({ ...realEnv, WEB_ORIGIN: 'http://web.example' }),
    ).rejects.toThrow('WEB_ORIGIN');
    expect(login).not.toHaveBeenCalled();
    expect(listen).not.toHaveBeenCalled();
  });

  it('R16 R17 aborts bootstrap if Discord login fails without exposing its token', async () => {
    const previousExitCode = process.exitCode;
    for (const [key, value] of Object.entries(realEnv)) vi.stubEnv(key, value);
    const stderr = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const stdoutWrites = vi.spyOn(process.stdout, 'write');
    const stderrWrites = vi.spyOn(process.stderr, 'write');
    try {
      await import('../src/main.js');
      expect(process.exitCode).toBe(1);
      expect(stderr).toHaveBeenCalledExactlyOnceWith('Backend startup failed');
      expect(JSON.stringify(stderr.mock.calls)).not.toContain(token);
      expect(JSON.stringify(stdoutWrites.mock.calls)).not.toContain(token);
      expect(JSON.stringify(stderrWrites.mock.calls)).not.toContain(token);
      expect(login).toHaveBeenCalledExactlyOnceWith(token);
      expect(destroy).toHaveBeenCalledOnce();
      expect(disconnectDatabase).toHaveBeenCalledOnce();
      expect(listen).not.toHaveBeenCalled();
    } finally {
      process.exitCode = previousExitCode;
    }
  });

  it('R17 redacts the token from Necord command registration diagnostics and stack', async () => {
    const registrationError = new Error(
      `Registration transport failed: ${token}`,
    );
    registrationError.stack = `Synthetic registration stack: ${token}`;
    const register = vi.fn().mockRejectedValue(registrationError);
    const clientError = vi.fn();
    login.mockImplementation(function (this: Client) {
      Object.defineProperty(this, 'application', {
        value: { partial: false, commands: { set: register } },
        configurable: true,
      });
      this.once('error', clientError);
      this.emit('clientReady', this as Client<true>);
      return Promise.resolve(token);
    });

    const stdoutWrites = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const stderrWrites = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true);
    let app: INestApplication<App> | undefined;
    try {
      app = await bootstrap(realEnv);
      await vi.waitFor(() => {
        expect(register).toHaveBeenCalledExactlyOnceWith(
          [expect.objectContaining({ name: 'ping' })],
          guildId,
        );
        expect(clientError).toHaveBeenCalledExactlyOnceWith(registrationError);
        expect(JSON.stringify(stderrWrites.mock.calls)).toContain(
          'Discord client operation failed',
        );
      });
      const stderr = JSON.stringify(stderrWrites.mock.calls);
      expect(stderr).toContain('Failed to register application commands');
      expect(stderr).toContain('Registration transport failed');
      expect(stderr).toContain('Synthetic registration stack');
      expect(stderr.includes(token)).toBe(false);
      expect(JSON.stringify(stdoutWrites.mock.calls).includes(token)).toBe(
        false,
      );
      await request(app.getHttpServer()).get('/').expect(200, 'Hello World!');
    } finally {
      await app?.close();
      stdoutWrites.mockRestore();
      stderrWrites.mockRestore();
    }
    expect(destroy).toHaveBeenCalledOnce();
    expect(disconnectDatabase).toHaveBeenCalledOnce();
  });
});
