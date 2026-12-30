BEGIN;

-- CreateEnum
CREATE TYPE "CtaStatus" AS ENUM ('PENDING_PUBLICATION', 'OPEN', 'CANCELLED');

-- CreateTable
CREATE TABLE "DiscordUser" (
    "discordId" VARCHAR(20) NOT NULL,

    CONSTRAINT "DiscordUser_pkey" PRIMARY KEY ("discordId")
);

-- CreateTable
CREATE TABLE "Composition" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Composition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompositionParty" (
    "id" UUID NOT NULL,
    "compositionId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "CompositionParty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompositionRole" (
    "id" UUID NOT NULL,
    "compositionId" UUID NOT NULL,
    "partyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "CompositionRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompositionSlot" (
    "id" UUID NOT NULL,
    "compositionId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "CompositionSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cta" (
    "id" UUID NOT NULL,
    "compositionId" UUID NOT NULL,
    "organizerDiscordId" VARCHAR(20) NOT NULL,
    "name" TEXT NOT NULL,
    "scheduledAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "CtaStatus" NOT NULL DEFAULT 'PENDING_PUBLICATION',
    "discordChannelId" VARCHAR(20),
    "discordMessageId" VARCHAR(20),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CtaSignup" (
    "ctaId" UUID NOT NULL,
    "compositionId" UUID NOT NULL,
    "slotId" UUID NOT NULL,
    "playerDiscordId" VARCHAR(20) NOT NULL,
    "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CtaSignup_pkey" PRIMARY KEY ("ctaId","playerDiscordId")
);

-- CreateIndex
CREATE UNIQUE INDEX "CompositionParty_id_compositionId_key" ON "CompositionParty"("id", "compositionId");

-- CreateIndex
CREATE UNIQUE INDEX "CompositionParty_compositionId_position_key" ON "CompositionParty"("compositionId", "position");

-- CreateIndex
CREATE INDEX "CompositionRole_partyId_compositionId_idx" ON "CompositionRole"("partyId", "compositionId");

-- CreateIndex
CREATE UNIQUE INDEX "CompositionRole_id_compositionId_key" ON "CompositionRole"("id", "compositionId");

-- CreateIndex
CREATE UNIQUE INDEX "CompositionRole_partyId_position_key" ON "CompositionRole"("partyId", "position");

-- CreateIndex
CREATE INDEX "CompositionSlot_roleId_compositionId_idx" ON "CompositionSlot"("roleId", "compositionId");

-- CreateIndex
CREATE UNIQUE INDEX "CompositionSlot_id_compositionId_key" ON "CompositionSlot"("id", "compositionId");

-- CreateIndex
CREATE UNIQUE INDEX "CompositionSlot_roleId_position_key" ON "CompositionSlot"("roleId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Cta_discordMessageId_key" ON "Cta"("discordMessageId");

-- CreateIndex
CREATE INDEX "Cta_compositionId_idx" ON "Cta"("compositionId");

-- CreateIndex
CREATE INDEX "Cta_organizerDiscordId_idx" ON "Cta"("organizerDiscordId");

-- CreateIndex
CREATE INDEX "Cta_status_scheduledAt_idx" ON "Cta"("status", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "Cta_id_compositionId_key" ON "Cta"("id", "compositionId");

-- CreateIndex
CREATE INDEX "CtaSignup_playerDiscordId_idx" ON "CtaSignup"("playerDiscordId");

-- CreateIndex
CREATE INDEX "CtaSignup_slotId_compositionId_idx" ON "CtaSignup"("slotId", "compositionId");

-- CreateIndex
CREATE INDEX "CtaSignup_ctaId_compositionId_idx" ON "CtaSignup"("ctaId", "compositionId");

-- CreateIndex
CREATE UNIQUE INDEX "CtaSignup_ctaId_slotId_key" ON "CtaSignup"("ctaId", "slotId");

-- AddForeignKey
ALTER TABLE "CompositionParty" ADD CONSTRAINT "CompositionParty_compositionId_fkey" FOREIGN KEY ("compositionId") REFERENCES "Composition"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CompositionRole" ADD CONSTRAINT "CompositionRole_partyId_compositionId_fkey" FOREIGN KEY ("partyId", "compositionId") REFERENCES "CompositionParty"("id", "compositionId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CompositionSlot" ADD CONSTRAINT "CompositionSlot_roleId_compositionId_fkey" FOREIGN KEY ("roleId", "compositionId") REFERENCES "CompositionRole"("id", "compositionId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Cta" ADD CONSTRAINT "Cta_compositionId_fkey" FOREIGN KEY ("compositionId") REFERENCES "Composition"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Cta" ADD CONSTRAINT "Cta_organizerDiscordId_fkey" FOREIGN KEY ("organizerDiscordId") REFERENCES "DiscordUser"("discordId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CtaSignup" ADD CONSTRAINT "CtaSignup_ctaId_compositionId_fkey" FOREIGN KEY ("ctaId", "compositionId") REFERENCES "Cta"("id", "compositionId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CtaSignup" ADD CONSTRAINT "CtaSignup_slotId_compositionId_fkey" FOREIGN KEY ("slotId", "compositionId") REFERENCES "CompositionSlot"("id", "compositionId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CtaSignup" ADD CONSTRAINT "CtaSignup_playerDiscordId_fkey" FOREIGN KEY ("playerDiscordId") REFERENCES "DiscordUser"("discordId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Domain checks not expressible in the Prisma schema.
ALTER TABLE "DiscordUser" ADD CONSTRAINT "DiscordUser_discordId_check" CHECK ("discordId" ~ '^[1-9][0-9]{0,19}$');
ALTER TABLE "Composition" ADD CONSTRAINT "Composition_name_check" CHECK ("name" ~ '[^[:space:]]');
ALTER TABLE "CompositionParty" ADD CONSTRAINT "CompositionParty_name_check" CHECK ("name" ~ '[^[:space:]]');
ALTER TABLE "CompositionParty" ADD CONSTRAINT "CompositionParty_position_check" CHECK ("position" > 0);
ALTER TABLE "CompositionRole" ADD CONSTRAINT "CompositionRole_name_check" CHECK ("name" ~ '[^[:space:]]');
ALTER TABLE "CompositionRole" ADD CONSTRAINT "CompositionRole_position_check" CHECK ("position" > 0);
ALTER TABLE "CompositionSlot" ADD CONSTRAINT "CompositionSlot_position_check" CHECK ("position" > 0);
ALTER TABLE "Cta" ADD CONSTRAINT "Cta_name_check" CHECK ("name" ~ '[^[:space:]]');
ALTER TABLE "Cta" ADD CONSTRAINT "Cta_discordChannelId_check" CHECK ("discordChannelId" ~ '^[1-9][0-9]{0,19}$');
ALTER TABLE "Cta" ADD CONSTRAINT "Cta_discordMessageId_check" CHECK ("discordMessageId" ~ '^[1-9][0-9]{0,19}$');
ALTER TABLE "Cta" ADD CONSTRAINT "Cta_message_requires_channel_check" CHECK ("discordMessageId" IS NULL OR "discordChannelId" IS NOT NULL);

COMMIT;
