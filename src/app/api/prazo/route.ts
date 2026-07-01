import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { addDays, todayKey } from "@/lib/date";

// GET /api/prazo — list all deadline tasks
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const where = status ? { status } : {};
    const tasks = await db.deadlineTask.findMany({
      where,
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ tasks, today: todayKey() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/prazo — create a deadline task
// Body: { title, notes?, dueDate?, tags? }
// If dueDate omitted -> default 2 days from now (spec: routine->prazo auto 2 days, editable later)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, notes, dueDate, tags, originModule } = body ?? {};
    if (!title || !title.trim()) {
      return NextResponse.json({ error: "title é obrigatório" }, { status: 400 });
    }
    const due = dueDate ? new Date(dueDate) : addDays(new Date(), 2);
    const task = await db.deadlineTask.create({
      data: {
        title: title.trim(),
        notes: notes?.trim() || null,
        status: "PENDENTE",
        dueDate: due,
        originModule: originModule ?? null,
        tags: tags?.trim() || null,
      },
    });
    return NextResponse.json({ task });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
