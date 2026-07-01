import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat, extractJson } from "@/lib/ai/llm";
import { ageFromBirth } from "@/lib/date";

interface SuggestedActivity {
  title: string;
  description: string;
  category: "motor" | "cognitive" | "emotional" | "creative";
  ageMinMonths: number;
  ageMaxMonths: number;
}

// POST /api/paternidade/ai-suggest
// Body: {} (uses existing settings) or { focus?: string }
// The LLM generates 5 age-appropriate activity suggestions based on the child's
// current age. Created as activities (pending, not done).
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const focus: string = body?.focus ? String(body.focus).trim().slice(0, 300) : "";

    const settings = await db.fatherhoodSettings.findUnique({
      where: { id: "singleton" },
    });
    if (!settings) {
      return NextResponse.json(
        { error: "Configure os dados do filho antes de pedir sugestões." },
        { status: 400 }
      );
    }

    const age = ageFromBirth(settings.childBirth);

    // fetch activities already done to avoid suggesting repeats
    const doneTitles = await db.fatherhoodActivity.findMany({
      where: { doneAt: { not: null } },
      select: { title: true },
      take: 20,
    });
    const doneList = doneTitles.map((d) => d.title).join(", ") || "nenhuma";

    const system = `Você é um especialista em desenvolvimento infantil e paternidade ativa.
Sua tarefa: sugerir 5 atividades apropriadas para a idade atual da criança, que o pai possa fazer com o filho.

Regras:
- Idioma: português do Brasil.
- Cada atividade deve ser prática, específica e executável.
- "category": uma de "motor", "cognitive", "emotional", "creative".
- "ageMinMonths"/"ageMaxMonths": faixa etária ideal (em meses) — pode englobar alguns meses além da idade atual.
- "description": como fazer + benefício (1-2 frases).
- Evite repetir atividades já feitas: ${doneList}.
${focus ? `- Foco especial solicitado pelo pai: "${focus}".` : ""}
- Devolva APENAS JSON.`;

    const user = `DADOS:
- Filho: ${settings.childName}
- Idade atual: ${age.totalMonths} meses (${age.years} anos e ${age.months} meses)
- Dias de vida: ${age.totalDays}

Gere 5 sugestões de atividades. Formato JSON:
{ "suggestions": [ { "title": string, "description": string, "category": "motor"|"cognitive"|"emotional"|"creative", "ageMinMonths": number, "ageMaxMonths": number } ] }`;

    const raw = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: true }
    );

    const parsed = extractJson<{ suggestions?: SuggestedActivity[] }>(raw);
    const suggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];

    if (suggestions.length === 0) {
      return NextResponse.json({
        created: [],
        count: 0,
        message: "A IA não conseguiu gerar sugestões no momento.",
      });
    }

    const validCategories = new Set(["motor", "cognitive", "emotional", "creative"]);
    const created = [];
    for (const s of suggestions) {
      const title = String(s.title ?? "").trim().slice(0, 200);
      if (!title) continue;
      const cat =
        s.category && validCategories.has(s.category) ? s.category : "creative";
      const activity = await db.fatherhoodActivity.create({
        data: {
          title,
          description: s.description ? String(s.description).trim().slice(0, 1000) : null,
          category: cat,
          ageMinMonths:
            typeof s.ageMinMonths === "number" && s.ageMinMonths >= 0
              ? s.ageMinMonths
              : Math.max(0, age.totalMonths - 1),
          ageMaxMonths:
            typeof s.ageMaxMonths === "number" && s.ageMaxMonths >= 0
              ? s.ageMaxMonths
              : age.totalMonths + 3,
        },
      });
      created.push(activity);
    }

    // update lastInsightAt
    await db.fatherhoodSettings.update({
      where: { id: "singleton" },
      data: { lastInsightAt: new Date() },
    });

    return NextResponse.json({
      created,
      count: created.length,
      message: `${created.length} atividade(s) sugerida(s) pela IA para ${settings.childName}.`,
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
