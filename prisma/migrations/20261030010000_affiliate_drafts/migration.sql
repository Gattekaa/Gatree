CREATE TABLE "AffiliateDraft" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "publishedAt" TIMESTAMP(3),
  "publishedLinkId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AffiliateDraft_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AffiliateDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AffiliateDraft_userId_publishedAt_updatedAt_idx" ON "AffiliateDraft"("userId", "publishedAt", "updatedAt");
