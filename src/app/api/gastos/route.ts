import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/gastos — returns settings + blocks + bills
export async function GET() {
  try {
    let settings = await db.expenseSettings.findUnique({
      where: { id: "singleton" },
    });
    if (!settings) {
      settings = await db.expenseSettings.create({
        data: { id: "singleton", salary: 0, currency: "BRL" },
      });
    }
    const [blocks, bills] = await Promise.all([
      db.budgetBlock.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
      db.bill.findMany({
        orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
      }),
    ]);
    return NextResponse.json({ settings, blocks, bills });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/gastos — create a Bill
// Body: { label, amount, dueDate?, category?, recurring? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { label, amount, dueDate, category, recurring } = body ?? {};

    if (!label || !String(label).trim()) {
      return NextResponse.json({ error: "label é obrigatório" }, { status: 400 });
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      return NextResponse.json({ error: "amount deve ser número >= 0" }, { status: 400 });
    }

    const bill = await db.bill.create({
      data: {
        label: String(label).trim().slice(0, 200),
        amount: parsedAmount,
        dueDate: dueDate ? new Date(dueDate) : null,
        category: category ? String(category).trim().slice(0, 60) : null,
        recurring: Boolean(recurring),
        status: "PENDENTE",
      },
    });
    return NextResponse.json({ bill });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
