CREATE TABLE "SicorArena" (
  "id" INTEGER NOT NULL PRIMARY KEY,
  "match" JSONB NOT NULL,
  "judgeKeys" TEXT[]
);

CREATE TABLE "SicorScoreEvent" (
  "id" UUID NOT NULL PRIMARY KEY,
  "matchId" UUID NOT NULL,
  "ordinal" BIGSERIAL NOT NULL UNIQUE,
  "event" JSONB NOT NULL
);
CREATE INDEX "SicorScoreEvent_matchId_ordinal_idx" ON "SicorScoreEvent" ("matchId", "ordinal");

CREATE TABLE "SicorResult" (
  "id" UUID NOT NULL PRIMARY KEY,
  "finishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "match" JSONB NOT NULL
);

CREATE TABLE "SicorJudgePresence" (
  "seat" INTEGER NOT NULL PRIMARY KEY,
  "lastSeenAt" TIMESTAMP(3) NOT NULL
);
