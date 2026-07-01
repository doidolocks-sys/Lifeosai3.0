import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// PUT /api/paternidade/settings — upsert the singleton settings
// Body: { parentBirth, childBirth, childName }
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { parentBirth, childBirth, childName } = body ?? {};

    if (!childBirth) {
      return NextResponse.json(
        { error: "childBirth é obrigatório (data de nascimento do filho)" },
        { status: 400 }
      );
    }

    const data: {
      childBirth: Date;
      parentBirth?: Date;
      childName?: string;
    } = {
      childBirth: new Date(childBirth),
    };
    if (parentBirth) data.parentBirth = new Date(parentBirth);
    if (childName && String(childName).trim()) data.childName = String(childName).trim().slice(0, 100);

    const settings = await db.fatherhoodSettings.upsert({
      where: { id: "singleton" },
      create: {
        id: "singleton",
        childBirth: data.childBirth,
        parentBirth: data.parentBirth ?? new Date(),
        childName: data.childName ?? "Nicolas",
      },
      update: data,
    });

    return NextResponse.json({ settings });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
