import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// POST /api/paternidade/reorder
// Body: { items: Array<{ id: string; order: number }> }
// Validates: items is an array, each entry has id (string) and order (non-negative integer). Max 100 items.
// Uses db.$transaction to update each FatherhoodActivity.order in a single transaction.
// Returns { ok: true, updated: N }.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const items = body?.items;

    if (!Array.isArray(items)) {
      return NextResponse.json(
        { error: "items deve ser um array." },
        { status: 400 }
      );
    }
    if (items.length > 100) {
      return NextResponse.json(
        { error: "Máximo de 100 itens por requisição." },
        { status: 400 }
      );
    }

    // Validate each entry: must have id (string) and order (non-negative integer).
    const clean: { id: string; order: number }[] = [];
    for (const entry of items) {
      if (!entry || typeof entry !== "object") continue;
      const id = entry.id;
      const order = entry.order;
      if (typeof id !== "string" || !id.trim()) continue;
      if (
        typeof order !== "number" ||
        !Number.isFinite(order) ||
        order < 0 ||
        !Number.isInteger(order)
      ) {
        return NextResponse.json(
          { error: "order deve ser um inteiro não-negativo." },
          { status: 400 }
        );
      }
      clean.push({ id, order });
    }

    if (clean.length === 0) {
      return NextResponse.json({ ok: true, updated: 0 });
    }

    // Single transaction: update each activity's order.
    await db.$transaction(
      clean.map((item) =>
        db.fatherhoodActivity.update({
          where: { id: item.id },
          data: { order: item.order },
        })
      )
    );

    return NextResponse.json({ ok: true, updated: clean.length });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
