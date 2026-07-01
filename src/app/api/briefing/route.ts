import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat } from "@/lib/ai/llm";
import { diffDaysFromNow, todayKey } from "@/lib/date";

// POST /api/briefing
// AI generates a natural-language "Daily Briefing" — 3 sections:
//   ☀️ Bom dia / Boa tarde / Boa noite (greeting based on America/Cuiaba hour)
//   🎯 Prioridades de hoje (numbered list, max 5)
//   🧠 Insight neural (cross-module observation)
// Pulls the same data as /api/today + the last 5 mood entries for trend context.
// Persists as AiInsight { module:"GLOBAL", kind:"BRIEFING" } + Log.
export async function POST() {
  try {
    const today = todayKey();
    const now = Date.now();

    // ===== ROTINA =====
    const rotinaPending = await db.routineTask.findMany({
      where: { status: "PENDENTE" },
      orderBy: { order: "asc" },
      take: 30,
    });
    const rotinaSkipped = await db.routineTask.count({
      where: { status: "PULADA" },
    });
    const rotinaDone = await db.routineTask.count({
      where: { status: "CONCLUIDA" },
    });

    // ===== PRAZO =====
    const prazoPending = await db.deadlineTask.findMany({
      where: { status: "PENDENTE" },
      orderBy: { dueDate: "asc" },
    });
    const prazoOverdue = prazoPending.filter(
      (t) => new Date(t.dueDate).getTime() < now
    );
    const prazoToday = prazoPending.filter((t) => {
      return new Date(t.dueDate).toISOString().slice(0, 10) === today;
    });
    const prazoSoon = prazoPending.filter((t) => {
      const diff = new Date(t.dueDate).getTime() - now;
      return diff > 0 && diff <= 3 * 24 * 3600 * 1000;
    });

    // ===== FLEXIVEL =====
    const flexTasks = await db.flexibleTask.findMany({
      orderBy: { lastCompletedAt: "asc" },
    });
    const flexStale = flexTasks
      .filter((t) => {
        if (!t.lastCompletedAt) return true;
        const days = diffDaysFromNow(t.lastCompletedAt.toISOString());
        return days >= 30;
      })
      .slice(0, 8);

    // ===== GASTOS =====
    const billsPending = await db.bill.findMany({
      where: { status: "PENDENTE" },
      orderBy: { dueDate: "asc" },
    });
    const billsOverdue = billsPending.filter(
      (b) => b.dueDate && new Date(b.dueDate).getTime() < now
    );
    const billsToday = billsPending.filter((b) => {
      if (!b.dueDate) return false;
      return new Date(b.dueDate).toISOString().slice(0, 10) === today;
    });
    const billsSoon = billsPending.filter((b) => {
      if (!b.dueDate) return false;
      const diff = new Date(b.dueDate).getTime() - now;
      return diff > 0 && diff <= 3 * 24 * 3600 * 1000;
    });

    // ===== HUMOR =====
    const lastMood = await db.mood.findFirst({
      orderBy: { createdAt: "desc" },
    });
    const moodToday = lastMood
      ? lastMood.createdAt.toISOString().slice(0, 10) === today
      : false;

    // Last 5 mood entries (classification + intensity + daysAgo) for trend analysis
    const recentMoods = await db.mood.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    const moodTrend = recentMoods
      .slice()
      .reverse() // oldest → newest
      .map((m) => {
        const daysAgo = diffDaysFromNow(m.createdAt.toISOString());
        return `${m.classification}(intensidade ${m.intensity}/10, há ${daysAgo}d)`;
      });

    // ===== PATERNIDADE =====
    const fsettings = await db.fatherhoodSettings.findUnique({
      where: { id: "singleton" },
    });
    let paternidadePending: Array<{ id: string; title: string; category: string | null }> = [];
    let childMonths: number | null = null;
    if (fsettings) {
      childMonths = Math.floor(
        diffDaysFromNow(fsettings.childBirth.toISOString()) / 30.44
      );
      const activities = await db.fatherhoodActivity.findMany({
        where: { doneAt: null },
      });
      paternidadePending = activities
        .filter(
          (a) =>
            (a.ageMinMonths == null || childMonths >= a.ageMinMonths) &&
            (a.ageMaxMonths == null || childMonths <= a.ageMaxMonths)
        )
        .slice(0, 5)
        .map((a) => ({ id: a.id, title: a.title, category: a.category }));
    }

    // ===== Total actions (same logic as /api/today) =====
    const totalActions =
      rotinaPending.length +
      prazoOverdue.length +
      prazoToday.length +
      flexStale.length +
      billsOverdue.length +
      billsToday.length +
      (moodToday ? 0 : 1) +
      paternidadePending.length;

    // ===== Empty-day celebration (no AI call needed) =====
    if (totalActions === 0) {
      const empty = "🟢 Tudo em dia. Nenhuma ação pendente detectada.";
      await db.aiInsight.create({
        data: {
          module: "GLOBAL",
          kind: "BRIEFING",
          content: empty,
        },
      });
      await db.log.create({
        data: {
          module: "DASHBOARD",
          action: "BRIEFING",
          entityType: "AI_INSIGHT",
          title: "Briefing diário gerado",
          description: "Dia sem ações pendentes — celebrado.",
          meta: JSON.stringify({
            totalActions: 0,
            sections: 1,
            empty: true,
          }),
        },
      });
      return NextResponse.json({
        briefing: empty,
        totalActions: 0,
        sections: 1,
      });
    }

    // ===== Build compact context string =====
    const lines: string[] = [];
    const timestamp = new Date().toLocaleString("pt-BR", {
      timeZone: "America/Cuiaba",
    });

    lines.push(`DATA/HORA (America/Cuiaba): ${timestamp}`);
    lines.push(`TOTAL de ações pendentes hoje: ${totalActions}`);
    lines.push("");

    // ROTINA
    lines.push(
      `[ROTINA] ${rotinaPending.length} pendente(s) hoje${
        rotinaPending.length
          ? ` — amostra: ${rotinaPending
              .slice(0, 5)
              .map((t) => `"${t.title}"`)
              .join(", ")}`
          : ""
      }. ${rotinaDone} concluída(s), ${rotinaSkipped} pulada(s). Progresso: ${
        rotinaPending.length + rotinaDone + rotinaSkipped === 0
          ? 100
          : Math.round(
              (rotinaDone /
                (rotinaPending.length + rotinaDone + rotinaSkipped)) *
                100
            )
      }%.`
    );

    // PRAZO
    if (prazoOverdue.length > 0) {
      lines.push(
        `[PRAZO] ${prazoOverdue.length} ATRASADA(S): ${prazoOverdue
          .slice(0, 5)
          .map((t) => `"${t.title}" (${diffDaysFromNow(t.dueDate.toISOString())}d)`)
          .join(", ")}.`
      );
    }
    if (prazoToday.length > 0) {
      lines.push(
        `[PRAZO] ${prazoToday.length} vence(m) HOJE: ${prazoToday
          .slice(0, 5)
          .map((t) => `"${t.title}"`)
          .join(", ")}.`
      );
    }
    if (prazoSoon.length > 0) {
      lines.push(
        `[PRAZO] ${prazoSoon.length} próxima(s) em até 3 dias: ${prazoSoon
          .slice(0, 5)
          .map((t) => `"${t.title}" (${Math.ceil(
            (new Date(t.dueDate).getTime() - now) / (24 * 3600 * 1000)
          )}d)`)
          .join(", ")}.`
      );
    }

    // FLEXIVEL
    if (flexStale.length > 0) {
      lines.push(
        `[FLEXÍVEL] ${flexStale.length} parada(s) há 30+ dias (ou nunca feitas): ${flexStale
          .slice(0, 5)
          .map((t) =>
            t.lastCompletedAt
              ? `"${t.title}" (${diffDaysFromNow(t.lastCompletedAt.toISOString())}d)`
              : `"${t.title}" (nunca)`
          )
          .join(", ")}.`
      );
    }

    // GASTOS
    if (billsOverdue.length > 0) {
      lines.push(
        `[GASTOS] ${billsOverdue.length} VENCIDA(S): ${billsOverdue
          .slice(0, 5)
          .map((b) => `"${b.label}" R$${b.amount.toFixed(2)}`)
          .join(", ")}.`
      );
    }
    if (billsToday.length > 0) {
      lines.push(
        `[GASTOS] ${billsToday.length} vence(m) HOJE: ${billsToday
          .slice(0, 5)
          .map((b) => `"${b.label}" R$${b.amount.toFixed(2)}`)
          .join(", ")}.`
      );
    }
    if (billsSoon.length > 0) {
      lines.push(
        `[GASTOS] ${billsSoon.length} próxima(s) em até 3 dias: ${billsSoon
          .slice(0, 5)
          .map(
            (b) =>
              `"${b.label}" R$${b.amount.toFixed(2)} (${Math.ceil(
                (new Date(b.dueDate!).getTime() - now) / (24 * 3600 * 1000)
              )}d)`
          )
          .join(", ")}.`
      );
    }

    // HUMOR
    if (!moodToday) {
      lines.push(
        `[HUMOR] Humor não registrado hoje.${
          lastMood
            ? ` Último registro há ${diffDaysFromNow(
                lastMood.createdAt.toISOString()
              )}d (${lastMood.classification} ${lastMood.intensity}/10).`
            : " Nenhum registro ainda."
        }`
      );
    }
    if (moodTrend.length > 0) {
      lines.push(
        `[HUMOR] Tendência recente (5 últimos): ${moodTrend.join(" → ")}.`
      );
    }

    // PATERNIDADE
    if (paternidadePending.length > 0) {
      lines.push(
        `[PATERNIDADE] ${paternidadePending.length} atividade(s) ideal(is) para idade (${
          childMonths ?? "?"
        }m) ainda não feita(s): ${paternidadePending
          .map((a) => `"${a.title}"`)
          .join(", ")}.`
      );
    }

    const context = lines.join("\n");

    // ===== Determine greeting based on local hour (America/Cuiaba) =====
    const localHourStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Cuiaba",
      hour: "2-digit",
      hour12: false,
    }).format(new Date());
    const localHour = parseInt(localHourStr, 10);
    let greeting: string;
    if (localHour >= 5 && localHour < 12) {
      greeting = "☀️ Bom dia.";
    } else if (localHour >= 12 && localHour < 18) {
      greeting = "🌤️ Boa tarde.";
    } else {
      greeting = "🌙 Boa noite.";
    }

    const system = `Você é o núcleo neural do LIFE OS IA. Sua tarefa é gerar um "Briefing Diário" — um resumo em linguagem natural priorizando as ações do dia.

Regras:
- Responda em PORTUGUÊS DO BRASIL.
- Tom prático, acolhedor, cyberpunk (pode usar ⚡ no máximo 1 vez).
- Máximo 280 palavras no total.
- Estrutura OBRIGATORIAMENTE em 3 seções, separadas por linha em branco:

1) Seção de saudação — comece exatamente com "${greeting}" e siga com UMA frase curta e quente reconhecendo o dia (não liste tarefas aqui).

2) "🎯 Prioridades de hoje" — lista numerada de 1 a 5 itens das ações mais urgentes do dia. Cada item começa com verbo no imperativo. Inclua o nome do módulo entre colchetes antes da ação, no formato "[ROTINA]", "[PRAZO]", "[FLEXÍVEL]", "[GASTOS]", "[HUMOR]" ou "[PATERNIDADE]". Priorize PRIMEIRO contas vencidas e tarefas atrasadas, depois as que vencem hoje, depois as demais. Não invente itens — use apenas o que está nos dados.

3) "🧠 Insight neural" — um parágrafo curto (2-4 frases) com uma observação cruzando módulos. Exemplo: "Sua rotina tem X pendências e seu humor ontem foi ansioso — considere resolver primeiro a tarefa mais leve para ganhar tração." Use a tendência de humor dos últimos 5 registros quando relevante.

- Não inclua markdown bold/italic (** ou *). Apenas texto plano com emojis indicados.
- Não inclua observações finais extras nem assinatura.`;

    const user = `Gere o briefing diário com base nestes dados:

${context}

A saudação de hoje (baseada no horário local) é: ${greeting}`;

    const result = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: false }
    );

    const briefing = result.trim();

    // Persist insight + log
    await db.aiInsight.create({
      data: {
        module: "GLOBAL",
        kind: "BRIEFING",
        content: briefing,
      },
    });
    await db.log.create({
      data: {
        module: "DASHBOARD",
        action: "BRIEFING",
        entityType: "AI_INSIGHT",
        title: "Briefing diário gerado",
        description: `${totalActions} ação(ões) pendente(s) hoje · saudação "${greeting}"`,
        meta: JSON.stringify({
          totalActions,
          sections: 3,
          greeting,
          localHour,
          contextChars: context.length,
        }),
      },
    });

    return NextResponse.json({
      briefing,
      totalActions,
      sections: 3,
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
