-- CreateTable
CREATE TABLE "competition_user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "competition_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "competition_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "competition_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "competition_verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_rate_limit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "lastRequest" BIGINT NOT NULL,

    CONSTRAINT "competition_rate_limit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Competition" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "displayKey" TEXT,
    "finalizedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Competition_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "competition_user_email_key" ON "competition_user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "competition_session_token_key" ON "competition_session"("token");

-- CreateIndex
CREATE INDEX "competition_session_userId_idx" ON "competition_session"("userId");

-- CreateIndex
CREATE INDEX "competition_account_userId_idx" ON "competition_account"("userId");

-- CreateIndex
CREATE INDEX "competition_verification_identifier_idx" ON "competition_verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "competition_rate_limit_key_key" ON "competition_rate_limit"("key");

-- CreateIndex
CREATE UNIQUE INDEX "Competition_displayKey_key" ON "Competition"("displayKey");

-- CreateIndex
CREATE INDEX "Competition_ownerId_updatedAt_idx" ON "Competition"("ownerId", "updatedAt");

-- AddForeignKey
ALTER TABLE "competition_session" ADD CONSTRAINT "competition_session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "competition_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_account" ADD CONSTRAINT "competition_account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "competition_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Competition" ADD CONSTRAINT "Competition_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "competition_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
