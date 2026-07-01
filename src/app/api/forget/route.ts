import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat } from "@/lib/ai/llm";
import { diffDaysFromNow } from "@/lib/date";

// POST /api/forget
// AI scans ALL modules for stale/overdue/forgotten items and produces
// a "what you're forgetting" summary. Persists as AiInsight kind=FORGET.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const hint: string | undefined =
      typeof body?.hint === "string" ? body.hint.trim() : undefined;

    const forgotten: string[] = [];

    // ===== ROTINA: pendentes + puladas =====
    const rotinaPendentes = await db.routineTask.findMany({
      where: { status: "PENDENTE" },
      orderBy: { order: "asc" },
      take: 20,
    });
    const rotinaPuladas = await db.routineTask.count({
      where: { status: "PULADA" },
    });
    if (rotinaPendentes.length > 0 || rotinaPuladas > 0) {
      forgotten.push(
        `[ROTINA] ${rotinaPendentes.length} tarefa(s) pendente(s) hoje${
          rotinaPendentes.length
            ? `: ${rotinaPendentes.map((t) => `"${t.title}"`).join(", ")}`
            : ""
        }. ${rotinaPuladas} tarefa(s) PULADA(S) (possivelmente esquecidas).`
      );
    }

    // ===== PRAZO: atrasados + próximos 7 dias =====
    const prazoTasks = await db.deadlineTask.findMany({
      where: { status: "PENDENTE" },
      orderBy: { dueDate: "asc" },
    });
    const now = Date.now();
    const overdue = prazoTasks.filter(
      (t) => new Date(t.dueDate).getTime() < now
    );
    const soon = prazoTasks.filter((t) => {
      const diff = new Date(t.dueDate).getTime() - now;
      return diff >= 0 && diff <= 7 * 24 * 3600 * 1000;
    });
    if (overdue.length > 0) {
      forgotten.push(
        `[TAREFAS COM PRAZO] ${overdue.length} em ATRASO: ${overdue
          .map((t) => `"${t.title}" (${diffDaysFromNow(t.dueDate)}d)`)
          .join(", ")}.`
      );
    }
    if (soon.length > 0) {
      forgotten.push(
        `[TAREFAS COM PRAZO] ${soon.length} vencendo em até 7 dias: ${soon
          .map((t) => `"${t.title}" (${t.dueDate.toISOString().slice(0, 10)})`)
          .join(", ")}.`
      );
    }

    // ===== FLEXIVEL: nunca feitas + paradas =====
    const flexTasks = await db.flexibleTask.findMany();
    const flexNever = flexTasks.filter((t) => !t.lastCompletedAt);
    const flexStale = flexTasks.filter(
      (t) =>
        t.lastCompletedAt &&
        diffDaysFromNow(t.lastCompletedAt) >= 14
    );
    if (flexNever.length > 0) {
      forgotten.push(
        `[FLEXÍVEIS] ${flexNever.length} nunca realizados: ${flexNever
          .map((t) => `"${t.title}"`)
          .join(", ")}.`
      );
    }
    if (flexStale.length > 0) {
      forgotten.push(
        `[FLEXÍVEIS] ${flexStale.length} paradas há 14+ dias: ${flexStale
          .map((t) => `"${t.title}" (${diffDaysFromNow(t.lastCompletedAt as string)}d)`)
          .join(", ")}.`
      );
    }

    // ===== GASTOS: contas vencidas + próximas =====
    const bills = await db.bill.findMany({
      where: { status: "PENDENTE" },
      orderBy: { dueDate: "asc" },
    });
    const billOverdue = bills.filter(
      (b) => b.dueDate && new Date(b.dueDate).getTime() < now
    );
    const billSoon = bills.filter((b) => {
      if (!b.dueDate) return false;
      const diff = new Date(b.dueDate).getTime() - now;
      return diff >= 0 && diff <= 5 * 24 * 3600 * 1000;
    });
    if (billOverdue.length > 0) {
      forgotten.push(
        `[GASTOS] ${billOverdue.length} conta(s) VENCIDA(S): ${billOverdue
          .map((b) => `"${b.label}" R$${b.amount.toFixed(2)}`)
          .join(", ")}.`
      );
    }
    if (billSoon.length > 0) {
      forgotten.push(
        `[GASTOS] ${billSoon.length} vencendo em até 5 dias: ${billSoon
          .map(
            (b) =>
              `"${b.label}" R$${b.amount.toFixed(2)} (${b.dueDate!.toISOString().slice(0, 10)})`
          )
          .join(", ")}.`
      );
    }

    // ===== PATERNIDADE: atividades pendentes ideais para a idade =====
    const fsettings = await db.fatherhoodSettings.findUnique({
      where: { id: "singleton" },
    });
    if (fsettings) {
      const childMonths = Math.floor(
        diffDaysFromNow(fsettings.childBirth.toISOString()) / 30.44
      );
      const activities = await db.fatherhoodActivity.findMany({
        where: { doneAt: null },
      });
      const idealNow = activities.filter(
        (a) =>
          (a.ageMinMonths == null || childMonths >= a.ageMinMonths) &&
          (a.ageMaxMonths == null || childMonths <= a.ageMaxMonths)
      );
      if (idealNow.length > 0) {
        forgotten.push(
          `[PATERNIDADE] ${idealNow.length} atividade(s) ideal(is) para a idade do filho (${childMonths}m) ainda não feita(s): ${idealNow
            .slice(0, 5)
            .map((a) => `"${a.title}"`)
            .join(", ")}.`
        );
      }
    }

    // ===== HUMOR: sem registro há mais de 2 dias =====
    const lastMood = await db.mood.findFirst({
      orderBy: { createdAt: "desc" },
    });
    if (!lastMood) {
      forgotten.push(
        `[HUMOR] Nenhum registro de humor ainda — comece a trackear seu estado emocional.`
      );
    } else {
      const days = diffDaysFromNow(lastMood.createdAt.toISOString());
      if (days >= 2) {
        forgotten.push(
          `[HUMOR] Último registro de humor há ${days} dias — emocional não trackeado recentemente.`
        );
      }
    }

    if (forgotten.length === 0) {
      return NextResponse.json({
        result:
          "🔍 Tudo em dia! Nada esquecido detectado. Você está cobrindo rotina, prazos, flexíveis, gastos, paternidade e humor. Mantenha o ritmo! ⚡",
        itemsFound: 0,
        context: "",
      });
    }

    const context = forgotten.join("\n");

    const system = `Você é o núcleo neural do LIFE OS IA. O usuário perguntou: "O que eu estou esquecendo?".

Regras:
- Responda em PORTUGUÊS DO BRASIL.
- Seja direto e prático.
- Máximo 220 palavras.
- Estrutura:
  1) Um parágrafo curto começando com "🔍 Esquecidos:" listando os itens mais críticos agrupados por categoria (use emojis: ⏰ atrasado, 💰 contas, 👶 paternidade, 📋 tarefas, 😢 humor).
  2) Três ações concretas numeradas (1. 2. 3.) começando com verbo no imperativo, priorizando o mais urgente.
  3) Frase final curta começando com "⚡".
- Não invente itens que não estão nos dados. Se uma categoria não foi mencionada nos dados, não a inclua.`;

    const user = `DADOS DO SISTEMA (${new Date().toLocaleString("pt-BR", {
      timeZone: "America/Cuiaba",
    })}):
${context}
${hint ? `\nFoco extra pedido pelo usuário: "${hint}"` : ""}

Gere o resumo do que está sendo esquecido.`;

    const result = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: false }
    );

    // persist insight + log
    await db.aiInsight.create({
      data: {
        module: "GLOBAL",
        kind: "FORGET",
        content: result,
      },
    });
    await db.log.create({
      data: {
        module: "DASHBOARD",
        action: "FORGET",
        entityType: "AI_INSIGHT",
        title: "Estou esquecendo — análise neural",
        description: `${forgotten.length} categoria(s) com itens esquecidos`,
        meta: JSON.stringify({
          itemsFound: forgotten.length,
          hint: hint ?? null,
        }),
      },
    });

    return NextResponse.json({
      result: result.trim(),
      itemsFound: forgotten.length,
      context,
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
