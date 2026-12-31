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
});
