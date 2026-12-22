export function requireDatabaseUrl(value: string | undefined): string {
  if (!value?.trim()) {
    throw new Error('DATABASE_URL is required');
  }

  try {
    const url = new URL(value);
    if (
      !['postgresql:', 'postgres:'].includes(url.protocol) ||
      !url.hostname ||
      !decodeURIComponent(url.pathname.slice(1)).trim()
    ) {
      throw new Error('Invalid PostgreSQL URL');
    }
  } catch {
    throw new Error('DATABASE_URL is invalid');
  }

  return value;
}
