import { DiscordLogger } from './discord-logger.js';

describe('Discord logger', () => {
  it('R17/R32 redacts literal Discord bot and OAuth secrets from messages and diagnostics', () => {
    const token = 'synthetic.token+$';
    const oauthSecret = 'synthetic-client-secret';
    const logger = new DiscordLogger(token, oauthSecret);
    logger.setLogLevels(['log', 'error', 'warn', 'debug', 'verbose', 'fatal']);
    const stdout = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const stderr = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true);

    try {
      logger.log('Backend startup in progress', 'Bootstrap');
      logger.warn({ diagnostic: `Warning: ${token}` }, 'Discord');
      logger.debug(`Debug: ${token}`, 'Discord');
      logger.warn(`OAuth failure: ${oauthSecret}`, 'Discord');
      logger.error(
        `Registration failed: ${token} ${token}`,
        `Stack trace diagnostic: ${token}`,
        'Discord',
      );

      const standard = JSON.stringify(stdout.mock.calls);
      const errors = JSON.stringify(stderr.mock.calls);
      expect(standard).toContain('Backend startup in progress');
      expect(standard).toContain('Warning: [REDACTED]');
      expect(standard).toContain('Debug: [REDACTED]');
      expect(errors).toContain('Registration failed: [REDACTED] [REDACTED]');
      expect(errors).toContain('Stack trace diagnostic: [REDACTED]');
      expect(standard).not.toContain(token);
      expect(standard).not.toContain(oauthSecret);
      expect(standard).toContain('OAuth failure: [REDACTED]');
      expect(errors).not.toContain(token);
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
  });
});
