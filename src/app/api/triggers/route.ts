export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  calculatePostcardDates,
  calculateTotalPostcards,
  calculateProjectedPostcardCost,
  calculateCandidateCampaignEndDate,
  createCampaignForTrigger,
  generateActionsForNewTrigger,
} from "@/lib/business-logic";
import { addContactsToList } from "@/lib/thanksio";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId");
  const status = searchParams.get("status");

  const triggers = await prisma.serviceTrigger.findMany({
    where: {
      ...(clientId && { clientId }),
      ...(status && { status }),
    },
    include: {
      client: { select: { id: true, name: true } },
      zipCampaignTriggers: {
        include: {
          zipCampaign: {
            select: {
              id: true,
              city: true,
              state: true,
              campaignType: true,
              status: true,
              scheduledEndDate: true,
            },
          },
        },
      },
    },
    orderBy: { serviceDate: "desc" },
  });

  return NextResponse.json(triggers);
}

export async function POST(req: Request) {
  const body = await req.json();

  const serviceDate = new Date(body.serviceDate);
  const dates = calculatePostcardDates(serviceDate);
  const neighborsCount = Number(body.neighborsCount) || 15;
  const postcardCountPerNeighbor = Number(body.postcardCountPerNeighbor) || 3;
  const totalPostcards = calculateTotalPostcards(neighborsCount, postcardCountPerNeighbor);

  const client = await prisma.client.findUnique({
    where: { id: body.clientId },
    select: { postcardUnitCost: true, thanksioSubAccountId: true },
  });
  const postcardUnitCost = client?.postcardUnitCost ?? 0.75;
  const thanksioSubAccountId = client?.thanksioSubAccountId ?? undefined;
  const estimatedPostcardCost = calculateProjectedPostcardCost(totalPostcards, postcardUnitCost);

  const candidateEndDate = calculateCandidateCampaignEndDate(serviceDate);

  // Create the trigger
  const trigger = await prisma.serviceTrigger.create({
    data: {
      clientId: body.clientId,
      serviceDate,
      address1: body.address1,
      address2: body.address2 || null,
      city: body.city,
      state: body.state,
      zipCode: body.zipCode,
      campaignType: body.campaignType ?? null,
      thanksioListId: body.thanksioListId ?? null,
      thanksioListName: body.thanksioListName ?? null,
      postcardOrderDate: dates.orderDate,
      postcard1DeliveryDate: dates.delivery1,
      postcard2DeliveryDate: dates.delivery2,
      postcard3DeliveryDate: dates.delivery3,
      neighborsCount,
      postcardCountPerNeighbor,
      totalPostcards,
      estimatedPostcardCost,
      status: "linked",
      notes: body.notes || null,
    },
  });

  // Create a new campaign for this trigger
  const campaignResult = await createCampaignForTrigger(
    trigger.id,
    {
      clientId: body.clientId,
      serviceDate,
      zipCode: body.zipCode,
      city: body.city,
      state: body.state,
      campaignType: body.campaignType ?? null,
      thanksioListId: body.thanksioListId ?? null,
      thanksioListName: body.thanksioListName ?? null,
      postcard1DeliveryDate: dates.delivery1,
      address1: body.address1,
    },
    candidateEndDate
  );

  // Generate action items for this trigger
  await generateActionsForNewTrigger({
    triggerId: trigger.id,
    clientId: body.clientId,
    address1: body.address1,
    zipCode: body.zipCode,
    city: body.city,
    state: body.state,
    campaignType: body.campaignType ?? null,
    thanksioListName: body.thanksioListName ?? null,
    postcardOrderDate: dates.orderDate,
    campaignId: campaignResult.zipCampaignId,
  });

  // Add contact to Thanks.io mailing list (blocking — report success/failure in response)
  let thanksioSuccess = false;
  let thanksioError: string | null = null;
  if (body.thanksioListId && body.address1 && body.zipCode) {
    try {
      await addContactsToList(
        body.thanksioListId,
        [{
          name: "Resident",
          address: body.address1,
          address2: body.address2 || undefined,
          city: body.city || "",
          province: body.state || "",
          postal_code: body.zipCode,
          country: "US",
        }],
        thanksioSubAccountId
      );
      thanksioSuccess = true;
    } catch (err) {
      thanksioError = err instanceof Error ? err.message : String(err);
      console.error("[Thanks.io] Failed to add contact to list:", thanksioError);
    }
  }

  await prisma.activityLog.create({
    data: {
      clientId: body.clientId,
      entityType: "trigger",
      entityId: trigger.id,
      actionType: "created",
      message: `Campaign created for ${body.address1}, ${body.city}, ${body.state}.`,
    },
  });

  return NextResponse.json(
    {
      trigger,
      campaign: { zipCampaignId: campaignResult.zipCampaignId },
      thanksio: { success: thanksioSuccess, error: thanksioError },
    },
    { status: 201 }
  );
}
