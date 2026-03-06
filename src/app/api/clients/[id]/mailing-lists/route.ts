export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const lists = await prisma.clientMailingList.findMany({
    where: { clientId: params.id },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(lists);
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const body = await req.json();
  const { thanksioListId, thanksioListName, neighborsCount, postcardCountPerNeighbor, costPerCard } = body;

  if (!thanksioListId || !thanksioListName) {
    return NextResponse.json({ error: "thanksioListId and thanksioListName are required" }, { status: 400 });
  }

  // Prevent duplicate list config for the same client
  const existing = await prisma.clientMailingList.findFirst({
    where: { clientId: params.id, thanksioListId },
  });
  if (existing) {
    return NextResponse.json({ error: "This mailing list is already configured for this client" }, { status: 409 });
  }

  const record = await prisma.clientMailingList.create({
    data: {
      clientId: params.id,
      thanksioListId,
      thanksioListName,
      neighborsCount: Number(neighborsCount) || 15,
      postcardCountPerNeighbor: Number(postcardCountPerNeighbor) || 3,
      costPerCard: Number(costPerCard) || 0.75,
    },
  });
  return NextResponse.json(record, { status: 201 });
}