ALTER TABLE "plan_versions"
ADD COLUMN "registryVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "pageEntitlementKeys" JSONB NOT NULL DEFAULT '[]';
