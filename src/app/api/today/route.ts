import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { dayKey, todayKey, diffDaysFromNow } from "@/lib/date";

// GET /api/today
// Aggregates everything that is "due today" or "pending now" across all modules.
// Used by the HOJE panel on the dashboard.
export async function GET() {
  try {
    const today = todayKey();
    const now = Date.now();

    // ===== ROTINA: today's pending tasks =====
    const rotinaPending = await db.routineTask.findMany({
      where: { status: "PENDENTE" },
      orderBy: { order: "asc" },
      take: 30,
    });
    const rotinaSkipped = await db.routineTask.count({
      where: { status: "PULADA" },
    });
    const rotinaDone = await db.routineTask.count({
      where: { status: "CONCLUIDA" },
    });

    // ===== PRAZO: deadline tasks due today or overdue =====
    const prazoPending = await db.deadlineTask.findMany({
      where: { status: "PENDENTE" },
      orderBy: { dueDate: "asc" },
    });
    const prazoOverdue = prazoPending.filter(
      (t) => new Date(t.dueDate).getTime() < now
    );
    const prazoToday = prazoPending.filter((t) => {
      const d = new Date(t.dueDate);
      return d.toISOString().slice(0, 10) === today;
    });
    const prazoSoon = prazoPending.filter((t) => {
      const diff = new Date(t.dueDate).getTime() - now;
      return diff > 0 && diff <= 3 * 24 * 3600 * 1000;
    });

    // ===== FLEXIVEL: stale flexible tasks (30+ days since last done) =====
    const flexTasks = await db.flexibleTask.findMany({
      orderBy: { lastCompletedAt: "asc" },
    });
    const flexStale = flexTasks
      .filter((t) => {
        if (!t.lastCompletedAt) return true; // never done
        const days = diffDaysFromNow(t.lastCompletedAt.toISOString());
        return days >= 30;
      })
      .slice(0, 8);

    // ===== GASTOS: bills due today/overdue =====
    const billsPending = await db.bill.findMany({
      where: { status: "PENDENTE" },
      orderBy: { dueDate: "asc" },
    });
    const billsOverdue = billsPending.filter(
      (b) => b.dueDate && new Date(b.dueDate).getTime() < now
    );
    const billsToday = billsPending.filter((b) => {
      if (!b.dueDate) return false;
      return new Date(b.dueDate).toISOString().slice(0, 10) === today;
    });
    const billsSoon = billsPending.filter((b) => {
      if (!b.dueDate) return false;
      const diff = new Date(b.dueDate).getTime() - now;
      return diff > 0 && diff <= 3 * 24 * 3600 * 1000;
    });

    // ===== HUMOR: not registered today =====
    const lastMood = await db.mood.findFirst({
      orderBy: { createdAt: "desc" },
    });
    const moodToday = lastMood
      ? lastMood.createdAt.toISOString().slice(0, 10) === today
      : false;

    // ===== PATERNIDADE: ideal-for-age pending activities =====
    const fsettings = await db.fatherhoodSettings.findUnique({
      where: { id: "singleton" },
    });
    let paternidadePending: Array<{
      id: string;
      title: string;
      category: string | null;
    }> = [];
    if (fsettings) {
      const childMonths = Math.floor(
        diffDaysFromNow(fsettings.childBirth.toISOString()) / 30.44
      );
      const activities = await db.fatherhoodActivity.findMany({
        where: { doneAt: null },
      });
      paternidadePending = activities
        .filter(
          (a) =>
            (a.ageMinMonths == null || childMonths >= a.ageMinMonths) &&
            (a.ageMaxMonths == null || childMonths <= a.ageMaxMonths)
        )
        .slice(0, 5)
        .map((a) => ({ id: a.id, title: a.title, category: a.category }));
    }

    // Compute progress for the day
    const rotinaTotal = rotinaPending.length + rotinaDone + rotinaSkipped;
    const rotinaProgress =
      rotinaTotal === 0 ? 100 : Math.round((rotinaDone / rotinaTotal) * 100);

    const totalActions =
      rotinaPending.length +
      prazoOverdue.length +
      prazoToday.length +
      flexStale.length +
      billsOverdue.length +
      billsToday.length +
      (moodToday ? 0 : 1) +
      paternidadePending.length;

    return NextResponse.json({
      date: today,
      dayKey,
      totalActions,
      moodToday,
      rotina: {
        pending: rotinaPending.map((t) => ({
          id: t.id,
          title: t.title,
          tags: t.tags,
        })),
        pendingCount: rotinaPending.length,
        skippedCount: rotinaSkipped,
        doneCount: rotinaDone,
        progress: rotinaProgress,
      },
      prazo: {
        overdue: prazoOverdue.map((t) => ({
          id: t.id,
          title: t.title,
          dueDate: t.dueDate.toISOString(),
          daysLate: diffDaysFromNow(t.dueDate.toISOString()),
        })),
        today: prazoToday.map((t) => ({
          id: t.id,
          title: t.title,
          dueDate: t.dueDate.toISOString(),
        })),
        soon: prazoSoon.map((t) => ({
          id: t.id,
          title: t.title,
          dueDate: t.dueDate.toISOString(),
          daysLeft: Math.ceil(
            (new Date(t.dueDate).getTime() - now) / (24 * 3600 * 1000)
          ),
        })),
      },
      flexivel: {
        stale: flexStale.map((t) => ({
          id: t.id,
          title: t.title,
          category: t.category,
          lastCompletedAt: t.lastCompletedAt?.toISOString() ?? null,
          daysSince: t.lastCompletedAt
            ? diffDaysFromNow(t.lastCompletedAt.toISOString())
            : null,
        })),
      },
      gastos: {
        overdue: billsOverdue.map((b) => ({
          id: b.id,
          label: b.label,
          amount: b.amount,
          dueDate: b.dueDate?.toISOString() ?? null,
          category: b.category,
        })),
        today: billsToday.map((b) => ({
          id: b.id,
          label: b.label,
          amount: b.amount,
          category: b.category,
        })),
        soon: billsSoon.map((b) => ({
          id: b.id,
          label: b.label,
          amount: b.amount,
          dueDate: b.dueDate!.toISOString(),
          daysLeft: Math.ceil(
            (new Date(b.dueDate!).getTime() - now) / (24 * 3600 * 1000)
          ),
        })),
      },
      humor: {
        registeredToday: moodToday,
        lastAt: lastMood?.createdAt.toISOString() ?? null,
        daysSinceLast: lastMood
          ? diffDaysFromNow(lastMood.createdAt.toISOString())
          : null,
      },
      paternidade: {
        pending: paternidadePending,
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
