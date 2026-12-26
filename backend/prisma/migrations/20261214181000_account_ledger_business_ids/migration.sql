BEGIN;
CREATE SEQUENCE account_ledger_entries_public_id_seq START WITH 100001 MINVALUE 100001 MAXVALUE 999999 NO CYCLE;
ALTER TABLE account_ledger_entries ADD COLUMN "publicId" INTEGER;
WITH ranked AS (
  SELECT id, (100000 + ROW_NUMBER() OVER (ORDER BY "createdAt" ASC, id ASC))::INTEGER AS assigned_id
  FROM account_ledger_entries
)
UPDATE account_ledger_entries target
SET "publicId" = ranked.assigned_id
FROM ranked
WHERE target.id = ranked.id;
SELECT setval('account_ledger_entries_public_id_seq', GREATEST(COALESCE(MAX("publicId"), 100001), 100001), COUNT(*) > 0)
FROM account_ledger_entries;
ALTER TABLE account_ledger_entries
  ALTER COLUMN "publicId" SET DEFAULT nextval('account_ledger_entries_public_id_seq'::regclass),
  ALTER COLUMN "publicId" SET NOT NULL,
  ADD CONSTRAINT account_ledger_entries_public_id_key UNIQUE ("publicId"),
  ADD CONSTRAINT account_ledger_entries_public_id_range CHECK ("publicId" BETWEEN 100001 AND 999999);
ALTER SEQUENCE account_ledger_entries_public_id_seq OWNED BY account_ledger_entries."publicId";
COMMIT;
