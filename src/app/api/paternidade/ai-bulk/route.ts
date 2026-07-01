import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat, extractJson } from "@/lib/ai/llm";
import { ageFromBirth } from "@/lib/date";

interface ExtractedActivity {
  title: string;
  description?: string;
  category?: string;
  ageMinMonths?: number;
  ageMaxMonths?: number;
}

// POST /api/paternidade/ai-bulk
// Body: { text: string }
// Parses pasted text with the LLM, extracts fatherhood activities, creates them in bulk.
// If settings exist, the child's current age (in months) is sent as context.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text: string = (body?.text ?? "").trim();
    if (!text) {
      return NextResponse.json(
        { error: "Cole um bloco de texto para a IA analisar." },
        { status: 400 }
      );
    }
    if (text.length > 8000) {
      return NextResponse.json(
        { error: "Texto muito longo (máx 8000 caracteres)." },
        { status: 400 }
      );
    }

    const settings = await db.fatherhoodSettings.findUnique({
      where: { id: "singleton" },
    });
    const childAge = settings
      ? ageFromBirth(settings.childBirth)
      : null;
    const ageContext = childAge
      ? `Contexto: o filho se chama ${settings?.childName ?? "a criança"} e tem ${childAge.totalMonths} meses (~${childAge.years}a ${childAge.months}m). Sugira atividades apropriadas para essa faixa quando aplicável.`
      : "Contexto: idade do filho não configurada.";

    const system = `Você é um assistente de paternidade. O usuário colará um bloco de texto livre (anotações, ideias, lista de atividades, lembretes).
Sua tarefa: extrair TODAS as atividades de paternidade/desenvolvimento infantil implícitas no texto e devolver como JSON.

Regras de extração:
- Cada atividade deve ser uma ação ou experiência educativa/lúdica/cuidado com a criança.
- "category": uma de "motor", "cognitive", "emotional", "creative" (ou null se incerto).
- "ageMinMonths"/"ageMaxMonths": faixa etária ideal em meses (inteiros), se mencionada ou inferível. Use null se não aplicável.
- "description": detalhes/benefícios da atividade, extraídos do texto. Pode ser null.
- NÃO invente atividades que não estão implícitas no texto.
- Se o texto não contiver atividades, retorne { "activities": [] }.
- Idioma: português do Brasil.
${ageContext}`;

    const user = `TEXTO DO USUÁRIO:\n"""\n${text}\n"""\n\nDevolva JSON no formato: { "activities": [ { "title": string, "description": string | null, "category": "motor" | "cognitive" | "emotional" | "creative" | null, "ageMinMonths": number | null, "ageMaxMonths": number | null } ] }`;

    const raw = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: true }
    );

    const parsed = extractJson<{ activities?: ExtractedActivity[] }>(raw);
    const activities = Array.isArray(parsed.activities) ? parsed.activities : [];

    if (activities.length === 0) {
      return NextResponse.json({
        created: [],
        count: 0,
        message: "A IA não identificou atividades no texto fornecido.",
      });
    }

    const validCategories = new Set(["motor", "cognitive", "emotional", "creative"]);
    const created = [];
    for (const a of activities) {
      const title = String(a.title ?? "").trim().slice(0, 200);
      if (!title) continue;
      const cat = a.category && validCategories.has(a.category) ? a.category : null;
      const activity = await db.fatherhoodActivity.create({
        data: {
          title,
          description: a.description ? String(a.description).trim().slice(0, 1000) : null,
          category: cat,
          ageMinMonths:
            typeof a.ageMinMonths === "number" && a.ageMinMonths >= 0 ? a.ageMinMonths : null,
          ageMaxMonths:
            typeof a.ageMaxMonths === "number" && a.ageMaxMonths >= 0 ? a.ageMaxMonths : null,
        },
      });
      created.push(activity);
    }

    return NextResponse.json({
      created,
      count: created.length,
      message: `${created.length} atividade(s) extraída(s) pela IA.`,
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
