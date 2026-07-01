import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// PATCH /api/flexivel/[id]
// Body: { title, category } -> update
// Body: { action: "complete" } -> set lastCompletedAt = now
// Body: { action: "reset" } -> set lastCompletedAt = null
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    if (body?.action === "complete") {
      const task = await db.flexibleTask.update({
        where: { id },
        data: { lastCompletedAt: new Date() },
      });
      return NextResponse.json({ task });
    }
    if (body?.action === "reset") {
      const task = await db.flexibleTask.update({
        where: { id },
        data: { lastCompletedAt: null },
      });
      return NextResponse.json({ task });
    }

    const data: Record<string, unknown> = {};
    if (typeof body?.title === "string") data.title = body.title.trim();
    if (typeof body?.category === "string") data.category = body.category.trim() || null;

    const task = await db.flexibleTask.update({ where: { id }, data });
    return NextResponse.json({ task });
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
    await db.flexibleTask.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
