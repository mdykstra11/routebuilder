-- CreateTable
CREATE TABLE "ClientMailingList" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "thanksioListId" TEXT NOT NULL,
    "thanksioListName" TEXT NOT NULL,
    "neighborsCount" INTEGER NOT NULL DEFAULT 15,
    "postcardCountPerNeighbor" INTEGER NOT NULL DEFAULT 3,
    "costPerCard" REAL NOT NULL DEFAULT 0.75,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ClientMailingList_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
