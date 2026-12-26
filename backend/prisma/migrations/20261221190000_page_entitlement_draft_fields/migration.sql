ALTER TABLE "plan_draft_versions"
  ADD COLUMN "registryVersion" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "pageEntitlementKeys" JSONB NOT NULL DEFAULT '[]'::jsonb;
