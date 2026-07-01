import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/ai-provider/active
// Returns the currently active provider (with masked apiKey) or null.
// Used by the UI to display which provider the AI is using right now.
export async function GET() {
  try {
    const provider = await db.aiProvider.findFirst({
      where: { active: true },
      orderBy: { updatedAt: "desc" },
    });
    if (!provider) {
      return NextResponse.json({ provider: null });
    }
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
