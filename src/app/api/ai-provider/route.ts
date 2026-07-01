import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { invalidateActiveProviderCache } from "@/lib/ai/llm";

const ALLOWED_NAMES = new Set([
  "zai",
  "openai",
  "anthropic",
  "groq",
  "openai-compatible",
  "together",
  "openrouter",
  "deepseek",
  "mistral",
  "local",
  "ollama",
]);

// GET /api/ai-provider — list all providers, active first then by createdAt
export async function GET() {
  try {
    const providers = await db.aiProvider.findMany({
      orderBy: [{ active: "desc" }, { createdAt: "asc" }],
    });
    // Mask apiKey in the list response — only show whether one is set
    const safe = providers.map((p) => ({
      ...p,
      apiKey: p.apiKey ? "••••••••" : null,
      hasApiKey: !!p.apiKey,
    }));
    return NextResponse.json({ providers: safe });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/ai-provider — create a new provider.
// If active=true, deactivate all others first (transaction).
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, label, apiKey, model, baseUrl, active, config } = body ?? {};

    if (!name || !ALLOWED_NAMES.has(String(name))) {
      return NextResponse.json(
        {
          error: `name inválido. Permitidos: ${[...ALLOWED_NAMES].join(", ")}`,
        },
        { status: 400 }
      );
    }
    if (!label || !String(label).trim()) {
      return NextResponse.json({ error: "label é obrigatório" }, { status: 400 });
    }

    const wantActive = Boolean(active);
    const lowerName = String(name).toLowerCase().trim();

    // baseUrl is required for openai-compatible providers (not for zai/anthropic
    // since they have fixed URLs — though still allowed for openai variants).
    const needsBaseUrl = ["openai-compatible", "local", "ollama"].includes(
      lowerName
    );
    if (needsBaseUrl && !baseUrl) {
      return NextResponse.json(
        { error: "baseUrl é obrigatório para este provedor" },
        { status: 400 }
      );
    }

    const data: Parameters<typeof db.aiProvider.create>[0]["data"] = {
      name: lowerName,
      label: String(label).trim(),
      apiKey: apiKey ? String(apiKey).trim() : null,
      model: model ? String(model).trim() : null,
      baseUrl: baseUrl ? String(baseUrl).trim() : null,
      active: wantActive,
      config:
        config && typeof config === "object"
          ? JSON.stringify(config)
          : null,
    };

    const provider = await db.$transaction(async (tx) => {
      if (wantActive) {
        await tx.aiProvider.updateMany({
          where: { active: true },
          data: { active: false },
        });
      }
      return tx.aiProvider.create({ data });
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
