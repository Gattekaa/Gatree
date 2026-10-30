-- Existing links keep their current display.
ALTER TABLE "Link" ADD COLUMN IF NOT EXISTS "productConfig" JSONB;
