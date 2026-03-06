export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId");
  const status = searchParams.get("status") ?? "pending";
  const countOnly = searchParams.get("count") === "1";

  if (countOnly) {
    const count = await prisma.actionItem.count({
      where: { status: "pending" },
    });
    return NextResponse.json({ count });
  }

  const actions = await prisma.actionItem.findMany({
    where: {
      ...(clientId && { clientId }),
      ...(status !== "all" && { status }),
    },
    include: {
      client: { select: { id: true, name: true } },
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });

  return NextResponse.json(actions);
}