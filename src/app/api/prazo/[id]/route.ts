import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// PATCH /api/prazo/[id]
// Body variants:
//   { title, notes, tags, dueDate } -> update content
//   { status: "PENDENTE"|"CONCLUIDA" } -> state machine (completedAt set when CONCLUIDA)
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    if (body?.status) {
      const next = String(body.status);
      if (!["PENDENTE", "CONCLUIDA"].includes(next)) {
        return NextResponse.json({ error: "status inválido" }, { status: 400 });
      }
      const task = await db.deadlineTask.update({
        where: { id },
        data: {
          status: next,
          completedAt: next === "CONCLUIDA" ? new Date() : null,
        },
      });
      return NextResponse.json({ task });
    }

    const data: Record<string, unknown> = {};
    if (typeof body?.title === "string") data.title = body.title.trim();
    if (typeof body?.notes === "string") data.notes = body.notes.trim() || null;
    if (typeof body?.tags === "string") data.tags = body.tags.trim() || null;
    if (body?.dueDate) data.dueDate = new Date(body.dueDate);

    const task = await db.deadlineTask.update({ where: { id }, data });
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
    await db.deadlineTask.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
