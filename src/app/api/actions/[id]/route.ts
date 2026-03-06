export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  const body = await req.json();
  const { status, notes } = body;

  if (!["pending", "done", "dismissed"].includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const updated = await prisma.actionItem.update({
    where: { id: params.id },
    data: {
      status,
      notes: notes ?? undefined,
      completedAt: status === "done" ? new Date() : null,
    },
  });

  return NextResponse.json(updated);
}