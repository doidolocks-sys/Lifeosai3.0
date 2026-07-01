import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat, extractJson } from "@/lib/ai/llm";

// POST /api/import
// AI parses pasted text/JSON and distributes extracted entities to the right
// modules. Returns a summary of what was created per module.
//
// Input body: { text: string }
// Output: {
//   created: { rotina: number, prazo: number, flexivel: number, bills: number, total: number },
//   preview: Array<{ module, title, fields }>,
//   summary: string
// }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const text: string = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      return NextResponse.json(
        { error: "Texto vazio. Cole algo para a IA importar." },
        { status: 400 }
      );
    }
    if (text.length > 12000) {
      return NextResponse.json(
        { error: "Texto muito longo (máx 12000 caracteres)." },
        { status: 400 }
      );
    }

    const system = `Você é o parser neural do LIFE OS IA. Recebe um texto livre (anotações, lista mental, JSON parcial, recado, brainstorm) e deve extrair entidades estruturadas.

Regras:
- Responda SEMPRE em JSON válido (sem markdown, sem texto extra).
- Cada entidade deve ter "module" em: "ROTINA" | "PRAZO" | "FLEXIVEL" | "BILL".
  - ROTINA: tarefas diárias recorrentes (ex: "tomar café", "estudar 30min"). Sem data.
  - PRAZO: tarefas com data específica (ex: "reunião amanhã", "entregar projeto sexta"). Use dueDate ISO YYYY-MM-DD.
  - FLEXIVEL: lembretes sem data fixa (ex: "trocar óleo do carro", "regar plantas"). Use category (string) opcional para categorizar.
  - BILL: contas a pagar (ex: "luz R$ 150", "aluguel 1800 vence dia 10"). Use amount (número), dueDate ISO YYYY-MM-DD se houver, category (string) opcional, recurring (boolean) se recorrente.
- Para datas relativas (hoje, amanhã, sexta, dia 10), calcule a data absoluta em ISO YYYY-MM-DD considerando hoje = ${new Date().toISOString().slice(0, 10)}.
- Apenas inclua entidades concretas. Não invente. Não inclua observações genéricas.
- Limite de 25 entidades no total.

Formato de resposta:
{
  "items": [
    { "module": "ROTINA", "title": "string", "tags": "string opcional" },
    { "module": "PRAZO", "title": "string", "dueDate": "YYYY-MM-DD", "tags": "string opcional" },
    { "module": "FLEXIVEL", "title": "string", "category": "string opcional" },
    { "module": "BILL", "label": "string", "amount": number, "dueDate": "YYYY-MM-DD opcional", "category": "string opcional", "recurring": boolean opcional }
  ]
}`;

    const user = `TEXTO PARA PARSER:
${text}`;

    const raw = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: true }
    );

    const parsed = extractJson<{ items?: unknown[] }>(raw);
    const items = Array.isArray(parsed.items) ? parsed.items : [];

    if (items.length === 0) {
      return NextResponse.json({
        created: { rotina: 0, prazo: 0, flexivel: 0, bills: 0, total: 0 },
        preview: [],
        summary:
          "Nenhuma entidade reconhecida no texto. Tente algo como: 'Reunião amanhã 14h · Pagar luz R$150 até sexta · Estudar inglês 30min diário'",
      });
    }

    const preview: Array<{
      module: string;
      title: string;
      fields: Record<string, unknown>;
    }> = [];
    let rotinaCount = 0;
    let prazoCount = 0;
    let flexivelCount = 0;
    let billsCount = 0;

    // Process each item — validate + create
    for (const item of items.slice(0, 25)) {
      const it = item as Record<string, unknown>;
      const targetModule = String(it.module ?? "").toUpperCase();
      const title = String(it.title ?? it.label ?? "").trim();
      if (!title) continue;

      try {
        if (targetModule === "ROTINA") {
          await db.routineTask.create({
            data: {
              title,
              tags: typeof it.tags === "string" ? it.tags : null,
              status: "PENDENTE",
            },
          });
          rotinaCount++;
          preview.push({
            module: "ROTINA",
            title,
            fields: { tags: it.tags ?? null },
          });
        } else if (targetModule === "PRAZO") {
          const dueDate = parseDate(it.dueDate);
          if (!dueDate) continue;
          await db.deadlineTask.create({
            data: {
              title,
              dueDate,
              tags: typeof it.tags === "string" ? it.tags : null,
              status: "PENDENTE",
            },
          });
          prazoCount++;
          preview.push({
            module: "PRAZO",
            title,
            fields: { dueDate: dueDate.toISOString().slice(0, 10) },
          });
        } else if (targetModule === "FLEXIVEL") {
          await db.flexibleTask.create({
            data: {
              title,
              category:
                typeof it.category === "string" ? it.category : null,
            },
          });
          flexivelCount++;
          preview.push({
            module: "FLEXIVEL",
            title,
            fields: { category: it.category ?? null },
          });
        } else if (targetModule === "BILL") {
          const amount =
            typeof it.amount === "number"
              ? it.amount
              : typeof it.amount === "string"
                ? parseFloat(it.amount)
                : NaN;
          if (!isFinite(amount)) continue;
          const dueDate = parseDate(it.dueDate);
          await db.bill.create({
            data: {
              label: title,
              amount,
              dueDate,
              category:
                typeof it.category === "string" ? it.category : null,
              recurring: Boolean(it.recurring),
              status: "PENDENTE",
            },
          });
          billsCount++;
          preview.push({
            module: "BILL",
            title,
            fields: {
              amount,
              dueDate: dueDate?.toISOString().slice(0, 10) ?? null,
              category: it.category ?? null,
              recurring: Boolean(it.recurring),
            },
          });
        }
      } catch (e) {
        // skip individual failures, continue with the rest
        console.error("import item failed:", title, e);
      }
    }

    const total =
      rotinaCount + prazoCount + flexivelCount + billsCount;

    // global log
    await db.log.create({
      data: {
        module: "DASHBOARD",
        action: "AI_IMPORT",
        entityType: "BULK",
        title: `Importação via IA: ${total} entidade(s) criada(s)`,
        description: `ROTINA:${rotinaCount} PRAZO:${prazoCount} FLEXIVEL:${flexivelCount} BILL:${billsCount}`,
        meta: JSON.stringify({
          rotina: rotinaCount,
          prazo: prazoCount,
          flexivel: flexivelCount,
          bills: billsCount,
          total,
          textLength: text.length,
        }),
      },
    });

    const summary = `${total} entidade(s) criada(s): ${rotinaCount} rotina, ${prazoCount} prazo, ${flexivelCount} flexível, ${billsCount} conta(s).`;

    return NextResponse.json({
      created: {
        rotina: rotinaCount,
        prazo: prazoCount,
        flexivel: flexivelCount,
        bills: billsCount,
        total,
      },
      preview,
      summary,
    });
  } catch (e) {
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
  // accept ISO YYYY-MM-DD or YYYY/MM/DD
  const m = s.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (m) {
    const d = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`);
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
