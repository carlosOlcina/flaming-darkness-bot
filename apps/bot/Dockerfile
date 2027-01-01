FROM node:24.14.0-bookworm-slim@sha256:d8e448a56fc63242f70026718378bd4b00f8c82e78d20eefb199224a4d8e33d8 AS base

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace

FROM base AS workspace

RUN npm install --global pnpm@12.16.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/bot/package.json apps/bot/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/contracts/package.json packages/contracts/package.json

FROM workspace AS build

COPY apps/bot/ apps/bot/
COPY packages/database/ packages/database/
COPY packages/contracts/ packages/contracts/

RUN pnpm --filter bot... install --frozen-lockfile
RUN pnpm --filter bot build

FROM workspace AS production-dependencies

RUN pnpm --filter bot... install --prod --frozen-lockfile --ignore-scripts \
    && pnpm --filter bot... rebuild @prisma/engines prisma

FROM base AS runtime

ENV NODE_ENV=production

COPY --from=production-dependencies /workspace/node_modules ./node_modules
COPY --from=production-dependencies /workspace/apps/bot/node_modules ./apps/bot/node_modules
COPY --from=production-dependencies /workspace/packages/database/node_modules ./packages/database/node_modules
COPY --from=production-dependencies /workspace/packages/contracts/node_modules ./packages/contracts/node_modules
COPY --from=build /workspace/apps/bot/package.json ./apps/bot/package.json
COPY --from=build /workspace/apps/bot/dist ./apps/bot/dist
COPY --from=build /workspace/packages/database/package.json ./packages/database/package.json
COPY --from=build /workspace/packages/database/dist ./packages/database/dist
COPY --from=build /workspace/packages/contracts/package.json ./packages/contracts/package.json
COPY --from=build /workspace/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /workspace/packages/database/prisma.config.ts ./packages/database/prisma.config.ts
COPY --from=build /workspace/packages/database/prisma ./packages/database/prisma
COPY --chmod=755 apps/bot/scripts/docker-entrypoint.sh /usr/local/bin/backend-entrypoint

WORKDIR /workspace/apps/bot
USER node
EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/', { signal: AbortSignal.timeout(3000) }).then(response => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"]

ENTRYPOINT ["/usr/local/bin/backend-entrypoint"]
CMD ["node", "dist/main.js"]
