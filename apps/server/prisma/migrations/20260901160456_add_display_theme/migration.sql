-- CreateTable
CREATE TABLE "DisplayTheme" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "backgroundImageUrl" TEXT,
    "primaryColor" TEXT,
    "secondaryColor" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisplayTheme_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DisplayTheme_tournamentId_idx" ON "DisplayTheme"("tournamentId");

-- AddForeignKey
ALTER TABLE "DisplayTheme" ADD CONSTRAINT "DisplayTheme_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
