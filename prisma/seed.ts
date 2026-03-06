/**
 * Seed script — populates realistic sample data.
 * Demonstrates ZIP campaign extension logic across month boundaries.
 *
 * Run: npm run db:seed
 */

import { PrismaClient } from "@prisma/client";
import { addDays, format } from "date-fns";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// ─── Helpers ──────────────────────────────────────────────────────────────────

function d(dateStr: string): Date {
  return new Date(dateStr + "T12:00:00");
}

function postcardDates(serviceDate: Date) {
  return {
    postcardOrderDate: serviceDate,
    postcard1DeliveryDate: addDays(serviceDate, 7),
    postcard2DeliveryDate: addDays(serviceDate, 14),
    postcard3DeliveryDate: addDays(serviceDate, 21),
  };
}

function totalPostcards(neighbors = 15, perNeighbor = 3) {
  return neighbors * perNeighbor;
}

// ─── Main Seed ────────────────────────────────────────────────────────────────

async function main() {
  console.log("🌱 Seeding database...");

  // Clean up existing data
  await prisma.actionItem.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.zipCampaignTrigger.deleteMany();
  await prisma.budgetSnapshot.deleteMany();
  await prisma.zipCampaign.deleteMany();
  await prisma.serviceTrigger.deleteMany();
  await prisma.client.deleteMany();

  // ─── Clients ─────────────────────────────────────────────────────────────

  const greenPest = await prisma.client.create({
    data: {
      name: "Green Pest Pro",
      active: true,
      defaultDailyAdBudget: 15,
      postcardUnitCost: 0.85,
      monthlyPostcardBudget: 2000,
      monthlyMetaBudget: 1500,
      totalMonthlyBudget: 3500,
      notes: "Primary Tampa client. Runs pest + termite campaigns.",
    },
  });

  const bugOff = await prisma.client.create({
    data: {
      name: "BugOff Solutions",
      active: true,
      defaultDailyAdBudget: 10,
      postcardUnitCost: 0.75,
      monthlyPostcardBudget: 1500,
      monthlyMetaBudget: 1200,
      totalMonthlyBudget: 2700,
      notes: "Covers Hillsborough County. Focus on rodent + mosquito.",
    },
  });

  console.log("✓ Clients created");

  // ─── Green Pest Pro Service Triggers ─────────────────────────────────────
  //
  // ZIP 33618 (pest): 3 triggers → campaign extends twice
  //   Trigger A: Feb 10 → campaign Feb 17 – Mar 10
  //   Trigger B: Feb 20 → extends to Mar 20 (ext #1)
  //   Trigger C: Mar 1  → extends to Mar 29 (ext #2)
  //
  // ZIP 33605 (pest): 2 triggers → campaign extends once
  //   Trigger D: Feb 15 → campaign Feb 22 – Mar 15
  //   Trigger E: Mar 3  → extends to Mar 31 (ext #1)
  //
  // ZIP 33614 (termite): 1 trigger → standalone campaign crossing Apr
  //   Trigger F: Mar 5  → campaign Mar 12 – Apr 2

  const gpUnit = 0.85;
  const gpDaily = 15;

  // Trigger A — Feb 10, ZIP 33618
  const aSvc = d("2026-02-10");
  const aDates = postcardDates(aSvc);
  const aTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: greenPest.id,
      serviceDate: aSvc,
      address1: "4812 Ehrlich Rd",
      city: "Tampa",
      state: "FL",
      zipCode: "33618",
      campaignType: "pest",
      ...aDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * gpUnit,
      status: "linked",
    },
  });

  // Campaign for ZIP 33618 — created from Trigger A
  const gpCampaign33618 = await prisma.zipCampaign.create({
    data: {
      clientId: greenPest.id,
      zipCode: "33618",
      campaignType: "pest",
      metaCampaignName: "Green Pest Pro - ZIP 33618 - pest",
      metaAdSetName: "Green Pest Pro - ZIP 33618 - pest - AdSet",
      startDate: aDates.postcard1DeliveryDate,        // Feb 17
      scheduledEndDate: addDays(aSvc, 28),             // Mar 10
      dailyAdBudget: gpDaily,
      status: "completed",
      totalTriggerCount: 1,
      lastTriggerDate: aSvc,
      extensionCount: 0,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: gpCampaign33618.id,
      serviceTriggerId: aTrigger.id,
      causedExtension: false,
    },
  });

  // Trigger B — Feb 20, ZIP 33618 → extends to Mar 20
  const bSvc = d("2026-02-20");
  const bDates = postcardDates(bSvc);
  const bCandidateEnd = addDays(bSvc, 28); // Mar 20

  const bTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: greenPest.id,
      serviceDate: bSvc,
      address1: "4920 Northdale Blvd",
      city: "Tampa",
      state: "FL",
      zipCode: "33618",
      campaignType: "pest",
      ...bDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * gpUnit,
      status: "linked",
    },
  });

  // Extension #1 on campaign 33618
  await prisma.zipCampaign.update({
    where: { id: gpCampaign33618.id },
    data: {
      scheduledEndDate: bCandidateEnd,
      totalTriggerCount: 2,
      lastTriggerDate: bSvc,
      extensionCount: 1,
      status: "completed", // still completed by seed time
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: gpCampaign33618.id,
      serviceTriggerId: bTrigger.id,
      causedExtension: true,
    },
  });

  await prisma.activityLog.create({
    data: {
      clientId: greenPest.id,
      entityType: "campaign",
      entityId: gpCampaign33618.id,
      actionType: "extended",
      message: "Campaign extended from Mar 10 to Mar 20, 2026 due to new trigger at 4920 Northdale Blvd.",
    },
  });

  // Trigger C — Mar 1, ZIP 33618 → extends to Mar 29
  const cSvc = d("2026-03-01");
  const cDates = postcardDates(cSvc);
  const cCandidateEnd = addDays(cSvc, 28); // Mar 29

  const cTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: greenPest.id,
      serviceDate: cSvc,
      address1: "5105 Ehrlich Rd",
      city: "Tampa",
      state: "FL",
      zipCode: "33618",
      campaignType: "pest",
      ...cDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * gpUnit,
      status: "linked",
    },
  });

  // Extension #2 on campaign 33618 → Mar 29, now active
  await prisma.zipCampaign.update({
    where: { id: gpCampaign33618.id },
    data: {
      scheduledEndDate: cCandidateEnd,
      totalTriggerCount: 3,
      lastTriggerDate: cSvc,
      extensionCount: 2,
      status: "active",
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: gpCampaign33618.id,
      serviceTriggerId: cTrigger.id,
      causedExtension: true,
    },
  });

  await prisma.activityLog.create({
    data: {
      clientId: greenPest.id,
      entityType: "campaign",
      entityId: gpCampaign33618.id,
      actionType: "extended",
      message: "Campaign extended from Mar 20 to Mar 29, 2026 due to new trigger at 5105 Ehrlich Rd.",
    },
  });

  // Trigger D — Feb 15, ZIP 33605 (pest)
  const dSvc = d("2026-02-15");
  const dDates = postcardDates(dSvc);
  const dTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: greenPest.id,
      serviceDate: dSvc,
      address1: "3201 W Busch Blvd",
      city: "Tampa",
      state: "FL",
      zipCode: "33605",
      campaignType: "pest",
      ...dDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * gpUnit,
      status: "linked",
    },
  });

  const gpCampaign33605 = await prisma.zipCampaign.create({
    data: {
      clientId: greenPest.id,
      zipCode: "33605",
      campaignType: "pest",
      metaCampaignName: "Green Pest Pro - ZIP 33605 - pest",
      metaAdSetName: "Green Pest Pro - ZIP 33605 - pest - AdSet",
      startDate: dDates.postcard1DeliveryDate, // Feb 22
      scheduledEndDate: addDays(dSvc, 28),      // Mar 15
      dailyAdBudget: gpDaily,
      status: "active",
      totalTriggerCount: 1,
      lastTriggerDate: dSvc,
      extensionCount: 0,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: gpCampaign33605.id,
      serviceTriggerId: dTrigger.id,
      causedExtension: false,
    },
  });

  // Trigger E — Mar 3, ZIP 33605 → extends to Mar 31
  const eSvc = d("2026-03-03");
  const eDates = postcardDates(eSvc);
  const eCandidateEnd = addDays(eSvc, 28); // Mar 31

  const eTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: greenPest.id,
      serviceDate: eSvc,
      address1: "3408 N 15th St",
      city: "Tampa",
      state: "FL",
      zipCode: "33605",
      campaignType: "pest",
      ...eDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * gpUnit,
      status: "linked",
    },
  });

  await prisma.zipCampaign.update({
    where: { id: gpCampaign33605.id },
    data: {
      scheduledEndDate: eCandidateEnd,
      totalTriggerCount: 2,
      lastTriggerDate: eSvc,
      extensionCount: 1,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: gpCampaign33605.id,
      serviceTriggerId: eTrigger.id,
      causedExtension: true,
    },
  });

  await prisma.activityLog.create({
    data: {
      clientId: greenPest.id,
      entityType: "campaign",
      entityId: gpCampaign33605.id,
      actionType: "extended",
      message: "Campaign extended from Mar 15 to Mar 31, 2026 due to new trigger at 3408 N 15th St.",
    },
  });

  // Trigger F — Mar 5, ZIP 33614 (termite) — crosses into April
  const fSvc = d("2026-03-05");
  const fDates = postcardDates(fSvc);
  const fTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: greenPest.id,
      serviceDate: fSvc,
      address1: "7822 N Dale Mabry Hwy",
      city: "Tampa",
      state: "FL",
      zipCode: "33614",
      campaignType: "termite",
      ...fDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * gpUnit,
      status: "linked",
    },
  });

  const gpCampaign33614 = await prisma.zipCampaign.create({
    data: {
      clientId: greenPest.id,
      zipCode: "33614",
      campaignType: "termite",
      metaCampaignName: "Green Pest Pro - ZIP 33614 - termite",
      metaAdSetName: "Green Pest Pro - ZIP 33614 - termite - AdSet",
      startDate: fDates.postcard1DeliveryDate, // Mar 12
      scheduledEndDate: addDays(fSvc, 28),      // Apr 2
      dailyAdBudget: gpDaily,
      status: "scheduled",
      totalTriggerCount: 1,
      lastTriggerDate: fSvc,
      extensionCount: 0,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: gpCampaign33614.id,
      serviceTriggerId: fTrigger.id,
      causedExtension: false,
    },
  });

  await prisma.activityLog.create({
    data: {
      clientId: greenPest.id,
      entityType: "trigger",
      entityId: fTrigger.id,
      actionType: "created",
      message: "New trigger at 7822 N Dale Mabry Hwy (ZIP 33614). New ZIP campaign created.",
    },
  });

  console.log("✓ Green Pest Pro triggers + campaigns created");

  // ─── BugOff Solutions Service Triggers ───────────────────────────────────
  //
  // ZIP 33618 (pest): 2 triggers → campaign extends once
  //   Trigger G: Feb 18 → campaign Feb 25 – Mar 18
  //   Trigger H: Mar 2  → extends to Mar 30 (ext #1)
  //
  // ZIP 33612 (rodent): 2 triggers → campaign extends once, crosses April
  //   Trigger I: Feb 25 → campaign Mar 4 – Mar 25
  //   Trigger J: Mar 8  → extends to Apr 5 (ext #1)
  //
  // ZIP 33601 (mosquito): 1 trigger → crosses April
  //   Trigger K: Mar 5  → campaign Mar 12 – Apr 2

  const boUnit = 0.75;
  const boDaily = 10;

  // Trigger G — Feb 18, ZIP 33618
  const gSvc = d("2026-02-18");
  const gDates = postcardDates(gSvc);
  const gTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: bugOff.id,
      serviceDate: gSvc,
      address1: "5201 Gunn Hwy",
      city: "Tampa",
      state: "FL",
      zipCode: "33618",
      campaignType: "pest",
      ...gDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * boUnit,
      status: "linked",
    },
  });

  const boCampaign33618 = await prisma.zipCampaign.create({
    data: {
      clientId: bugOff.id,
      zipCode: "33618",
      campaignType: "pest",
      metaCampaignName: "BugOff Solutions - ZIP 33618 - pest",
      metaAdSetName: "BugOff Solutions - ZIP 33618 - pest - AdSet",
      startDate: gDates.postcard1DeliveryDate, // Feb 25
      scheduledEndDate: addDays(gSvc, 28),      // Mar 18
      dailyAdBudget: boDaily,
      status: "active",
      totalTriggerCount: 1,
      lastTriggerDate: gSvc,
      extensionCount: 0,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: boCampaign33618.id,
      serviceTriggerId: gTrigger.id,
      causedExtension: false,
    },
  });

  // Trigger H — Mar 2, ZIP 33618 → extends to Mar 30
  const hSvc = d("2026-03-02");
  const hDates = postcardDates(hSvc);
  const hCandidateEnd = addDays(hSvc, 28); // Mar 30

  const hTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: bugOff.id,
      serviceDate: hSvc,
      address1: "5308 Gunn Hwy",
      city: "Tampa",
      state: "FL",
      zipCode: "33618",
      campaignType: "pest",
      ...hDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * boUnit,
      status: "linked",
    },
  });

  await prisma.zipCampaign.update({
    where: { id: boCampaign33618.id },
    data: {
      scheduledEndDate: hCandidateEnd,
      totalTriggerCount: 2,
      lastTriggerDate: hSvc,
      extensionCount: 1,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: boCampaign33618.id,
      serviceTriggerId: hTrigger.id,
      causedExtension: true,
    },
  });

  await prisma.activityLog.create({
    data: {
      clientId: bugOff.id,
      entityType: "campaign",
      entityId: boCampaign33618.id,
      actionType: "extended",
      message: "Campaign extended from Mar 18 to Mar 30, 2026 due to new trigger at 5308 Gunn Hwy.",
    },
  });

  // Trigger I — Feb 25, ZIP 33612 (rodent)
  const iSvc = d("2026-02-25");
  const iDates = postcardDates(iSvc);
  const iTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: bugOff.id,
      serviceDate: iSvc,
      address1: "8820 N Armenia Ave",
      city: "Tampa",
      state: "FL",
      zipCode: "33612",
      campaignType: "rodent",
      ...iDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * boUnit,
      status: "linked",
    },
  });

  const boCampaign33612 = await prisma.zipCampaign.create({
    data: {
      clientId: bugOff.id,
      zipCode: "33612",
      campaignType: "rodent",
      metaCampaignName: "BugOff Solutions - ZIP 33612 - rodent",
      metaAdSetName: "BugOff Solutions - ZIP 33612 - rodent - AdSet",
      startDate: iDates.postcard1DeliveryDate, // Mar 4
      scheduledEndDate: addDays(iSvc, 28),      // Mar 25
      dailyAdBudget: boDaily,
      status: "active",
      totalTriggerCount: 1,
      lastTriggerDate: iSvc,
      extensionCount: 0,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: boCampaign33612.id,
      serviceTriggerId: iTrigger.id,
      causedExtension: false,
    },
  });

  // Trigger J — Mar 8, ZIP 33612 → extends to Apr 5 (crosses month!)
  const jSvc = d("2026-03-08");
  const jDates = postcardDates(jSvc);
  const jCandidateEnd = addDays(jSvc, 28); // Apr 5

  const jTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: bugOff.id,
      serviceDate: jSvc,
      address1: "9010 N 15th St",
      city: "Tampa",
      state: "FL",
      zipCode: "33612",
      campaignType: "rodent",
      ...jDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * boUnit,
      status: "linked",
    },
  });

  await prisma.zipCampaign.update({
    where: { id: boCampaign33612.id },
    data: {
      scheduledEndDate: jCandidateEnd,
      totalTriggerCount: 2,
      lastTriggerDate: jSvc,
      extensionCount: 1,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: boCampaign33612.id,
      serviceTriggerId: jTrigger.id,
      causedExtension: true,
    },
  });

  await prisma.activityLog.create({
    data: {
      clientId: bugOff.id,
      entityType: "campaign",
      entityId: boCampaign33612.id,
      actionType: "extended",
      message: "Campaign extended from Mar 25 to Apr 5, 2026 due to new trigger at 9010 N 15th St. Campaign now crosses into April.",
    },
  });

  // Trigger K — Mar 5, ZIP 33601 (mosquito)
  const kSvc = d("2026-03-05");
  const kDates = postcardDates(kSvc);
  const kTrigger = await prisma.serviceTrigger.create({
    data: {
      clientId: bugOff.id,
      serviceDate: kSvc,
      address1: "1200 E Kennedy Blvd",
      city: "Tampa",
      state: "FL",
      zipCode: "33601",
      campaignType: "mosquito",
      ...kDates,
      neighborsCount: 15,
      postcardCountPerNeighbor: 3,
      totalPostcards: totalPostcards(),
      estimatedPostcardCost: totalPostcards() * boUnit,
      status: "linked",
    },
  });

  const boCampaign33601 = await prisma.zipCampaign.create({
    data: {
      clientId: bugOff.id,
      zipCode: "33601",
      campaignType: "mosquito",
      metaCampaignName: "BugOff Solutions - ZIP 33601 - mosquito",
      metaAdSetName: "BugOff Solutions - ZIP 33601 - mosquito - AdSet",
      startDate: kDates.postcard1DeliveryDate, // Mar 12
      scheduledEndDate: addDays(kSvc, 28),      // Apr 2
      dailyAdBudget: boDaily,
      status: "scheduled",
      totalTriggerCount: 1,
      lastTriggerDate: kSvc,
      extensionCount: 0,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: boCampaign33601.id,
      serviceTriggerId: kTrigger.id,
      causedExtension: false,
    },
  });

  await prisma.activityLog.create({
    data: {
      clientId: bugOff.id,
      entityType: "trigger",
      entityId: kTrigger.id,
      actionType: "created",
      message: "New trigger at 1200 E Kennedy Blvd (ZIP 33601). New mosquito ZIP campaign created.",
    },
  });

  // Update all linked trigger statuses
  await prisma.serviceTrigger.updateMany({
    where: { status: "pending" },
    data: { status: "linked" },
  });

  console.log("✓ BugOff Solutions triggers + campaigns created");

  // ─── Activity Logs — misc ─────────────────────────────────────────────────

  await prisma.activityLog.createMany({
    data: [
      {
        clientId: greenPest.id,
        entityType: "trigger",
        entityId: aTrigger.id,
        actionType: "created",
        message: "Service trigger created for 4812 Ehrlich Rd. ZIP campaign created for 33618.",
      },
      {
        clientId: greenPest.id,
        entityType: "trigger",
        entityId: bTrigger.id,
        actionType: "created",
        message: "Service trigger created for 4920 Northdale Blvd. Linked to existing 33618 campaign.",
      },
      {
        clientId: greenPest.id,
        entityType: "trigger",
        entityId: cTrigger.id,
        actionType: "created",
        message: "Service trigger created for 5105 Ehrlich Rd. Linked to existing 33618 campaign.",
      },
      {
        clientId: greenPest.id,
        entityType: "trigger",
        entityId: dTrigger.id,
        actionType: "created",
        message: "Service trigger created for 3201 W Busch Blvd. ZIP campaign created for 33605.",
      },
      {
        clientId: greenPest.id,
        entityType: "trigger",
        entityId: eTrigger.id,
        actionType: "created",
        message: "Service trigger created for 3408 N 15th St. Linked to existing 33605 campaign.",
      },
      {
        clientId: bugOff.id,
        entityType: "trigger",
        entityId: gTrigger.id,
        actionType: "created",
        message: "Service trigger created for 5201 Gunn Hwy. ZIP campaign created for 33618.",
      },
      {
        clientId: bugOff.id,
        entityType: "trigger",
        entityId: hTrigger.id,
        actionType: "created",
        message: "Service trigger created for 5308 Gunn Hwy. Linked to existing 33618 campaign.",
      },
      {
        clientId: bugOff.id,
        entityType: "trigger",
        entityId: iTrigger.id,
        actionType: "created",
        message: "Service trigger created for 8820 N Armenia Ave. ZIP campaign created for 33612.",
      },
      {
        clientId: bugOff.id,
        entityType: "trigger",
        entityId: jTrigger.id,
        actionType: "created",
        message: "Service trigger created for 9010 N 15th St. Linked to existing 33612 campaign.",
      },
    ],
  });

  console.log("✓ Activity logs created");

  // ─── Action Items ─────────────────────────────────────────────────────────
  // Simulate realistic state: past actions marked done, current ones pending.

  await prisma.actionItem.createMany({
    data: [
      // ── Green Pest Pro — Trigger A (Feb 10, ZIP 33618) — all done ──────────
      {
        clientId: greenPest.id, entityType: "trigger", entityId: aTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 4812 Ehrlich Rd (ZIP 33618) to Thanks.io postcard campaign for Pest.",
        dueDate: d("2026-02-10"), status: "done", completedAt: d("2026-02-10"),
      },
      {
        clientId: greenPest.id, entityType: "campaign", entityId: gpCampaign33618.id,
        actionType: "create_meta_campaign", title: "Create Meta Campaign",
        description: "Create a new Meta campaign for ZIP 33618 (Pest). Campaign starts Feb 17, 2026.",
        dueDate: d("2026-02-17"), status: "done", completedAt: d("2026-02-17"),
      },

      // ── Green Pest Pro — Trigger B (Feb 20, extension #1) — all done ──────
      {
        clientId: greenPest.id, entityType: "trigger", entityId: bTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 4920 Northdale Blvd (ZIP 33618) to Thanks.io postcard campaign for Pest.",
        dueDate: d("2026-02-20"), status: "done", completedAt: d("2026-02-20"),
      },
      {
        clientId: greenPest.id, entityType: "campaign", entityId: gpCampaign33618.id,
        actionType: "update_meta_end_date", title: "Update Meta End Date",
        description: "Extend Meta campaign for ZIP 33618 (Pest) to Mar 20, 2026.",
        dueDate: d("2026-03-10"), status: "done", completedAt: d("2026-02-21"),
      },

      // ── Green Pest Pro — Trigger C (Mar 1, extension #2) — update overdue ─
      {
        clientId: greenPest.id, entityType: "trigger", entityId: cTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 5105 Ehrlich Rd (ZIP 33618) to Thanks.io postcard campaign for Pest.",
        dueDate: d("2026-03-01"), status: "done", completedAt: d("2026-03-01"),
      },
      {
        clientId: greenPest.id, entityType: "campaign", entityId: gpCampaign33618.id,
        actionType: "update_meta_end_date", title: "Update Meta End Date",
        description: "Extend Meta campaign for ZIP 33618 (Pest) to Mar 29, 2026.",
        dueDate: d("2026-03-20"), status: "pending", // overdue — was due Mar 20
      },

      // ── Green Pest Pro — Trigger D (Feb 15, ZIP 33605) — all done ─────────
      {
        clientId: greenPest.id, entityType: "trigger", entityId: dTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 3201 W Busch Blvd (ZIP 33605) to Thanks.io postcard campaign for Pest.",
        dueDate: d("2026-02-15"), status: "done", completedAt: d("2026-02-15"),
      },
      {
        clientId: greenPest.id, entityType: "campaign", entityId: gpCampaign33605.id,
        actionType: "create_meta_campaign", title: "Create Meta Campaign",
        description: "Create a new Meta campaign for ZIP 33605 (Pest). Campaign starts Feb 22, 2026.",
        dueDate: d("2026-02-22"), status: "done", completedAt: d("2026-02-22"),
      },

      // ── Green Pest Pro — Trigger E (Mar 3, ZIP 33605 ext) — update pending ─
      {
        clientId: greenPest.id, entityType: "trigger", entityId: eTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 3408 N 15th St (ZIP 33605) to Thanks.io postcard campaign for Pest.",
        dueDate: d("2026-03-03"), status: "done", completedAt: d("2026-03-03"),
      },
      {
        clientId: greenPest.id, entityType: "campaign", entityId: gpCampaign33605.id,
        actionType: "update_meta_end_date", title: "Update Meta End Date",
        description: "Extend Meta campaign for ZIP 33605 (Pest) to Mar 31, 2026.",
        dueDate: d("2026-03-15"), status: "pending", // overdue — was due Mar 15
      },

      // ── Green Pest Pro — Trigger F (Mar 5, ZIP 33614 termite) — pending ───
      {
        clientId: greenPest.id, entityType: "trigger", entityId: fTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 7822 N Dale Mabry Hwy (ZIP 33614) to Thanks.io postcard campaign for Termite.",
        dueDate: d("2026-03-05"), status: "pending",
      },
      {
        clientId: greenPest.id, entityType: "campaign", entityId: gpCampaign33614.id,
        actionType: "create_meta_campaign", title: "Create Meta Campaign",
        description: "Create a new Meta campaign for ZIP 33614 (Termite). Campaign starts Mar 12, 2026.",
        dueDate: d("2026-03-12"), status: "pending",
      },

      // ── BugOff Solutions — Trigger G (Feb 18, ZIP 33618) — all done ───────
      {
        clientId: bugOff.id, entityType: "trigger", entityId: gTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 5201 Gunn Hwy (ZIP 33618) to Thanks.io postcard campaign for Pest.",
        dueDate: d("2026-02-18"), status: "done", completedAt: d("2026-02-18"),
      },
      {
        clientId: bugOff.id, entityType: "campaign", entityId: boCampaign33618.id,
        actionType: "create_meta_campaign", title: "Create Meta Campaign",
        description: "Create a new Meta campaign for ZIP 33618 (Pest). Campaign starts Feb 25, 2026.",
        dueDate: d("2026-02-25"), status: "done", completedAt: d("2026-02-25"),
      },

      // ── BugOff Solutions — Trigger H (Mar 2, ZIP 33618 ext) — done ────────
      {
        clientId: bugOff.id, entityType: "trigger", entityId: hTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 5308 Gunn Hwy (ZIP 33618) to Thanks.io postcard campaign for Pest.",
        dueDate: d("2026-03-02"), status: "done", completedAt: d("2026-03-02"),
      },
      {
        clientId: bugOff.id, entityType: "campaign", entityId: boCampaign33618.id,
        actionType: "update_meta_end_date", title: "Update Meta End Date",
        description: "Extend Meta campaign for ZIP 33618 (Pest) to Mar 30, 2026.",
        dueDate: d("2026-03-18"), status: "done", completedAt: d("2026-03-04"),
      },

      // ── BugOff Solutions — Trigger I (Feb 25, ZIP 33612) — all done ───────
      {
        clientId: bugOff.id, entityType: "trigger", entityId: iTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 8820 N Armenia Ave (ZIP 33612) to Thanks.io postcard campaign for Rodent.",
        dueDate: d("2026-02-25"), status: "done", completedAt: d("2026-02-25"),
      },
      {
        clientId: bugOff.id, entityType: "campaign", entityId: boCampaign33612.id,
        actionType: "create_meta_campaign", title: "Create Meta Campaign",
        description: "Create a new Meta campaign for ZIP 33612 (Rodent). Campaign starts Mar 4, 2026.",
        dueDate: d("2026-03-04"), status: "done", completedAt: d("2026-03-04"),
      },

      // ── BugOff Solutions — Trigger J (Mar 8, ZIP 33612 ext) — pending ─────
      {
        clientId: bugOff.id, entityType: "trigger", entityId: jTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 9010 N 15th St (ZIP 33612) to Thanks.io postcard campaign for Rodent.",
        dueDate: d("2026-03-08"), status: "pending",
      },
      {
        clientId: bugOff.id, entityType: "campaign", entityId: boCampaign33612.id,
        actionType: "update_meta_end_date", title: "Update Meta End Date",
        description: "Extend Meta campaign for ZIP 33612 (Rodent) to Apr 5, 2026.",
        dueDate: d("2026-03-25"), status: "pending",
      },

      // ── BugOff Solutions — Trigger K (Mar 5, ZIP 33601 mosquito) — pending ─
      {
        clientId: bugOff.id, entityType: "trigger", entityId: kTrigger.id,
        actionType: "add_to_thanksio", title: "Add to Thanks.io",
        description: "Add 1200 E Kennedy Blvd (ZIP 33601) to Thanks.io postcard campaign for Mosquito.",
        dueDate: d("2026-03-05"), status: "pending",
      },
      {
        clientId: bugOff.id, entityType: "campaign", entityId: boCampaign33601.id,
        actionType: "create_meta_campaign", title: "Create Meta Campaign",
        description: "Create a new Meta campaign for ZIP 33601 (Mosquito). Campaign starts Mar 12, 2026.",
        dueDate: d("2026-03-12"), status: "pending",
      },
    ],
  });

  console.log("✓ Action items created");
  // ─── Default User ─────────────────────────────────────────────────────────
  const existing = await prisma.user.findUnique({ where: { email: "admin@example.com" } });
  if (!existing) {
    await prisma.user.create({
      data: {
        name: "Admin",
        email: "admin@example.com",
        passwordHash: await bcrypt.hash("changeme", 12),
      },
    });
    console.log("✓ Default user created: admin@example.com / changeme");
  } else {
    console.log("✓ Default user already exists");
  }

  console.log("\n✅ Seed complete!");
  console.log("   Clients: 2 (Green Pest Pro, BugOff Solutions)");
  console.log("   Service Triggers: 11");
  console.log("   ZIP Campaigns: 5");
  console.log("   Extensions: 4 total (2 per client)");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
