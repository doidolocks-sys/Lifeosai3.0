import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { todayKey } from "@/lib/date";

// POST /api/rotina/close-day
// Closes the previous day's routine: archives every task's final state to the
// global Log (Dashboard history), then resets ALL routine tasks back to PENDENTE.
// Updates lastClosedDay. Idempotent for the same day.
export async function POST(req: NextRequest) {
  try {
    let forceDay: string | null = null;
    try {
      const body = await req.json();
      forceDay = body?.day ?? null;
    } catch {
      // body optional
    }

    const settings = (await db.routineSettings.findUnique({
      where: { id: "singleton" },
    })) ?? (await db.routineSettings.create({ data: { id: "singleton" } }));

    const today = todayKey();
    const closeDay = forceDay && forceDay < today ? forceDay : today;

    // If already closed for this day, no-op (unless forcing a past day)
    if (settings.lastClosedDay === closeDay && !forceDay) {
      return NextResponse.json({ ok: true, closedDay: closeDay, archived: 0, alreadyClosed: true });
    }

    const tasks = await db.routineTask.findMany({
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    });

    const summary = { PENDENTE: 0, CONCLUIDA: 0, PULADA: 0 } as Record<string, number>;
    // 1. Archive each task to the global log
    await db.$transaction(
      tasks.map((t) => {
        summary[t.status] = (summary[t.status] ?? 0) + 1;
        return db.log.create({
          data: {
            module: "ROTINA",
            action: "DAY_CLOSE",
            entityId: t.id,
            entityType: "ROUTINE_TASK",
            title: `${t.title} [${t.status}]`,
            description: `Fechamento do dia ${closeDay}`,
            meta: JSON.stringify({
              status: t.status,
              dayKey: closeDay,
              finalState: t.status,
            }),
          },
        });
      })
    );

    // 2. Reset ALL routine tasks to PENDENTE
    await db.routineTask.updateMany({
      data: { status: "PENDENTE", dayKey: today },
    });

    // 3. Update lastClosedDay
    await db.routineSettings.upsert({
      where: { id: "singleton" },
      update: { lastClosedDay: closeDay },
      create: { id: "singleton", lastClosedDay: closeDay },
    });

    // 4. Log the close event itself
    await db.log.create({
      data: {
        module: "ROTINA",
        action: "DAY_CLOSE",
        title: `Dia ${closeDay} fechado — ${tasks.length} tarefa(s) arquivada(s)`,
        description: `Concluídas: ${summary.CONCLUIDA ?? 0} · Puladas: ${summary.PULADA ?? 0} · Pendentes: ${summary.PENDENTE ?? 0}`,
        meta: JSON.stringify({ closeDay, summary, total: tasks.length }),
      },
    });

    return NextResponse.json({
      ok: true,
      closedDay: closeDay,
      archived: tasks.length,
      summary,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
