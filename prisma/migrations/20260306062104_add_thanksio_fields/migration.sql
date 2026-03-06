-- AlterTable
ALTER TABLE "Client" ADD COLUMN "thanksioSubAccountId" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ServiceTrigger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "serviceDate" DATETIME NOT NULL,
    "address1" TEXT NOT NULL,
    "address2" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "zipCode" TEXT NOT NULL,
    "campaignType" TEXT,
    "thanksioListId" TEXT,
    "thanksioListName" TEXT,
    "postcardOrderDate" DATETIME NOT NULL,
    "postcard1DeliveryDate" DATETIME NOT NULL,
    "postcard2DeliveryDate" DATETIME NOT NULL,
    "postcard3DeliveryDate" DATETIME NOT NULL,
    "neighborsCount" INTEGER NOT NULL DEFAULT 15,
    "postcardCountPerNeighbor" INTEGER NOT NULL DEFAULT 3,
    "totalPostcards" INTEGER NOT NULL,
    "estimatedPostcardCost" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ServiceTrigger_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ServiceTrigger" ("address1", "address2", "campaignType", "city", "clientId", "createdAt", "estimatedPostcardCost", "id", "neighborsCount", "notes", "postcard1DeliveryDate", "postcard2DeliveryDate", "postcard3DeliveryDate", "postcardCountPerNeighbor", "postcardOrderDate", "serviceDate", "state", "status", "totalPostcards", "updatedAt", "zipCode") SELECT "address1", "address2", "campaignType", "city", "clientId", "createdAt", "estimatedPostcardCost", "id", "neighborsCount", "notes", "postcard1DeliveryDate", "postcard2DeliveryDate", "postcard3DeliveryDate", "postcardCountPerNeighbor", "postcardOrderDate", "serviceDate", "state", "status", "totalPostcards", "updatedAt", "zipCode" FROM "ServiceTrigger";
DROP TABLE "ServiceTrigger";
ALTER TABLE "new_ServiceTrigger" RENAME TO "ServiceTrigger";
CREATE TABLE "new_ZipCampaign" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "zipCode" TEXT NOT NULL,
    "campaignType" TEXT,
    "thanksioListId" TEXT,
    "thanksioListName" TEXT,
    "metaCampaignName" TEXT,
    "metaAdSetName" TEXT,
    "startDate" DATETIME NOT NULL,
    "scheduledEndDate" DATETIME NOT NULL,
    "actualEndDate" DATETIME,
    "dailyAdBudget" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "totalTriggerCount" INTEGER NOT NULL DEFAULT 0,
    "lastTriggerDate" DATETIME,
    "extensionCount" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ZipCampaign_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ZipCampaign" ("actualEndDate", "campaignType", "clientId", "createdAt", "dailyAdBudget", "extensionCount", "id", "lastTriggerDate", "metaAdSetName", "metaCampaignName", "notes", "scheduledEndDate", "startDate", "status", "totalTriggerCount", "updatedAt", "zipCode") SELECT "actualEndDate", "campaignType", "clientId", "createdAt", "dailyAdBudget", "extensionCount", "id", "lastTriggerDate", "metaAdSetName", "metaCampaignName", "notes", "scheduledEndDate", "startDate", "status", "totalTriggerCount", "updatedAt", "zipCode" FROM "ZipCampaign";
DROP TABLE "ZipCampaign";
ALTER TABLE "new_ZipCampaign" RENAME TO "ZipCampaign";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
