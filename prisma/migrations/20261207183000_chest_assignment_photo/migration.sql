-- AlterTable: 10/20 chest assignments — photo + completion (no bank/cron)
ALTER TABLE "AssignmentIssue" ADD COLUMN "photoUrl" TEXT;
ALTER TABLE "AssignmentIssue" ADD COLUMN "completedAt" TIMESTAMP(3);

-- Existing rows (if any) need a placeholder before NOT NULL
UPDATE "AssignmentIssue" SET "photoUrl" = '' WHERE "photoUrl" IS NULL;

ALTER TABLE "AssignmentIssue" ALTER COLUMN "photoUrl" SET NOT NULL;

CREATE INDEX "AssignmentIssue_studentId_completedAt_idx" ON "AssignmentIssue"("studentId", "completedAt");
