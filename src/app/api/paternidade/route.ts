import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/paternidade — returns settings + all activities
export async function GET() {
  try {
    let settings = await db.fatherhoodSettings.findUnique({
      where: { id: "singleton" },
    });
    // auto-create default settings if none exist
    if (!settings) {
      const defaultChildBirth = new Date();
      defaultChildBirth.setFullYear(defaultChildBirth.getFullYear() - 1);
      const defaultParentBirth = new Date();
      defaultParentBirth.setFullYear(defaultParentBirth.getFullYear() - 30);
      settings = await db.fatherhoodSettings.create({
        data: {
          id: "singleton",
          parentBirth: defaultParentBirth,
          childBirth: defaultChildBirth,
          childName: "Nicolas",
        },
      });
    }
    const activities = await db.fatherhoodActivity.findMany({
      orderBy: [{ doneAt: "desc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ settings, activities });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/paternidade — create an activity
// Body: { title, description?, category?, ageMinMonths?, ageMaxMonths? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, description, category, ageMinMonths, ageMaxMonths } = body ?? {};
    if (!title || !String(title).trim()) {
      return NextResponse.json({ error: "title é obrigatório" }, { status: 400 });
    }
    const activity = await db.fatherhoodActivity.create({
      data: {
        title: String(title).trim().slice(0, 200),
        description: description ? String(description).trim().slice(0, 1000) : null,
        category: category ? String(category).trim() : null,
        ageMinMonths:
          typeof ageMinMonths === "number" && ageMinMonths >= 0 ? ageMinMonths : null,
        ageMaxMonths:
          typeof ageMaxMonths === "number" && ageMaxMonths >= 0 ? ageMaxMonths : null,
      },
    });
    return NextResponse.json({ activity });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
