-- Teacher attachment for a student's homework (served via /api/uploads).
ALTER TABLE "Homework" ADD COLUMN "fileUrl" TEXT;

-- Backfill from the old "Файл: /api/uploads/…" line in description.
UPDATE "Homework"
SET "fileUrl" = substring("description" from 'Файл: (/api/uploads/[^[:space:]]+)')
WHERE "fileUrl" IS NULL
  AND "description" LIKE '%Файл: /api/uploads/%';
