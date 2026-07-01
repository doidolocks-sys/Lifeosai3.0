import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// PATCH /api/gastos/bill/[id]
// Body: { action: "pay" } -> status PAGO, paidAt now
// Body: { action: "unpay" } -> status PENDENTE, paidAt null
// Body: { label?, amount?, dueDate?, category?, recurring? } -> update fields
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    if (body?.action === "pay") {
      const bill = await db.bill.update({
        where: { id },
        data: { status: "PAGO", paidAt: new Date() },
      });
      return NextResponse.json({ bill });
    }
    if (body?.action === "unpay") {
      const bill = await db.bill.update({
        where: { id },
        data: { status: "PENDENTE", paidAt: null },
      });
      return NextResponse.json({ bill });
    }

    const data: Record<string, unknown> = {};
    if (typeof body?.label === "string") data.label = body.label.trim().slice(0, 200);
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
    if (body?.dueDate !== undefined) {
      data.dueDate = body.dueDate ? new Date(body.dueDate) : null;
    }
    if (typeof body?.category === "string")
      data.category = body.category.trim().slice(0, 60) || null;
    if (typeof body?.recurring === "boolean") data.recurring = body.recurring;

    const bill = await db.bill.update({ where: { id }, data });
    return NextResponse.json({ bill });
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
    await db.bill.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
