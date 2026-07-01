import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/flexivel
export async function GET() {
  try {
    const tasks = await db.flexibleTask.findMany({
      orderBy: [{ lastCompletedAt: "asc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ tasks });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/flexivel  Body: { title, category? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, category } = body ?? {};
    if (!title || !title.trim()) {
      return NextResponse.json({ error: "title obrigatório" }, { status: 400 });
    }
    const task = await db.flexibleTask.create({
      data: {
        title: title.trim(),
        category: typeof category === "string" ? category.trim() || null : null,
        lastCompletedAt: null,
      },
    });
    return NextResponse.json({ task });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
