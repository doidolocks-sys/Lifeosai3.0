import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat, extractJson } from "@/lib/ai/llm";
import { addDays } from "@/lib/date";

interface ExtractedDeadline {
  title: string;
  dueDate?: string; // ISO yyyy-mm-dd or relative
  tags?: string[];
  notes?: string;
}

// POST /api/prazo/ai-bulk  Body: { text: string }
// Extract deadline tasks from pasted text. AI extracts dates (relative + absolute),
// tags, and notes. Relative dates resolved to absolute ISO from "today".
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text: string = (body?.text ?? "").trim();
    if (!text) {
      return NextResponse.json({ error: "Texto vazio." }, { status: 400 });
    }
    if (text.length > 8000) {
      return NextResponse.json({ error: "Texto muito longo." }, { status: 400 });
    }

    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);

    const system = `Você é um parser de tarefas com prazo. O usuário colará um bloco de texto livre.
Extraia TODAS as tarefas que NÃO são diárias (têm uma data/prazo associado) e devolva como JSON.

Regras:
- "title": ação executável (verbo no início quando possível).
- "dueDate": data no formato ISO YYYY-MM-DD. Resolva datas relativas ("hoje", "amanhã", "sexta", "próxima semana") em relação a hoje (${todayIso}). Se não houver data clara, use null e a tarefa receberá prazo padrão de 2 dias.
- "tags": palavras-chave (máx 4). "notes": contexto/valores/detalhes extraídos.
- Extraia valores monetários (R$, %) e coloque nas notes quando relevante.
- Se o texto não contiver tarefas com prazo, retorne { "tasks": [] }.
- Idioma: português do Brasil.`;

    const user = `TEXTO:\n"""\n${text}\n"""\n\nDevolva: { "tasks": [ { "title": string, "dueDate": string | null, "tags": string[], "notes": string | null } ] }`;

    const raw = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: true }
    );

    const parsed = extractJson<{ tasks?: ExtractedDeadline[] }>(raw);
    const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];

    if (tasks.length === 0) {
      return NextResponse.json({
        created: [],
        count: 0,
        message: "A IA não identificou tarefas com prazo no texto.",
      });
    }

    const created = [];
    for (const t of tasks) {
      const title = String(t.title ?? "").trim().slice(0, 200);
      if (!title) continue;
      let due: Date;
      if (t.dueDate) {
        const parsedDate = new Date(t.dueDate);
        due = isNaN(parsedDate.getTime()) ? addDays(now, 2) : parsedDate;
      } else {
        due = addDays(now, 2);
      }
      const tags = Array.isArray(t.tags)
        ? t.tags.map((s) => String(s).trim()).filter(Boolean).slice(0, 4).join(", ")
        : null;
      const notes = t.notes ? String(t.notes).trim().slice(0, 500) : null;
      const task = await db.deadlineTask.create({
        data: {
          title,
          notes: notes || null,
          status: "PENDENTE",
          dueDate: due,
          tags: tags || null,
        },
      });
      created.push(task);
    }

    return NextResponse.json({
      created,
      count: created.length,
      message: `${created.length} tarefa(s) com prazo extraída(s) pela IA.`,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
