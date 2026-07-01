import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// PATCH /api/paternidade/[id]
// Body: { action: "done" } -> mark done (set doneAt = now)
// Body: { action: "undone" } -> clear doneAt
// Body: { title, description, category, ageMinMonths, ageMaxMonths } -> update
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    if (body?.action === "done") {
      const activity = await db.fatherhoodActivity.update({
        where: { id },
        data: { doneAt: new Date() },
      });
      return NextResponse.json({ activity });
    }
    if (body?.action === "undone") {
      const activity = await db.fatherhoodActivity.update({
        where: { id },
        data: { doneAt: null },
      });
      return NextResponse.json({ activity });
    }

    const data: Record<string, unknown> = {};
    if (typeof body?.title === "string") data.title = body.title.trim().slice(0, 200);
    if (typeof body?.description === "string")
      data.description = body.description.trim().slice(0, 1000) || null;
    if (typeof body?.category === "string") data.category = body.category.trim() || null;
    if (typeof body?.ageMinMonths === "number")
      data.ageMinMonths = body.ageMinMonths >= 0 ? body.ageMinMonths : null;
    if (typeof body?.ageMaxMonths === "number")
      data.ageMaxMonths = body.ageMaxMonths >= 0 ? body.ageMaxMonths : null;

    const activity = await db.fatherhoodActivity.update({ where: { id }, data });
    return NextResponse.json({ activity });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.fatherhoodActivity.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
