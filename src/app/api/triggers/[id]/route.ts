export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const { id } = params;

  try {
    // Delete join records and action items first (no cascade on these relations)
    await prisma.zipCampaignTrigger.deleteMany({ where: { serviceTriggerId: id } });
    await prisma.actionItem.deleteMany({ where: { entityType: "trigger", entityId: id } });
    await prisma.serviceTrigger.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
