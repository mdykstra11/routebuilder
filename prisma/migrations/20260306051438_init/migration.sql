-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "defaultDailyAdBudget" REAL NOT NULL DEFAULT 10,
    "postcardUnitCost" REAL NOT NULL DEFAULT 0.75,
    "monthlyPostcardBudget" REAL,
    "monthlyMetaBudget" REAL,
    "totalMonthlyBudget" REAL,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ServiceTrigger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "serviceDate" DATETIME NOT NULL,
    "address1" TEXT NOT NULL,
    "address2" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "zipCode" TEXT NOT NULL,
    "campaignType" TEXT NOT NULL,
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

-- CreateTable
CREATE TABLE "ZipCampaign" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "zipCode" TEXT NOT NULL,
    "campaignType" TEXT NOT NULL,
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

-- CreateTable
CREATE TABLE "ZipCampaignTrigger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "zipCampaignId" TEXT NOT NULL,
    "serviceTriggerId" TEXT NOT NULL,
    "causedExtension" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ZipCampaignTrigger_zipCampaignId_fkey" FOREIGN KEY ("zipCampaignId") REFERENCES "ZipCampaign" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ZipCampaignTrigger_serviceTriggerId_fkey" FOREIGN KEY ("serviceTriggerId") REFERENCES "ServiceTrigger" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BudgetSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "projectedPostcardCost" REAL NOT NULL DEFAULT 0,
    "projectedMetaCost" REAL NOT NULL DEFAULT 0,
    "projectedTotalCost" REAL NOT NULL DEFAULT 0,
    "actualPostcardCost" REAL,
    "actualMetaCost" REAL,
    "actualTotalCost" REAL,
    "remainingBudget" REAL,
    "budgetVariance" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BudgetSnapshot_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ActivityLog_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
