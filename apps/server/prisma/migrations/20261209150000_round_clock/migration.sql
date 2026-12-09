ALTER TABLE "Round" ADD COLUMN "elapsedMilliseconds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "resumedAt" TIMESTAMP(3);

UPDATE "Round"
SET "elapsedMilliseconds" = LEAST("durationSeconds" * 1000, GREATEST(0,
    COALESCE(EXTRACT(EPOCH FROM (COALESCE("endedAt", "pausedAt") - "startedAt")) * 1000, 0)))::integer
WHERE "status" IN ('PAUSED', 'FINISHED');

UPDATE "Round" SET "resumedAt" = "startedAt" WHERE "status" = 'ONGOING';
