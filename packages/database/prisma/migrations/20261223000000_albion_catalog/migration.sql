BEGIN;

-- CreateTable
CREATE TABLE "AlbionCatalogRelease" (
    "id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "sourceRevision" TEXT NOT NULL,
    "sourceFile" TEXT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlbionCatalogRelease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlbionCategory" (
    "code" TEXT NOT NULL,
    "parentCode" TEXT,
    "sortOrder" INTEGER,

    CONSTRAINT "AlbionCategory_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "AlbionCategoryTranslation" (
    "categoryCode" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "AlbionCategoryTranslation_pkey" PRIMARY KEY ("categoryCode","locale")
);

-- CreateTable
CREATE TABLE "EquipmentSlot" (
    "code" TEXT NOT NULL,

    CONSTRAINT "EquipmentSlot_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "AlbionItem" (
    "uniqueName" TEXT NOT NULL,
    "categoryCode" TEXT,
    "slotCode" TEXT,
    "tier" INTEGER,
    "enchantmentLevel" INTEGER,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenReleaseId" UUID NOT NULL,

    CONSTRAINT "AlbionItem_pkey" PRIMARY KEY ("uniqueName")
);

-- CreateTable
CREATE TABLE "AlbionItemTranslation" (
    "itemUniqueName" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "AlbionItemTranslation_pkey" PRIMARY KEY ("itemUniqueName","locale")
);

-- CreateTable
CREATE TABLE "AlbionSkill" (
    "uniqueName" TEXT NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenReleaseId" UUID NOT NULL,

    CONSTRAINT "AlbionSkill_pkey" PRIMARY KEY ("uniqueName")
);

-- CreateTable
CREATE TABLE "AlbionSkillTranslation" (
    "skillUniqueName" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "AlbionSkillTranslation_pkey" PRIMARY KEY ("skillUniqueName","locale")
);

-- CreateTable
CREATE TABLE "AlbionItemSkill" (
    "itemUniqueName" TEXT NOT NULL,
    "skillUniqueName" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "sortOrder" INTEGER,

    CONSTRAINT "AlbionItemSkill_pkey" PRIMARY KEY ("itemUniqueName","skillUniqueName","group")
);

-- CreateIndex
CREATE UNIQUE INDEX "AlbionCatalogRelease_source_sourceRevision_sourceFile_key" ON "AlbionCatalogRelease"("source", "sourceRevision", "sourceFile");

-- CreateIndex
CREATE INDEX "AlbionCategory_parentCode_idx" ON "AlbionCategory"("parentCode");

-- CreateIndex
CREATE INDEX "AlbionCategoryTranslation_locale_name_idx" ON "AlbionCategoryTranslation"("locale", "name");

-- CreateIndex
CREATE INDEX "AlbionItem_categoryCode_tier_enchantmentLevel_idx" ON "AlbionItem"("categoryCode", "tier", "enchantmentLevel");

-- CreateIndex
CREATE INDEX "AlbionItem_slotCode_tier_enchantmentLevel_idx" ON "AlbionItem"("slotCode", "tier", "enchantmentLevel");

-- CreateIndex
CREATE INDEX "AlbionItem_lastSeenReleaseId_idx" ON "AlbionItem"("lastSeenReleaseId");

-- CreateIndex
CREATE INDEX "AlbionItem_isAvailable_idx" ON "AlbionItem"("isAvailable");

-- CreateIndex
CREATE INDEX "AlbionItemTranslation_locale_name_idx" ON "AlbionItemTranslation"("locale", "name");

-- CreateIndex
CREATE INDEX "AlbionSkill_lastSeenReleaseId_idx" ON "AlbionSkill"("lastSeenReleaseId");

-- CreateIndex
CREATE INDEX "AlbionSkillTranslation_locale_name_idx" ON "AlbionSkillTranslation"("locale", "name");

-- CreateIndex
CREATE INDEX "AlbionItemSkill_skillUniqueName_idx" ON "AlbionItemSkill"("skillUniqueName");

-- AddForeignKey
ALTER TABLE "AlbionCategory" ADD CONSTRAINT "AlbionCategory_parentCode_fkey" FOREIGN KEY ("parentCode") REFERENCES "AlbionCategory"("code") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AlbionCategoryTranslation" ADD CONSTRAINT "AlbionCategoryTranslation_categoryCode_fkey" FOREIGN KEY ("categoryCode") REFERENCES "AlbionCategory"("code") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AlbionItem" ADD CONSTRAINT "AlbionItem_categoryCode_fkey" FOREIGN KEY ("categoryCode") REFERENCES "AlbionCategory"("code") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AlbionItem" ADD CONSTRAINT "AlbionItem_slotCode_fkey" FOREIGN KEY ("slotCode") REFERENCES "EquipmentSlot"("code") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AlbionItem" ADD CONSTRAINT "AlbionItem_lastSeenReleaseId_fkey" FOREIGN KEY ("lastSeenReleaseId") REFERENCES "AlbionCatalogRelease"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AlbionItemTranslation" ADD CONSTRAINT "AlbionItemTranslation_itemUniqueName_fkey" FOREIGN KEY ("itemUniqueName") REFERENCES "AlbionItem"("uniqueName") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AlbionSkill" ADD CONSTRAINT "AlbionSkill_lastSeenReleaseId_fkey" FOREIGN KEY ("lastSeenReleaseId") REFERENCES "AlbionCatalogRelease"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AlbionSkillTranslation" ADD CONSTRAINT "AlbionSkillTranslation_skillUniqueName_fkey" FOREIGN KEY ("skillUniqueName") REFERENCES "AlbionSkill"("uniqueName") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AlbionItemSkill" ADD CONSTRAINT "AlbionItemSkill_itemUniqueName_fkey" FOREIGN KEY ("itemUniqueName") REFERENCES "AlbionItem"("uniqueName") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AlbionItemSkill" ADD CONSTRAINT "AlbionItemSkill_skillUniqueName_fkey" FOREIGN KEY ("skillUniqueName") REFERENCES "AlbionSkill"("uniqueName") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- CheckConstraint
ALTER TABLE "AlbionCatalogRelease" ADD CONSTRAINT "AlbionCatalogRelease_sha256_check" CHECK ("sha256" ~ '^[0-9a-f]{64}$');
ALTER TABLE "AlbionCategory" ADD CONSTRAINT "AlbionCategory_parentCode_check" CHECK ("parentCode" <> "code");
ALTER TABLE "AlbionItem" ADD CONSTRAINT "AlbionItem_tier_check" CHECK ("tier" > 0);
ALTER TABLE "AlbionItem" ADD CONSTRAINT "AlbionItem_enchantmentLevel_check" CHECK ("enchantmentLevel" >= 0);

COMMIT;
