import { ConsoleLogger, type LogLevel } from '@nestjs/common';

export class DiscordLogger extends ConsoleLogger {
  readonly #token: string;

  constructor(token: string) {
    super({ json: false });
    this.#token = token;
  }

  protected override formatMessage(
    logLevel: LogLevel,
    message: unknown,
    pidMessage: string,
    formattedLogLevel: string,
    contextMessage: string,
    timestampDiff: string,
    params?: Record<string, unknown>,
  ): string {
    const formatted = super.formatMessage(
      logLevel,
      message,
      pidMessage,
      formattedLogLevel,
      contextMessage,
      timestampDiff,
      params,
    );
    return this.redactToken(formatted);
  }

  protected override printStackTrace(stack: string): void {
    if (stack) {
      super.printStackTrace(this.redactToken(stack));
    }
  }

  private redactToken(text: string): string {
    return text.replaceAll(this.#token, '[REDACTED]');
  }
}
