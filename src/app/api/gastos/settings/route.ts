import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// PUT /api/gastos/settings — upsert salary/currency/monthKey
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { salary, currency, monthKey } = body ?? {};

    const data: {
      salary?: number;
      currency?: string;
      monthKey?: string;
    } = {};

    if (salary !== undefined) {
      const s = Number(salary);
      if (!Number.isFinite(s) || s < 0) {
        return NextResponse.json(
          { error: "salary deve ser número >= 0" },
          { status: 400 }
        );
      }
      data.salary = s;
    }
    if (currency && typeof currency === "string") {
      data.currency = currency.trim().slice(0, 8) || "BRL";
    }
    if (monthKey && typeof monthKey === "string") {
      data.monthKey = monthKey.trim().slice(0, 10);
    }

    const settings = await db.expenseSettings.upsert({
      where: { id: "singleton" },
      create: {
        id: "singleton",
        salary: data.salary ?? 0,
        currency: data.currency ?? "BRL",
        monthKey: data.monthKey ?? null,
      },
      update: data,
    });

    return NextResponse.json({ settings });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
