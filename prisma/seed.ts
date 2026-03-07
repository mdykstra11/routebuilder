/**
 * Seed script — populates realistic sample data.
 * Each service address has its own dedicated campaign (1:1 relationship).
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

function campaignStatus(startDate: Date, endDate: Date): "scheduled" | "active" | "completed" {
  const today = new Date("2026-03-06T12:00:00");
  if (endDate < today) return "completed";
  if (startDate <= today) return "active";
  return "scheduled";
}

// Creates a trigger + its own campaign, returns both IDs
async function createCampaign(opts: {
  clientId: string;
  clientName: string;
  dailyAdBudget: number;
  postcardUnitCost: number;
  serviceDate: Date;
  address1: string;
  city: string;
  state: string;
  zipCode: string;
  campaignType: string;
}) {
  const dates = postcardDates(opts.serviceDate);
  const neighbors = 15;
  const perNeighbor = 3;
  const total = neighbors * perNeighbor;
  const startDate = dates.postcard1DeliveryDate;
  const endDate = addDays(opts.serviceDate, 28);
  const status = campaignStatus(startDate, endDate);
  const typeLabel = opts.campaignType.charAt(0).toUpperCase() + opts.campaignType.slice(1);
  const campaignName = `${opts.clientName} - ${opts.address1}, ${opts.city} - ${typeLabel}`;

  const trigger = await prisma.serviceTrigger.create({
    data: {
      clientId: opts.clientId,
      serviceDate: opts.serviceDate,
      address1: opts.address1,
      city: opts.city,
      state: opts.state,
      zipCode: opts.zipCode,
      campaignType: opts.campaignType,
      ...dates,
      neighborsCount: neighbors,
      postcardCountPerNeighbor: perNeighbor,
      totalPostcards: total,
      estimatedPostcardCost: total * opts.postcardUnitCost,
      status: "linked",
    },
  });

  const campaign = await prisma.zipCampaign.create({
    data: {
      clientId: opts.clientId,
      city: opts.city,
      state: opts.state,
      campaignType: opts.campaignType,
      metaCampaignName: campaignName,
      metaAdSetName: `${campaignName} - AdSet`,
      startDate,
      scheduledEndDate: endDate,
      dailyAdBudget: opts.dailyAdBudget,
      status,
      totalTriggerCount: 1,
      lastTriggerDate: opts.serviceDate,
      extensionCount: 0,
      ...(status === "completed" && { actualEndDate: endDate }),
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: campaign.id,
      serviceTriggerId: trigger.id,
      causedExtension: false,
    },
  });

  await prisma.activityLog.create({
    data: {
      clientId: opts.clientId,
      entityType: "campaign",
      entityId: campaign.id,
      actionType: "created",
      message: `Campaign created for ${opts.address1}, ${opts.city}, ${opts.state} (${opts.campaignType}).`,
    },
  });

  return { trigger, campaign };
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

  // ─── Green Pest Pro Campaigns ─────────────────────────────────────────────

  const gp = { clientId: greenPest.id, clientName: "Green Pest Pro", dailyAdBudget: 15, postcardUnitCost: 0.85 };

  const { campaign: campA } = await createCampaign({ ...gp, serviceDate: d("2026-02-10"), address1: "4812 Ehrlich Rd",        city: "Tampa", state: "FL", zipCode: "33618", campaignType: "pest"     });
  const { campaign: campB } = await createCampaign({ ...gp, serviceDate: d("2026-02-20"), address1: "4920 Northdale Blvd",    city: "Tampa", state: "FL", zipCode: "33618", campaignType: "pest"     });
  const { campaign: campC } = await createCampaign({ ...gp, serviceDate: d("2026-03-01"), address1: "5105 Ehrlich Rd",        city: "Tampa", state: "FL", zipCode: "33618", campaignType: "pest"     });
  const { campaign: campD } = await createCampaign({ ...gp, serviceDate: d("2026-02-15"), address1: "3201 W Busch Blvd",      city: "Tampa", state: "FL", zipCode: "33605", campaignType: "pest"     });
  const { campaign: campE } = await createCampaign({ ...gp, serviceDate: d("2026-03-03"), address1: "3408 N 15th St",         city: "Tampa", state: "FL", zipCode: "33605", campaignType: "pest"     });
  const { campaign: campF } = await createCampaign({ ...gp, serviceDate: d("2026-03-05"), address1: "7822 N Dale Mabry Hwy",  city: "Tampa", state: "FL", zipCode: "33614", campaignType: "termite"  });

  console.log("✓ Green Pest Pro campaigns created");

  // ─── BugOff Solutions Campaigns ───────────────────────────────────────────

  const bo = { clientId: bugOff.id, clientName: "BugOff Solutions", dailyAdBudget: 10, postcardUnitCost: 0.75 };

  const { campaign: campG } = await createCampaign({ ...bo, serviceDate: d("2026-02-18"), address1: "5201 Gunn Hwy",          city: "Tampa", state: "FL", zipCode: "33618", campaignType: "pest"     });
  const { campaign: campH } = await createCampaign({ ...bo, serviceDate: d("2026-03-02"), address1: "5308 Gunn Hwy",          city: "Tampa", state: "FL", zipCode: "33618", campaignType: "pest"     });
  const { campaign: campI } = await createCampaign({ ...bo, serviceDate: d("2026-02-25"), address1: "8820 N Armenia Ave",     city: "Tampa", state: "FL", zipCode: "33612", campaignType: "rodent"   });
  const { campaign: campJ } = await createCampaign({ ...bo, serviceDate: d("2026-03-08"), address1: "9010 N 15th St",         city: "Tampa", state: "FL", zipCode: "33612", campaignType: "rodent"   });
  const { campaign: campK } = await createCampaign({ ...bo, serviceDate: d("2026-03-05"), address1: "1200 E Kennedy Blvd",    city: "Tampa", state: "FL", zipCode: "33601", campaignType: "mosquito" });

  console.log("✓ BugOff Solutions campaigns created");

  // ─── Action Items ─────────────────────────────────────────────────────────

  await prisma.actionItem.createMany({
    data: [
      // Green Pest Pro — past/active (done)
      { clientId: greenPest.id, entityType: "campaign", entityId: campA.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 4812 Ehrlich Rd, Tampa, FL (Pest). Starts ${format(campA.startDate, "MMM d, yyyy")}.`,        dueDate: campA.startDate,  status: "done",    completedAt: campA.startDate  },
      { clientId: greenPest.id, entityType: "campaign", entityId: campB.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 4920 Northdale Blvd, Tampa, FL (Pest). Starts ${format(campB.startDate, "MMM d, yyyy")}.`,   dueDate: campB.startDate,  status: "done",    completedAt: campB.startDate  },
      { clientId: greenPest.id, entityType: "campaign", entityId: campD.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 3201 W Busch Blvd, Tampa, FL (Pest). Starts ${format(campD.startDate, "MMM d, yyyy")}.`,    dueDate: campD.startDate,  status: "done",    completedAt: campD.startDate  },
      // Green Pest Pro — upcoming (pending)
      { clientId: greenPest.id, entityType: "campaign", entityId: campC.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 5105 Ehrlich Rd, Tampa, FL (Pest). Starts ${format(campC.startDate, "MMM d, yyyy")}.`,       dueDate: campC.startDate,  status: "pending" },
      { clientId: greenPest.id, entityType: "campaign", entityId: campE.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 3408 N 15th St, Tampa, FL (Pest). Starts ${format(campE.startDate, "MMM d, yyyy")}.`,        dueDate: campE.startDate,  status: "pending" },
      { clientId: greenPest.id, entityType: "campaign", entityId: campF.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 7822 N Dale Mabry Hwy, Tampa, FL (Termite). Starts ${format(campF.startDate, "MMM d, yyyy")}.`, dueDate: campF.startDate, status: "pending" },
      // BugOff Solutions — past/active (done)
      { clientId: bugOff.id,    entityType: "campaign", entityId: campG.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 5201 Gunn Hwy, Tampa, FL (Pest). Starts ${format(campG.startDate, "MMM d, yyyy")}.`,          dueDate: campG.startDate,  status: "done",    completedAt: campG.startDate  },
      { clientId: bugOff.id,    entityType: "campaign", entityId: campI.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 8820 N Armenia Ave, Tampa, FL (Rodent). Starts ${format(campI.startDate, "MMM d, yyyy")}.`,  dueDate: campI.startDate,  status: "done",    completedAt: campI.startDate  },
      // BugOff Solutions — upcoming (pending)
      { clientId: bugOff.id,    entityType: "campaign", entityId: campH.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 5308 Gunn Hwy, Tampa, FL (Pest). Starts ${format(campH.startDate, "MMM d, yyyy")}.`,         dueDate: campH.startDate,  status: "pending" },
      { clientId: bugOff.id,    entityType: "campaign", entityId: campJ.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 9010 N 15th St, Tampa, FL (Rodent). Starts ${format(campJ.startDate, "MMM d, yyyy")}.`,      dueDate: campJ.startDate,  status: "pending" },
      { clientId: bugOff.id,    entityType: "campaign", entityId: campK.id, actionType: "create_meta_campaign", title: "Create Meta Campaign", description: `Create Meta campaign for 1200 E Kennedy Blvd, Tampa, FL (Mosquito). Starts ${format(campK.startDate, "MMM d, yyyy")}.`, dueDate: campK.startDate, status: "pending" },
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
  console.log("   Campaigns: 11 (each with 1 service address)");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
