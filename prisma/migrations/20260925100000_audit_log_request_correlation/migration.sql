-- Correlate audit records with the opaque ID generated for each HTTP request.
-- Nullable to keep historical rows and background/system events valid.
ALTER TABLE "audit_logs"
  ADD COLUMN IF NOT EXISTS "request_id" TEXT;

CREATE INDEX IF NOT EXISTS "audit_logs_request_id_idx"
  ON "audit_logs"("request_id");
