-- Store one opaque retry key per public writing form instance.
-- Nullable so existing submissions remain valid and unchanged.
ALTER TABLE "karya_tulis"
  ADD COLUMN IF NOT EXISTS "idempotency_key" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "karya_tulis_idempotency_key_key"
  ON "karya_tulis"("idempotency_key");
