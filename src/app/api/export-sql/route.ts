import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/export-sql
// Exports ALL user data as a .sql file with INSERT statements for each table.
// Useful for migration to other databases / "code export" of full state.
// Sensitive AiProvider.apiKey values are NOT exported (replaced with NULL).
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
      db.log.findMany({ orderBy: { createdAt: "asc" } }),
      db.routineTask.findMany({ orderBy: { order: "asc" } }),
      db.routineSettings.findMany(),
      db.deadlineTask.findMany({ orderBy: { dueDate: "asc" } }),
      db.flexibleTask.findMany({ orderBy: { createdAt: "asc" } }),
      db.mood.findMany({ orderBy: { createdAt: "asc" } }),
      db.fatherhoodSettings.findMany(),
      db.fatherhoodActivity.findMany({ orderBy: { createdAt: "asc" } }),
      db.expenseSettings.findMany(),
      db.budgetBlock.findMany({ orderBy: { order: "asc" } }),
      db.bill.findMany({ orderBy: { dueDate: "asc" } }),
      db.aiProvider.findMany({ orderBy: { createdAt: "asc" } }),
      db.quickLink.findMany({ orderBy: { createdAt: "asc" } }),
      db.aiInsight.findMany({ orderBy: { createdAt: "asc" } }),
    ]);

    const lines: string[] = [];
    lines.push("-- LIFE OS IA — SQL Export");
    lines.push(
      `-- Generated: ${new Date().toISOString()}`
    );
    lines.push(
      `-- Tables: ${14} · Total rows: ${logs.length + routineTasks.length + routineSettings.length + deadlineTasks.length + flexibleTasks.length + moods.length + fatherhoodSettings.length + fatherhoodActivities.length + expenseSettings.length + budgetBlocks.length + bills.length + aiProviders.length + quickLinks.length + aiInsights.length}`
    );
    lines.push("-- NOTE: AiProvider.apiKey values are redacted (set to NULL) for security.");
    lines.push("");
    lines.push("BEGIN TRANSACTION;");
    lines.push("");

    function sqlVal(v: unknown): string {
      if (v === null || v === undefined) return "NULL";
      if (typeof v === "number") return isFinite(v) ? String(v) : "NULL";
      if (typeof v === "boolean") return v ? "1" : "0";
      if (v instanceof Date) return `'${v.toISOString()}'`;
      // escape single quotes
      const s = String(v).replace(/'/g, "''");
      return `'${s}'`;
    }

    function emitInsert(
      table: string,
      columns: string[],
      rows: Array<Record<string, unknown>>
    ) {
      if (rows.length === 0) return;
      lines.push(`-- ${table} (${rows.length} row(s))`);
      for (const row of rows) {
        const vals = columns.map((c) => sqlVal(row[c]));
        lines.push(
          `INSERT INTO "${table}" ("${columns.join('", "')}") VALUES (${vals.join(", ")});`
        );
      }
      lines.push("");
    }

    emitInsert(
      "Log",
      [
        "id",
        "module",
        "action",
        "entityId",
        "entityType",
        "title",
        "description",
        "meta",
        "createdAt",
      ],
      logs as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "RoutineTask",
      [
        "id",
        "title",
        "notes",
        "status",
        "order",
        "dayKey",
        "tags",
        "externalUrl",
        "internalLink",
        "createdAt",
        "updatedAt",
      ],
      routineTasks as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "RoutineSettings",
      ["id", "lastClosedDay", "createdAt", "updatedAt"],
      routineSettings as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "DeadlineTask",
      [
        "id",
        "title",
        "notes",
        "status",
        "dueDate",
        "originModule",
        "tags",
        "externalUrl",
        "internalLink",
        "completedAt",
        "createdAt",
        "updatedAt",
      ],
      deadlineTasks as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "FlexibleTask",
      [
        "id",
        "title",
        "category",
        "lastCompletedAt",
        "createdAt",
        "updatedAt",
      ],
      flexibleTasks as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "Mood",
      ["id", "classification", "intensity", "trigger", "reflection", "createdAt"],
      moods as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "FatherhoodSettings",
      [
        "id",
        "parentBirth",
        "childBirth",
        "childName",
        "lastInsightAt",
        "createdAt",
        "updatedAt",
      ],
      fatherhoodSettings as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "FatherhoodActivity",
      [
        "id",
        "title",
        "description",
        "ageMinMonths",
        "ageMaxMonths",
        "category",
        "doneAt",
        "createdAt",
      ],
      fatherhoodActivities as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "ExpenseSettings",
      ["id", "salary", "currency", "monthKey", "createdAt", "updatedAt"],
      expenseSettings as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "BudgetBlock",
      [
        "id",
        "label",
        "amount",
        "color",
        "percentage",
        "order",
        "createdAt",
        "updatedAt",
      ],
      budgetBlocks as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "Bill",
      [
        "id",
        "label",
        "amount",
        "dueDate",
        "status",
        "category",
        "paidAt",
        "recurring",
        "createdAt",
        "updatedAt",
      ],
      bills as unknown as Array<Record<string, unknown>>
    );
    // AiProvider: redact apiKey
    emitInsert(
      "AiProvider",
      [
        "id",
        "name",
        "label",
        "apiKey_redacted",
        "model",
        "baseUrl",
        "active",
        "config",
        "createdAt",
        "updatedAt",
      ],
      aiProviders.map((p) => ({
        id: p.id,
        name: p.name,
        label: p.label,
        apiKey_redacted: null,
        model: p.model,
        baseUrl: p.baseUrl,
        active: p.active,
        config: p.config,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })) as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "QuickLink",
      [
        "id",
        "ownerModule",
        "ownerEntityId",
        "kind",
        "url",
        "targetModule",
        "targetEntityId",
        "label",
        "createdAt",
      ],
      quickLinks as unknown as Array<Record<string, unknown>>
    );
    emitInsert(
      "AiInsight",
      ["id", "module", "kind", "content", "createdAt"],
      aiInsights as unknown as Array<Record<string, unknown>>
    );

    lines.push("COMMIT;");
    lines.push("");
    lines.push("-- END OF EXPORT");

    const sql = lines.join("\n");
    const filename = `lifeos-export-${new Date().toISOString().slice(0, 10)}.sql`;

    return new NextResponse(sql, {
      status: 200,
      headers: {
        "Content-Type": "application/sql; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
