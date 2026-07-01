import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/stats
// Lightweight record counts for the Dashboard data toolbar.
export async function GET() {
  try {
    const [
      logs,
      routine,
      prazo,
      flexivel,
      moods,
      activities,
      bills,
      blocks,
    ] = await Promise.all([
      db.log.count(),
      db.routineTask.count(),
      db.deadlineTask.count(),
      db.flexibleTask.count(),
      db.mood.count(),
      db.fatherhoodActivity.count(),
      db.bill.count(),
      db.budgetBlock.count(),
    ]);

    return NextResponse.json({
      counts: {
        logs,
        routine,
        prazo,
        flexivel,
        moods,
        activities,
        bills,
        blocks,
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
