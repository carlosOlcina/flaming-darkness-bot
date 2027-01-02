import 'dotenv/config';
import { bootstrap } from './bootstrap.js';
import { DiscordConfigurationError } from './discord/discord.config.js';

try {
  await bootstrap(process.env);
} catch (error) {
  const message =
    error instanceof DiscordConfigurationError
      ? error.message
      : 'Backend startup failed';
  console.error(message);
  process.exitCode = 1;
}
