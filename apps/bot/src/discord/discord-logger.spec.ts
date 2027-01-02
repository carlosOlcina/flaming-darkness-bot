import { DiscordLogger } from './discord-logger.js';

describe('Discord logger', () => {
  it('R17 redacts literal tokens from formatted messages and preserves diagnostics', () => {
    const token = 'synthetic.token+$';
    const logger = new DiscordLogger(token);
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
      expect(errors).not.toContain(token);
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
  });
});
