#!/bin/sh
set -eu

cd /workspace/apps/bot
node --input-type=module -e '
import { requireDatabaseUrl } from "@flaming-darkness/database";
try {
  requireDatabaseUrl(process.env.DATABASE_URL);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}'

cd /workspace/packages/database
unset PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK
echo 'Applying database migrations...'
if node node_modules/prisma/build/index.js migrate deploy --config prisma.config.ts; then
  echo 'Database migrations completed.'
else
  status=$?
  echo 'Database migration deployment failed.' >&2
  exit "$status"
fi

cd /workspace/apps/bot
exec "$@"
