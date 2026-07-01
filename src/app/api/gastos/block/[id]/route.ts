import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

const VALID_COLORS = new Set([
  "cyan",
  "magenta",
  "purple",
  "green",
  "amber",
  "red",
  "blue",
]);

// PATCH /api/gastos/block/[id]
// Body: { label?, amount?, color?, order? }
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    const data: Record<string, unknown> = {};
    if (typeof body?.label === "string")
      data.label = body.label.trim().slice(0, 200);
    if (body?.amount !== undefined) {
      const a = Number(body.amount);
      if (!Number.isFinite(a) || a < 0) {
        return NextResponse.json(
          { error: "amount deve ser número >= 0" },
          { status: 400 }
        );
      }
      data.amount = a;
    }
    if (typeof body?.color === "string" && VALID_COLORS.has(body.color))
      data.color = body.color;
    if (typeof body?.order === "number" && Number.isFinite(body.order))
      data.order = Math.floor(body.order);

    const block = await db.budgetBlock.update({ where: { id }, data });
    return NextResponse.json({ block });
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
    await db.budgetBlock.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
