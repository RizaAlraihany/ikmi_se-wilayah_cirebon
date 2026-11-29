-- Store one opaque retry key per public membership form instance.
-- Existing registrations remain unchanged and continue to have a null key.
ALTER TABLE "registrations"
  ADD COLUMN IF NOT EXISTS "submit_token_hash" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "registrations_submit_token_hash_key"
  ON "registrations"("submit_token_hash");
