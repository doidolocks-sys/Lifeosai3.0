import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat } from "@/lib/ai/llm";

// POST /api/retrospective
// Aggregates the past 7 days of activity across all modules + asks the AI to
// generate a natural-language weekly retrospective with:
//   (1) High-level summary of the week
//   (2) Cross-module patterns detected
//   (3) Achievements / wins worth celebrating
//   (4) One actionable suggestion for next week
//
// Input body: {} (no params needed)
// Output: {
//   retro: string,            // multi-paragraph pt-BR text
//   stats: { ... },           // raw 7-day stats used to build the prompt
//   period: { start, end }    // ISO dates
// }
export async function POST() {
  try {
    const now = new Date();
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    // Pull all logs for the past 7 days
    const logs = await db.log.findMany({
      where: { createdAt: { gte: sevenDaysAgo } },
      orderBy: { createdAt: "asc" },
      take: 500,
    });

    // Per-module counts
    const moduleCounts: Record<string, number> = {};
    const actionCounts: Record<string, number> = {};
    for (const log of logs) {
      moduleCounts[log.module] = (moduleCounts[log.module] ?? 0) + 1;
      actionCounts[log.action] = (actionCounts[log.action] ?? 0) + 1;
    }

    // ROTINA: completions + skips + pending over the past 7 days
    const routineDone = logs.filter(
      (l) => l.module === "ROTINA" && l.action === "DONE"
    ).length;
    const routineSkip = logs.filter(
      (l) => l.module === "ROTINA" && l.action === "SKIP"
    ).length;
    const routineAdd = logs.filter(
      (l) => l.module === "ROTINA" && l.action === "CREATE"
    ).length;

    // PRAZO: completed + created
    const prazoDone = logs.filter(
      (l) => l.module === "PRAZO" && l.action === "DONE"
    ).length;
    const prazoCreated = logs.filter(
      (l) => l.module === "PRAZO" && l.action === "CREATE"
    ).length;

    // GASTOS: bills paid + value paid
    const billsPaidLogs = logs.filter(
      (l) => l.module === "GASTOS" && l.action === "PAY"
    );
    const billsPaid = billsPaidLogs.length;
    // Try to sum amounts from meta
    let totalPaid = 0;
    for (const l of billsPaidLogs) {
      try {
        const meta = l.meta ? JSON.parse(l.meta) : {};
        if (typeof meta.amount === "number") totalPaid += meta.amount;
      } catch {
        // ignore parse errors
      }
    }

    // HUMOR: entries + average intensity + classification distribution
    const moods = await db.mood.findMany({
      where: { createdAt: { gte: sevenDaysAgo } },
      orderBy: { createdAt: "asc" },
    });
    const moodCount = moods.length;
    const moodAvgIntensity =
      moodCount > 0
        ? moods.reduce((s, m) => s + (m.intensity ?? 0), 0) / moodCount
        : 0;
    const moodClassifications: Record<string, number> = {};
    for (const m of moods) {
      const k = m.classification ?? "UNKNOWN";
      moodClassifications[k] = (moodClassifications[k] ?? 0) + 1;
    }

    // FATHERHOOD: activities done
    const activitiesDone = logs.filter(
      (l) => l.module === "PATERNIDADE" && l.action === "DONE"
    ).length;

    // Build context string for the AI
    const period = {
      start: sevenDaysAgo.toISOString().slice(0, 10),
      end: now.toISOString().slice(0, 10),
    };

    const context = `PERÍODO: ${period.start} a ${period.end} (7 dias)

ATIVIDADE TOTAL: ${logs.length} eventos registrados em todos os módulos.

DISTRIBUIÇÃO POR MÓDULO (eventos):
${Object.entries(moduleCounts)
  .sort((a, b) => b[1] - a[1])
  .map(([m, c]) => `- ${m}: ${c}`)
  .join("\n")}

ROTINA:
- Tarefas concluídas: ${routineDone}
- Tarefas puladas: ${routineSkip}
- Tarefas adicionadas: ${routineAdd}
${
  routineDone + routineSkip > 0
    ? `- Taxa de conclusão: ${Math.round((routineDone / (routineDone + routineSkip)) * 100)}%`
    : ""
}

PRAZO:
- Tarefas com prazo concluídas: ${prazoDone}
- Tarefas com prazo criadas: ${prazoCreated}

GASTOS:
- Contas pagas: ${billsPaid}
- Total pago: R$ ${totalPaid.toFixed(2)}

HUMOR:
- Registros de humor: ${moodCount}
- Intensidade média: ${moodAvgIntensity.toFixed(1)}/10
- Distribuição: ${Object.entries(moodClassifications)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ") || "nenhum registro"}

PATERNIDADE:
- Atividades com o filho registradas: ${activitiesDone}

AÇÕES PRINCIPAIS:
${Object.entries(actionCounts)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 8)
  .map(([a, c]) => `- ${a}: ${c}`)
  .join("\n")}`;

    const system = `Você é a IA analista do LIFE OS IA. Sua tarefa é gerar uma RETROSPECTIVA SEMANAL em linguagem natural, em pt-BR, baseada exclusivamente nos dados fornecidos.

Estrutura obrigatória (use estas seções com emojis como marcadores):

📊 Visão geral (2-3 frases)
Resumo factual da semana — volume de atividade, módulos mais movimentados, comparação implícita com uma semana "típica".

🔁 Padrões detectados (2-3 frases)
Identifique relações entre módulos. Ex: "Concluiu mais tarefas de rotina nos dias com humor positivo" ou "Pulos de rotina coincidiram com dias de humor baixo". Seja específico e use os números.

🏆 Conquistas (bullet list, máx 3)
Liste wins concretos da semana. Use números. Ex: "3 contas pagas totalizando R$ 450" ou "Taxa de conclusão de rotina de 75%".

🎯 Foco para próxima semana (1 frase)
Uma única sugestão acionável, específica e mensurável. Não genérica.

REGRAS:
- Máximo 200 palavras no total.
- Não invente dados que não estão no contexto.
- Se a semana teve pouca atividade (menos de 5 eventos), reconheça e incentive mais engajamento.
- Use tom encorajador mas honesto — não bajule.
- Não use markdown headers (##), apenas os emojis como marcadores.
- Não inclua "⚡" no final (esse é o marcador do briefing diário, não da retrospectiva).`;

    const user = `DADOS DA SEMANA:\n\n${context}`;

    const retro = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: false }
    );

    // Persist as AiInsight + Log
    await db.aiInsight.create({
      data: {
        module: "GLOBAL",
        kind: "WEEKLY_RETRO",
        content: retro,
      },
    });

    await db.log.create({
      data: {
        module: "DASHBOARD",
        action: "RETROSPECTIVE",
        entityType: "AI_INSIGHT",
        title: "Retrospectiva semanal gerada",
        description: retro.slice(0, 200),
        meta: JSON.stringify({
          period,
          totalEvents: logs.length,
          routineDone,
          routineSkip,
          moodCount,
          billsPaid,
          totalPaid,
          activitiesDone,
        }),
      },
    });

    return NextResponse.json({
      retro,
      stats: {
        totalEvents: logs.length,
        moduleCounts,
        actionCounts,
        routineDone,
        routineSkip,
        routineAdd,
        prazoDone,
        prazoCreated,
        billsPaid,
        totalPaid,
        moodCount,
        moodAvgIntensity: Number(moodAvgIntensity.toFixed(2)),
        moodClassifications,
        activitiesDone,
      },
      period,
    });
  } catch (e) {
    console.error("[retrospective] error:", e);
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
