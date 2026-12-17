BEGIN;

DO $$
DECLARE
  spec RECORD;
BEGIN
  FOR spec IN
    SELECT * FROM (VALUES
      ('portal_users', 'portal_users_public_id_seq'),
      ('plans', 'plans_public_id_seq'),
      ('plan_versions', 'plan_versions_public_id_seq'),
      ('tenants', 'tenants_public_id_seq'),
      ('tenant_onboarding_states', 'tenant_onboarding_states_public_id_seq'),
      ('subscriptions', 'subscriptions_public_id_seq'),
      ('invoices', 'invoices_public_id_seq'),
      ('credit_notes', 'credit_notes_public_id_seq'),
      ('payments', 'payments_public_id_seq'),
      ('payment_proofs', 'payment_proofs_public_id_seq'),
      ('customer_advance_accounts', 'customer_advance_accounts_public_id_seq'),
      ('customer_advance_entries', 'customer_advance_entries_public_id_seq'),
      ('refund_records', 'refund_records_public_id_seq'),
      ('payment_reversals', 'payment_reversals_public_id_seq'),
      ('payment_accounts', 'payment_accounts_public_id_seq'),
      ('internal_account_transfers', 'internal_account_transfers_public_id_seq')
    ) AS entries(table_name, sequence_name)
  LOOP
    EXECUTE format('CREATE SEQUENCE %I START WITH 100001 MINVALUE 100001 MAXVALUE 999999 NO CYCLE', spec.sequence_name);
    EXECUTE format('ALTER TABLE %I ADD COLUMN "publicId" INTEGER', spec.table_name);
    EXECUTE format(
      'WITH ranked AS (SELECT id, (100000 + ROW_NUMBER() OVER (ORDER BY "createdAt" ASC, id ASC))::INTEGER AS assigned_id FROM %I) UPDATE %I target SET "publicId" = ranked.assigned_id FROM ranked WHERE target.id = ranked.id',
      spec.table_name, spec.table_name
    );
    EXECUTE format(
      'SELECT setval(%L, GREATEST(COALESCE(MAX("publicId"), 100001), 100001), COUNT(*) > 0) FROM %I',
      spec.sequence_name, spec.table_name
    );
    EXECUTE format('ALTER TABLE %I ALTER COLUMN "publicId" SET DEFAULT nextval(%L::regclass), ALTER COLUMN "publicId" SET NOT NULL', spec.table_name, spec.sequence_name);
    EXECUTE format('ALTER SEQUENCE %I OWNED BY %I."publicId"', spec.sequence_name, spec.table_name);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I UNIQUE ("publicId")', spec.table_name, spec.table_name || '_public_id_key');
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK ("publicId" BETWEEN 100001 AND 999999)', spec.table_name, spec.table_name || '_public_id_range');
  END LOOP;
END $$;

COMMIT;
