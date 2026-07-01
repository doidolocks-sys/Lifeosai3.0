import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { addDays, todayKey } from "@/lib/date";

// PATCH /api/rotina/[id]
// Body variants:
//   { title, notes, tags }               -> update content
//   { status: "PENDENTE"|"CONCLUIDA"|"PULADA" } -> change state (state machine)
//   { move: "PRAZO" | "FLEXIVEL" }       -> transfer to another module
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    // --- MOVE to another module ---
    if (body?.move === "PRAZO" || body?.move === "FLEXIVEL") {
      const task = await db.routineTask.findUnique({ where: { id } });
      if (!task) {
        return NextResponse.json({ error: "tarefa não encontrada" }, { status: 404 });
      }
      if (body.move === "PRAZO") {
        // Spec 3.3: routine -> prazo gets an automatic 2-day deadline (editable later)
        const due = addDays(new Date(), 2);
        await db.deadlineTask.create({
          data: {
            title: task.title,
            notes: task.notes,
            status: "PENDENTE",
            dueDate: due,
            originModule: "ROTINA",
            tags: task.tags,
          },
        });
        await db.routineTask.delete({ where: { id } });
        return NextResponse.json({
          ok: true,
          moved: "PRAZO",
          dueDate: due.toISOString(),
        });
      }
      // FLEXIVEL
      await db.flexibleTask.create({
        data: {
          title: task.title,
          notes: task.notes,
          tags: task.tags,
          lastCompletedAt: null,
        },
      });
      await db.routineTask.delete({ where: { id } });
      return NextResponse.json({ ok: true, moved: "FLEXIVEL" });
    }

    // --- STATUS state machine ---
    if (body?.status) {
      const next = String(body.status);
      if (!["PENDENTE", "CONCLUIDA", "PULADA"].includes(next)) {
        return NextResponse.json({ error: "status inválido" }, { status: 400 });
      }
      const task = await db.routineTask.update({
        where: { id },
        data: { status: next, dayKey: todayKey() },
      });
      return NextResponse.json({ task });
    }

    // --- CONTENT update ---
    const data: Record<string, unknown> = {};
    if (typeof body?.title === "string") data.title = body.title.trim();
    if (typeof body?.notes === "string") data.notes = body.notes.trim() || null;
    if (typeof body?.tags === "string") data.tags = body.tags.trim() || null;
    if (typeof body?.order === "number") data.order = body.order;

    const task = await db.routineTask.update({ where: { id }, data });
    return NextResponse.json({ task });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// DELETE /api/rotina/[id]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.routineTask.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
