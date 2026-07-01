import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { todayKey } from "@/lib/date";

// GET /api/rotina — list all routine tasks + cycle settings
export async function GET() {
  try {
    const [tasks, settings] = await Promise.all([
      db.routineTask.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
      db.routineSettings.findUnique({ where: { id: "singleton" } }),
    ]);
    return NextResponse.json({
      tasks,
      lastClosedDay: settings?.lastClosedDay ?? null,
      today: todayKey(),
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/rotina — create a task
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, notes, tags } = body ?? {};
    if (!title || !title.trim()) {
      return NextResponse.json({ error: "title é obrigatório" }, { status: 400 });
    }
    const count = await db.routineTask.count();
    const task = await db.routineTask.create({
      data: {
        title: title.trim(),
        notes: notes?.trim() || null,
        tags: tags?.trim() || null,
        status: "PENDENTE",
        order: count,
        dayKey: todayKey(),
      },
    });
    return NextResponse.json({ task });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
