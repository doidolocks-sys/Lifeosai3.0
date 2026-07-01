import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat, extractJson } from "@/lib/ai/llm";
import { todayKey } from "@/lib/date";

interface ExtractedTask {
  title: string;
  tags?: string[];
  notes?: string;
}

// POST /api/rotina/ai-bulk
// Body: { text: string }
// Parses pasted text with the LLM, extracts routine tasks, creates them in bulk.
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

    const today = todayKey();

    const system = `Você é um parser de produtividade. O usuário colará um bloco de texto livre (anotações, lista mental, brainstorm, recado, etc.).
Sua tarefa: extrair TODAS as atividades/tarefas diárias implícitas no texto e devolver como JSON.

Regras de extração:
- Cada tarefa deve ser uma ação executável no dia (começar por verbo quando possível).
- "tags": palavras-chave de categorização encontradas (ex: "saúde", "trabalho", "casa", "estudo"). Máx 4 por tarefa.
- "notes": detalhes/contexto adicional extraído do texto (datas relativas, valores, observações). Pode ser null.
- NÃO invente tarefas que não estão implícitas no texto.
- Se o texto não contiver tarefas, retorne { "tasks": [] }.
- Idioma: português do Brasil.`;

    const user = `TEXTO DO USUÁRIO:\n"""\n${text}\n"""\n\nDevolva JSON no formato: { "tasks": [ { "title": string, "tags": string[], "notes": string | null } ] }`;

    const raw = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: true }
    );

    const parsed = extractJson<{ tasks?: ExtractedTask[] }>(raw);
    const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];

    if (tasks.length === 0) {
      return NextResponse.json({
        created: [],
        count: 0,
        message: "A IA não identificou tarefas no texto fornecido.",
      });
    }

    const baseOrder = await db.routineTask.count();
    const created = [];
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      const title = String(t.title ?? "").trim().slice(0, 200);
      if (!title) continue;
      const tags = Array.isArray(t.tags)
        ? t.tags
            .map((s) => String(s).trim())
            .filter(Boolean)
            .slice(0, 4)
            .join(", ")
        : null;
      const notes = t.notes ? String(t.notes).trim().slice(0, 500) : null;
      const task = await db.routineTask.create({
        data: {
          title,
          tags: tags || null,
          notes: notes || null,
          status: "PENDENTE",
          order: baseOrder + i,
          dayKey: today,
        },
      });
      created.push(task);
    }

    return NextResponse.json({
      created,
      count: created.length,
      message: `${created.length} tarefa(s) extraída(s) pela IA.`,
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
