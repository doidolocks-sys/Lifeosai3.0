import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/quick-link?ownerModule=ROTINA&ownerEntityId=xxx
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const ownerModule = url.searchParams.get("ownerModule");
    const ownerEntityId = url.searchParams.get("ownerEntityId");
    const where: { ownerModule?: string; ownerEntityId?: string } = {};
    if (ownerModule) where.ownerModule = ownerModule;
    if (ownerEntityId) where.ownerEntityId = ownerEntityId;
    const links = await db.quickLink.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ links });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/quick-link
// Body: { ownerModule, ownerEntityId?, kind: "EXTERNAL"|"INTERNAL", url?, targetModule?, targetEntityId?, label? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { ownerModule, ownerEntityId, kind, url, targetModule, targetEntityId, label } =
      body ?? {};
    if (!ownerModule || !kind) {
      return NextResponse.json(
        { error: "ownerModule e kind são obrigatórios" },
        { status: 400 }
      );
    }
    if (kind === "EXTERNAL" && !url) {
      return NextResponse.json(
        { error: "url é obrigatório para link externo" },
        { status: 400 }
      );
    }
    if (kind === "INTERNAL" && !targetModule) {
      return NextResponse.json(
        { error: "targetModule é obrigatório para link interno" },
        { status: 400 }
      );
    }
    const link = await db.quickLink.create({
      data: {
        ownerModule,
        ownerEntityId: ownerEntityId ?? null,
        kind,
        url: url ?? null,
        targetModule: targetModule ?? null,
        targetEntityId: targetEntityId ?? null,
        label: label ?? null,
      },
    });
    return NextResponse.json({ link });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// DELETE /api/quick-link?id=xxx
export async function DELETE(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id obrigatório" }, { status: 400 });
    }
    await db.quickLink.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
