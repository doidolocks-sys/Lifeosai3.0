import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/export
// Exports ALL user data as a JSON document (for backup / migration / "code export").
// Sensitive AiProvider.apiKey values are excluded.
export async function GET() {
  try {
    const [
      logs,
      routineTasks,
      routineSettings,
      deadlineTasks,
      flexibleTasks,
      moods,
      fatherhoodSettings,
      fatherhoodActivities,
      expenseSettings,
      budgetBlocks,
      bills,
      aiProviders,
      quickLinks,
      aiInsights,
    ] = await Promise.all([
      db.log.findMany({ orderBy: { createdAt: "desc" } }),
      db.routineTask.findMany({ orderBy: { order: "asc" } }),
      db.routineSettings.findMany(),
      db.deadlineTask.findMany({ orderBy: { dueDate: "asc" } }),
      db.flexibleTask.findMany({ orderBy: { createdAt: "asc" } }),
      db.mood.findMany({ orderBy: { createdAt: "desc" } }),
      db.fatherhoodSettings.findMany(),
      db.fatherhoodActivity.findMany({ orderBy: { createdAt: "asc" } }),
      db.expenseSettings.findMany(),
      db.budgetBlock.findMany({ orderBy: { order: "asc" } }),
      db.bill.findMany({ orderBy: { dueDate: "asc" } }),
      db.aiProvider.findMany({ orderBy: { createdAt: "asc" } }),
      db.quickLink.findMany({ orderBy: { createdAt: "asc" } }),
      db.aiInsight.findMany({ orderBy: { createdAt: "desc" } }),
    ]);

    const exportData = {
      _meta: {
        app: "LIFE OS IA",
        version: "0.2",
        exportedAt: new Date().toISOString(),
        counts: {
          logs: logs.length,
          routineTasks: routineTasks.length,
          deadlineTasks: deadlineTasks.length,
          flexibleTasks: flexibleTasks.length,
          moods: moods.length,
          fatherhoodActivities: fatherhoodActivities.length,
          budgetBlocks: budgetBlocks.length,
          bills: bills.length,
          aiProviders: aiProviders.length,
          quickLinks: quickLinks.length,
          aiInsights: aiInsights.length,
        },
      },
      logs: logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
      rotina: {
        settings: routineSettings.map((s) => ({
          ...s,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
          lastClosedDay: s.lastClosedDay,
        })),
        tasks: routineTasks.map((t) => ({
          ...t,
          createdAt: t.createdAt.toISOString(),
          updatedAt: t.updatedAt.toISOString(),
        })),
      },
      prazo: deadlineTasks.map((t) => ({
        ...t,
        dueDate: t.dueDate.toISOString(),
        completedAt: t.completedAt ? t.completedAt.toISOString() : null,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
      flexivel: flexibleTasks.map((t) => ({
        ...t,
        lastCompletedAt: t.lastCompletedAt
          ? t.lastCompletedAt.toISOString()
          : null,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
      humor: moods.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
      })),
      paternidade: {
        settings: fatherhoodSettings.map((s) => ({
          ...s,
          parentBirth: s.parentBirth.toISOString(),
          childBirth: s.childBirth.toISOString(),
          lastInsightAt: s.lastInsightAt
            ? s.lastInsightAt.toISOString()
            : null,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
        })),
        activities: fatherhoodActivities.map((a) => ({
          ...a,
          doneAt: a.doneAt ? a.doneAt.toISOString() : null,
          createdAt: a.createdAt.toISOString(),
        })),
      },
      gastos: {
        settings: expenseSettings.map((s) => ({
          ...s,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
        })),
        budgetBlocks: budgetBlocks.map((b) => ({
          ...b,
          createdAt: b.createdAt.toISOString(),
          updatedAt: b.updatedAt.toISOString(),
        })),
        bills: bills.map((b) => ({
          ...b,
          dueDate: b.dueDate ? b.dueDate.toISOString() : null,
          paidAt: b.paidAt ? b.paidAt.toISOString() : null,
          createdAt: b.createdAt.toISOString(),
          updatedAt: b.updatedAt.toISOString(),
        })),
      },
      aiProviders: aiProviders.map((p) => ({
        ...p,
        apiKey: p.apiKey ? "[REDACTED]" : null, // never expose keys
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
      quickLinks: quickLinks.map((q) => ({
        ...q,
        createdAt: q.createdAt.toISOString(),
      })),
      aiInsights: aiInsights.map((i) => ({
        ...i,
        createdAt: i.createdAt.toISOString(),
      })),
    };

    return NextResponse.json(exportData, {
      headers: {
        "Content-Disposition": `attachment; filename="lifeos-export-${new Date()
          .toISOString()
          .slice(0, 10)}.json"`,
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
