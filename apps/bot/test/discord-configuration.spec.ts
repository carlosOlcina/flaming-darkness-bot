import { readFileSync } from 'node:fs';

const read = (file: string): string =>
  readFileSync(new URL(file, import.meta.url), 'utf8');

describe('Discord configuration documentation', () => {
  it('R18 documents safe configuration', () => {
    const example = read('../.env.example');
    expect(example).toMatch(/^NODE_ENV=development$/m);
    expect(example).toMatch(/^DISCORD_MODE=mock$/m);
    expect(example).toMatch(/^DISCORD_GUILD_ID=123456789012345678$/m);
    expect(example).toMatch(/^DISCORD_BOT_TOKEN=$/m);
    const botReadme = read('../README.md');
    const rootReadme = read('../../../README.md');
    for (const name of [
      'DISCORD_MODE',
      'DISCORD_GUILD_ID',
      'DISCORD_BOT_TOKEN',
    ]) {
      expect(botReadme).toContain(name);
      expect(rootReadme).toContain(name);
    }
    expect(botReadme).toContain('Invoke-RestMethod');
    expect(botReadme).toContain('curl --fail-with-body');
    expect(botReadme).toContain('DISCORD_MODE=real');
    expect(botReadme).toContain('DISCORD_MODE=mock');
  });

  it('discord-oauth-access-control R1, R12, R29, R30, R31, R32 document private settings and same-origin OAuth', () => {
    const example = read('../.env.example');
    expect(example).toMatch(/^DISCORD_ADMIN_ROLE_ID=123456789012345679$/m);
    expect(example).toMatch(/^DISCORD_CLIENT_ID=$/m);
    expect(example).toMatch(/^DISCORD_CLIENT_SECRET=$/m);
    expect(example).toMatch(/^WEB_ORIGIN=http:\/\/127\.0\.0\.1:5173$/m);
    const botReadme = read('../README.md');
    const rootReadme = read('../../../README.md');
    for (const name of [
      'DISCORD_ADMIN_ROLE_ID',
      'DISCORD_CLIENT_ID',
      'DISCORD_CLIENT_SECRET',
      'WEB_ORIGIN',
    ]) {
      expect(botReadme).toContain(name);
      expect(rootReadme).toContain(name);
    }
    for (const value of [
      '/api/auth/discord/login',
      '/api/auth/discord/callback',
      '/api/auth/me',
      '/api/auth/refresh',
      '/api/auth/logout',
      '/api/guild/permissions',
      '/api/:path*',
      'vercel.json',
      'HttpOnly',
      'SameSite=Lax',
      'Origin',
      'invalid-response',
      'Discord Developer Portal',
    ]) {
      expect(botReadme).toContain(value);
    }
  });
});
