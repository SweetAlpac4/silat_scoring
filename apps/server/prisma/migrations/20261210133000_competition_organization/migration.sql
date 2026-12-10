CREATE TABLE "CompetitionMember" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "areaId" TEXT,
    "inviteKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CompetitionMember_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CompetitionMember_inviteKey_key" ON "CompetitionMember"("inviteKey");
CREATE UNIQUE INDEX "CompetitionMember_competitionId_userId_key" ON "CompetitionMember"("competitionId", "userId");
CREATE INDEX "CompetitionMember_userId_idx" ON "CompetitionMember"("userId");

ALTER TABLE "CompetitionMember" ADD CONSTRAINT "CompetitionMember_competitionId_fkey"
    FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompetitionMember" ADD CONSTRAINT "CompetitionMember_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "competition_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
