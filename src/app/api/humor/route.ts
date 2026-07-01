import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { MOOD_KEYS } from "@/lib/humor";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const limit = Number(url.searchParams.get("limit") ?? "50");
    const moods = await db.mood.findMany({
      orderBy: { createdAt: "desc" },
      take: Math.min(limit, 500),
    });
    return NextResponse.json({ moods });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { classification, intensity, trigger, reflection } = body ?? {};
    if (!classification || !MOOD_KEYS.includes(classification)) {
      return NextResponse.json(
        { error: "classification inválido" },
        { status: 400 }
      );
    }
    const i = Math.max(0, Math.min(10, Number(intensity ?? 5)));
    const mood = await db.mood.create({
      data: {
        classification,
        intensity: i,
        trigger: trigger ?? null,
        reflection: reflection ?? null,
      },
    });
    return NextResponse.json({ mood });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (id) {
      await db.mood.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }
    await db.mood.deleteMany({});
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
