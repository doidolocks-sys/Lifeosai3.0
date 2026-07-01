import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

const VALID_COLORS = new Set([
  "cyan",
  "magenta",
  "purple",
  "green",
  "amber",
  "red",
  "blue",
]);

// POST /api/gastos/block — create a BudgetBlock
// Body: { label, amount, color?, order? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { label, amount, color, order } = body ?? {};

    if (!label || !String(label).trim()) {
      return NextResponse.json({ error: "label é obrigatório" }, { status: 400 });
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      return NextResponse.json(
        { error: "amount deve ser número >= 0" },
        { status: 400 }
      );
    }

    const safeColor =
      typeof color === "string" && VALID_COLORS.has(color) ? color : "cyan";
    const safeOrder =
      typeof order === "number" && Number.isFinite(order) ? Math.floor(order) : 0;

    const block = await db.budgetBlock.create({
      data: {
        label: String(label).trim().slice(0, 200),
        amount: parsedAmount,
        color: safeColor,
        order: safeOrder,
      },
    });
    return NextResponse.json({ block });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
