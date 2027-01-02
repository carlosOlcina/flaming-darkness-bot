BEGIN;

CREATE TABLE "OAuthTransaction" (
  "stateHash" CHAR(64) PRIMARY KEY,
  "browserNonceHash" CHAR(64) NOT NULL,
  "codeVerifier" VARCHAR(128) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "OAuthTransaction_expiresAt_idx" ON "OAuthTransaction"("expiresAt");

CREATE TABLE "AuthSession" (
  "id" UUID PRIMARY KEY,
  "discordId" VARCHAR(20) NOT NULL REFERENCES "DiscordUser"("discordId") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "accessHash" CHAR(64) NOT NULL,
  "accessExpiresAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "revokedAt" TIMESTAMPTZ(3)
);
CREATE UNIQUE INDEX "AuthSession_accessHash_key" ON "AuthSession"("accessHash");
CREATE INDEX "AuthSession_discordId_idx" ON "AuthSession"("discordId");
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");

CREATE TABLE "AuthRefreshToken" (
  "tokenHash" CHAR(64) PRIMARY KEY,
  "sessionId" UUID NOT NULL REFERENCES "AuthSession"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "issuedAt" TIMESTAMPTZ(3) NOT NULL,
  "consumedAt" TIMESTAMPTZ(3)
);
CREATE INDEX "AuthRefreshToken_sessionId_idx" ON "AuthRefreshToken"("sessionId");
CREATE UNIQUE INDEX "AuthRefreshToken_one_active_generation" ON "AuthRefreshToken"("sessionId") WHERE "consumedAt" IS NULL;

CREATE TABLE "GuildPermissionConfiguration" (
  "guildId" VARCHAR(20) PRIMARY KEY,
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "policy" JSONB NOT NULL,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "updatedByDiscordId" VARCHAR(20) NOT NULL REFERENCES "DiscordUser"("discordId") ON DELETE RESTRICT ON UPDATE RESTRICT
);

COMMIT;
