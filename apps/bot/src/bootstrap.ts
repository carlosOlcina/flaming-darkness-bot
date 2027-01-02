import { ConsoleLogger, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { readDiscordConfig } from './discord/discord.config.js';
import { DiscordLogger } from './discord/discord-logger.js';
import { readAuthConfig } from './auth/auth.config.js';

export async function bootstrap(
  env: NodeJS.ProcessEnv,
): Promise<INestApplication> {
  const config = readDiscordConfig(env);
  const auth = readAuthConfig(env, config);
  let app: INestApplication | undefined;
  try {
    app = await NestFactory.create(AppModule.register(config, auth), {
      abortOnError: false,
      logger:
        config.mode === 'real'
          ? new DiscordLogger(
              config.token,
              ...(auth.mode === 'real' ? [auth.clientSecret] : []),
            )
          : new ConsoleLogger(),
    });
    app.enableShutdownHooks();
    await app.listen(env.PORT ?? 3000);
    return app;
  } catch {
    try {
      await app?.close();
    } catch {
      throw new Error('Backend startup failed and cleanup failed');
    }
    throw new Error('Backend startup failed before HTTP became available');
  }
}
