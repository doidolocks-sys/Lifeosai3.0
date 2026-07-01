import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat, extractJson } from "@/lib/ai/llm";

interface ExtractedBill {
  label: string;
  amount: number;
  dueDate?: string | null;
  category?: string | null;
  recurring?: boolean;
}

// POST /api/gastos/ai-bulk
// Body: { text: string }
// Parses pasted text with LLM, extracts bills, creates them in bulk.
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

    const system = `Você é um assistente financeiro. O usuário colará um bloco de texto livre (anotações, recortes de contas, lembretes de pagamento).
Sua tarefa: extrair TODAS as contas a pagar implícitas no texto e devolver como JSON.

Regras de extração:
- "label": nome da conta (ex: "Conta de luz", "Aluguel", "Internet").
- "amount": valor em reais (número). Se houver desconto/multa, use o valor final.
- "dueDate": data de vencimento ISO (YYYY-MM-DD) se mencionada. Caso contrário, null.
- "category": uma categoria curta (ex: "moradia", "utilidades", "transporte", "lazer", "alimentação", "saúde") ou null.
- "recurring": true se parecer conta mensal/recorrente (aluguel, assinatura, internet). Caso contrário, false.
- NÃO invente contas que não estão implícitas no texto.
- Se o texto não contiver contas, retorne { "bills": [] }.
- Idioma: português do Brasil.`;

    const user = `TEXTO DO USUÁRIO:\n"""\n${text}\n"""\n\nDevolva JSON no formato: { "bills": [ { "label": string, "amount": number, "dueDate": string | null, "category": string | null, "recurring": boolean } ] }`;

    const raw = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: true }
    );

    const parsed = extractJson<{ bills?: ExtractedBill[] }>(raw);
    const bills = Array.isArray(parsed.bills) ? parsed.bills : [];

    if (bills.length === 0) {
      return NextResponse.json({
        created: [],
        count: 0,
        message: "A IA não identificou contas no texto fornecido.",
      });
    }

    const created = [];
    for (const b of bills) {
      const label = String(b.label ?? "").trim().slice(0, 200);
      if (!label) continue;
      const amount = Number(b.amount);
      if (!Number.isFinite(amount) || amount < 0) continue;

      let dueDate: Date | null = null;
      if (b.dueDate) {
        const d = new Date(b.dueDate);
        if (!Number.isNaN(d.getTime())) dueDate = d;
      }

      const bill = await db.bill.create({
        data: {
          label,
          amount,
          dueDate,
          category: b.category ? String(b.category).trim().slice(0, 60) : null,
          recurring: Boolean(b.recurring),
          status: "PENDENTE",
        },
      });
      created.push(bill);
    }

    return NextResponse.json({
      created,
      count: created.length,
      message: `${created.length} conta(s) extraída(s) pela IA.`,
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
