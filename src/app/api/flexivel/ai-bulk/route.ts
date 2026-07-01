import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat, extractJson } from "@/lib/ai/llm";
import { parseDateFlexible } from "@/lib/date";

interface ExtractedFlex {
  title: string;
  category?: string | null;
  lastCompletedAt?: string | null;
}

// POST /api/flexivel/ai-bulk  Body: { text: string }
// Extract flexible tasks from pasted text.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text: string = (body?.text ?? "").trim();
    if (!text) return NextResponse.json({ error: "Texto vazio." }, { status: 400 });
    if (text.length > 8000)
      return NextResponse.json({ error: "Texto muito longo." }, { status: 400 });

    const system = `Você é um parser de tarefas flexíveis (esporádicas). O usuário colará um bloco de texto livre.
Extraia TODAS as atividades "esporádicas" e devolva como JSON.

Regras:
- "title": nome da atividade esporádica (ex: "leitura para entretenimento", "correr na rua", "estudar musica").
- "category": a razão/categoria da atividade. Use UM destes valores quando possível: "entretenimento", "estudo", "treino", "auto-cuidado", "jogos cognitivos", "relacionamento", "motivação", "saúde", "organização", "finanças". Se não encaixar em nenhum, crie uma categoria curta em minúsculas.
- "lastCompletedAt": data da última vez que foi feito, no formato DD/MM/YYYY se mencionada. Se não mencionada, omita ou use null.
- NÃO extraia tarefas com prazo obrigatório (essas vão para outro módulo).
- Se não houver atividades esporádicas, retorne { "tasks": [] }.
- Idioma: português do Brasil.`;

    const user = `TEXTO:\n"""\n${text}\n"""\n\nDevolva: { "tasks": [ { "title": string, "category": string | null, "lastCompletedAt": string | null } ] }`;

    const raw = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: true }
    );

    const parsed = extractJson<{ tasks?: ExtractedFlex[] }>(raw);
    const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];

    if (tasks.length === 0) {
      return NextResponse.json({
        created: [],
        count: 0,
        message: "A IA não identificou atividades esporádicas no texto.",
      });
    }

    const created = [];
    for (const t of tasks) {
      const title = String(t.title ?? "").trim().slice(0, 200);
      if (!title) continue;

      const category = t.category ? String(t.category).trim().slice(0, 50) : null;

      let lastCompletedAt: Date | null = null;
      if (t.lastCompletedAt && typeof t.lastCompletedAt === "string") {
        lastCompletedAt = parseDateFlexible(t.lastCompletedAt.trim());
      }

      const task = await db.flexibleTask.create({
        data: {
          title,
          category,
          lastCompletedAt,
        },
      });
      created.push({ id: task.id, title: task.title });
    }

    return NextResponse.json({
      created,
      count: created.length,
      message: `${created.length} atividade(s) flexível(is) extraída(s) pela IA.`,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
