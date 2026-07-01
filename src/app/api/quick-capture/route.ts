import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat, extractJson } from "@/lib/ai/llm";

// POST /api/quick-capture
// Single-shot AI capture: takes one piece of free text (a thought, reminder,
// bill, task...) and the LLM determines which module it belongs to + extracts
// structured fields. Returns the created entity with full info so the UI can
// show a confirmation toast + offer to navigate to the module.
//
// Input body: { text: string }
// Output: {
//   module: "ROTINA" | "PRAZO" | "FLEXIVEL" | "BILL",
//   entity: { id, title, ...fields },
//   confidence: "high" | "medium" | "low",
//   rationale: string,            // why the AI picked this module
//   navigateUrl: string           // module URL for "Ver no módulo" button
// }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const text: string = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      return NextResponse.json(
        { error: "Texto vazio. Digite algo para a IA capturar." },
        { status: 400 }
      );
    }
    if (text.length > 500) {
      return NextResponse.json(
        { error: "Texto muito longo para quick-capture (máx 500 caracteres). Use Importar via IA para textos maiores." },
        { status: 400 }
      );
    }

    const todayIso = new Date().toISOString().slice(0, 10);

    const system = `Você é o quick-capture neural do LIFE OS IA. Recebe UMA frase/anotação do usuário e decide para qual módulo ela deve ir, extraindo os campos estruturados.

Regras:
- Responda SEMPRE em JSON válido (sem markdown, sem texto extra).
- Escolha exatamente UM "module":
  - "ROTINA" → tarefa diária recorrente sem data (ex: "tomar café", "estudar 30min por dia", "ler 10 páginas"). Não tem deadline.
  - "PRAZO" → tarefa com data específica (ex: "reunião amanhã 14h", "entregar projeto sexta", "médico dia 15/06"). Use dueDate ISO YYYY-MM-DD.
  - "FLEXIVEL" → lembrete sem data fixa (ex: "trocar óleo do carro", "regar plantas"). Use category (string) opcional para categorizar.
  - "BILL" → conta a pagar com valor (ex: "luz R$ 150", "aluguel 1800 vence dia 10"). Use amount (número), dueDate ISO YYYY-MM-DD se houver, category (string) opcional, recurring (boolean) se recorrente.
- Para datas relativas (hoje, amanhã, depois de amanhã, sexta, dia 10), calcule a data absoluta em ISO YYYY-MM-DD considerando hoje = ${todayIso}.
- "confidence": "high" se a classificação for óbvia; "medium" se houver alguma ambiguidade; "low" se for incerta.
- "rationale": frase curta (máx 80 chars) em pt-BR explicando por que escolheu esse módulo. Ex: "Tem data específica → tarefa com prazo."

Formato de resposta:
{
  "module": "ROTINA" | "PRAZO" | "FLEXIVEL" | "BILL",
  "fields": {
    "title": "string",                    // para ROTINA, PRAZO, FLEXIVEL
    "label": "string",                    // para BILL (nome da conta)
    "dueDate": "YYYY-MM-DD",              // para PRAZO e BILL (se houver)
    "amount": number,                     // para BILL
    "category": "string",                 // para BILL e FLEXIVEL (opcional)
    "recurring": boolean,                 // para BILL (opcional)
  },
  "confidence": "high" | "medium" | "low",
  "rationale": "string"
}`;

    const user = `CAPTURA:
${text}`;

    const raw = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: true }
    );

    const parsed = extractJson<{
      module?: string;
      fields?: Record<string, unknown>;
      confidence?: string;
      rationale?: string;
    }>(raw);

    const targetModule = String(parsed.module ?? "").toUpperCase();
    const fields = parsed.fields ?? {};
    const confidence = String(parsed.confidence ?? "medium").toLowerCase();
    const rationale = String(parsed.rationale ?? "").slice(0, 200);

    if (!["ROTINA", "PRAZO", "FLEXIVEL", "BILL"].includes(targetModule)) {
      return NextResponse.json(
        {
          error:
            "IA não conseguiu classificar a captura em nenhum módulo. Tente reformular.",
        },
        { status: 422 }
      );
    }

    // Create the entity in the chosen module
    let entity: Record<string, unknown> = {};
    let navigateUrl = "/";

    if (targetModule === "ROTINA") {
      const title = String(fields.title ?? "").trim();
      if (!title) {
        return NextResponse.json(
          { error: "IA não extraiu título da tarefa." },
          { status: 422 }
        );
      }
      const created = await db.routineTask.create({
        data: {
          title,
          tags: typeof fields.tags === "string" ? fields.tags : null,
          status: "PENDENTE",
        },
      });
      entity = created as unknown as Record<string, unknown>;
      navigateUrl = "/?module=ROTINA";
    } else if (targetModule === "PRAZO") {
      const title = String(fields.title ?? "").trim();
      if (!title) {
        return NextResponse.json(
          { error: "IA não extraiu título da tarefa." },
          { status: 422 }
        );
      }
      const dueDate = parseDate(fields.dueDate);
      if (!dueDate) {
        return NextResponse.json(
          { error: "IA não conseguiu determinar a data limite." },
          { status: 422 }
        );
      }
      const created = await db.deadlineTask.create({
        data: {
          title,
          dueDate,
          tags: typeof fields.tags === "string" ? fields.tags : null,
          status: "PENDENTE",
        },
      });
      entity = created as unknown as Record<string, unknown>;
      navigateUrl = "/?module=PRAZO";
    } else if (targetModule === "FLEXIVEL") {
      const title = String(fields.title ?? "").trim();
      if (!title) {
        return NextResponse.json(
          { error: "IA não extraiu título do lembrete." },
          { status: 422 }
        );
      }
      const created = await db.flexibleTask.create({
        data: {
          title,
          category:
            typeof fields.category === "string" ? fields.category : null,
        },
      });
      entity = created as unknown as Record<string, unknown>;
      navigateUrl = "/?module=FLEXIVEL";
    } else if (targetModule === "BILL") {
      const label = String(fields.label ?? fields.title ?? "").trim();
      if (!label) {
        return NextResponse.json(
          { error: "IA não extraiu nome da conta." },
          { status: 422 }
        );
      }
      const amount =
        typeof fields.amount === "number"
          ? fields.amount
          : typeof fields.amount === "string"
            ? parseFloat(fields.amount)
            : NaN;
      if (!isFinite(amount)) {
        return NextResponse.json(
          { error: "IA não conseguiu extrair o valor da conta." },
          { status: 422 }
        );
      }
      const dueDate = parseDate(fields.dueDate);
      const created = await db.bill.create({
        data: {
          label,
          amount,
          dueDate,
          category:
            typeof fields.category === "string" ? fields.category : null,
          recurring: Boolean(fields.recurring),
          status: "PENDENTE",
        },
      });
      entity = created as unknown as Record<string, unknown>;
      navigateUrl = "/?module=GASTOS";
    }

    const entityTitle =
      targetModule === "BILL"
        ? String((entity as { label?: string }).label ?? "")
        : String((entity as { title?: string }).title ?? "");

    // global log
    await db.log.create({
      data: {
        module: "DASHBOARD",
        action: "QUICK_CAPTURE",
        entityType: targetModule,
        entityId: String(entity.id ?? ""),
        title: `Quick capture → ${targetModule}: ${truncate(entityTitle, 60)}`,
        description: text.slice(0, 200),
        meta: JSON.stringify({
          module: targetModule,
          confidence,
          rationale,
          textLength: text.length,
        }),
      },
    });

    return NextResponse.json({
      module: targetModule,
      entity,
      confidence,
      rationale,
      navigateUrl,
    });
  } catch (e) {
    console.error("[quick-capture] error:", e);
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}

function parseDate(v: unknown): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  const s = String(v).trim();
  if (!s) return null;
  const m = s.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (m) {
    const d = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`);
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
