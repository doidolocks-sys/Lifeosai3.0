import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { invalidateActiveProviderCache } from "@/lib/ai/llm";

// PATCH /api/ai-provider/[id]
// Body: { name?, label?, apiKey?, model?, baseUrl?, active?, config? }
// If active=true, deactivate all others first (transaction).
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    const existing = await db.aiProvider.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "provedor não encontrado" },
        { status: 404 }
      );
    }

    const data: Record<string, unknown> = {};
    if (typeof body?.label === "string" && body.label.trim()) {
      data.label = body.label.trim();
    }
    if (typeof body?.name === "string" && body.name.trim()) {
      data.name = body.name.trim().toLowerCase();
    }
    // apiKey: only update if a non-empty string is provided AND it's not the
    // masked placeholder "••••••••" returned by GET.
    if (typeof body?.apiKey === "string" && body.apiKey.trim()) {
      if (body.apiKey !== "••••••••") {
        data.apiKey = body.apiKey.trim();
      }
    }
    if (typeof body?.model === "string") {
      data.model = body.model.trim() || null;
    }
    if (typeof body?.baseUrl === "string") {
      data.baseUrl = body.baseUrl.trim() || null;
    }
    if (body?.config !== undefined) {
      data.config =
        body.config && typeof body.config === "object"
          ? JSON.stringify(body.config)
          : null;
    }
    if (typeof body?.active === "boolean") {
      data.active = body.active;
    }

    const wantActive = data.active === true;

    const provider = await db.$transaction(async (tx) => {
      if (wantActive) {
        await tx.aiProvider.updateMany({
          where: { active: true, NOT: { id } },
          data: { active: false },
        });
      }
      return tx.aiProvider.update({ where: { id }, data });
    });

    invalidateActiveProviderCache();

    return NextResponse.json({
      provider: {
        ...provider,
        apiKey: provider.apiKey ? "••••••••" : null,
        hasApiKey: !!provider.apiKey,
      },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// DELETE /api/ai-provider/[id]
// Allow delete. If the deleted provider was active, the system falls back to
// the default ZAI (no other provider is auto-activated).
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.aiProvider.delete({ where: { id } });
    invalidateActiveProviderCache();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
