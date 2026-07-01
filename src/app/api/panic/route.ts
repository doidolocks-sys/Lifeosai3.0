import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat } from "@/lib/ai/llm";
import { diffDaysFromNow } from "@/lib/date";

// POST /api/panic
// Body: { modules: ModuleId[] }
// Gathers data from the selected modules, sends to the LLM, returns a
// "what should I do NOW?" recommendation. Persists the insight + logs globally.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const modules: string[] = Array.isArray(body?.modules) ? body.modules : [];
    if (modules.length === 0) {
      return NextResponse.json(
        { error: "Selecione ao menos um módulo para a IA considerar." },
        { status: 400 }
      );
    }

    // ===== gather data per selected module =====
    const snapshots: string[] = [];

    if (modules.includes("ROTINA")) {
      const pendentes = await db.routineTask.findMany({
        where: { status: "PENDENTE" },
        orderBy: { order: "asc" },
        take: 15,
      });
      const puladas = await db.routineTask.count({
        where: { status: "PULADA" },
      });
      snapshots.push(
        `[ROTINA] Tarefas pendentes de hoje (${pendentes.length}): ${pendentes
          .map((t) => `"${t.title}"`)
          .join(", ") || "nenhuma"}. Tarefas puladas: ${puladas}.`
      );
    }

    if (modules.includes("PRAZO")) {
      const tasks = await db.deadlineTask.findMany({
        where: { status: "PENDENTE" },
        orderBy: { dueDate: "asc" },
      });
      const overdue = tasks.filter(
        (t) => new Date(t.dueDate).getTime() < Date.now()
      );
      const upcoming = tasks
        .filter((t) => new Date(t.dueDate).getTime() >= Date.now())
        .slice(0, 5);
      snapshots.push(
        `[TAREFAS COM PRAZO] Em atraso (${overdue.length}): ${overdue
          .map((t) => `"${t.title}" (${diffDaysFromNow(t.dueDate)}d atraso)`)
          .join(", ") || "nenhuma"}. Próximos vencimentos: ${
          upcoming.map((t) => `"${t.title}" (${t.dueDate.toISOString().slice(0, 10)})`).join(", ") || "nenhum"
        }.`
      );
    }

    if (modules.includes("FLEXIVEL")) {
      const tasks = await db.flexibleTask.findMany();
      const neverDone = tasks.filter((t) => !t.lastCompletedAt);
      const stale = tasks.filter(
        (t) =>
          t.lastCompletedAt &&
          diffDaysFromNow(t.lastCompletedAt) >= 30
      );
      snapshots.push(
        `[TAREFAS FLEXÍVEIS] Nunca realizados (${neverDone.length}): ${
          neverDone.map((t) => `"${t.title}"`).join(", ") || "nenhum"
        }. Parados (>30d): ${stale.map((t) => `"${t.title}"`).join(", ") || "nenhum"}.`
      );
    }

    if (modules.includes("HUMOR")) {
      const recent = await db.mood.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
      });
      snapshots.push(
        `[HUMOR] Últimos ${recent.length} registros: ${
          recent
            .map(
              (m) =>
                `${m.classification}(intensidade ${m.intensity})${
                  m.trigger ? ` gatilho:"${m.trigger}"` : ""
                }`
            )
            .join(" | ") || "nenhum"
        }.`
      );
    }

    if (modules.includes("GASTOS")) {
      const pendente = await db.bill.findMany({
        where: { status: "PENDENTE" },
        orderBy: { dueDate: "asc" },
        take: 10,
      });
      const overdueBills = pendente.filter(
        (b) => b.dueDate && new Date(b.dueDate).getTime() < Date.now()
      );
      snapshots.push(
        `[GASTOS] Contas pendentes (${pendente.length}): ${
          pendente.map((b) => `"${b.label}" R$${b.amount}`).join(", ") || "nenhuma"
        }. Vencidas: ${
          overdueBills.map((b) => `"${b.label}"`).join(", ") || "nenhuma"
        }.`
      );
    }

    if (modules.includes("PATERNIDADE")) {
      const settings = await db.fatherhoodSettings.findUnique({
        where: { id: "singleton" },
      });
      if (settings) {
        const childAgeMonths = Math.floor(
          diffDaysFromNow(settings.childBirth.toISOString()) / 30.44
        );
        snapshots.push(
          `[PATERNIDADE] Filho ${settings.childName} tem ~${childAgeMonths} meses.`
        );
      } else {
        snapshots.push(`[PATERNIDADE] Dados ainda não configurados.`);
      }
    }

    const context = snapshots.join("\n");

    if (!context.trim()) {
      return NextResponse.json({
        recommendation:
          "Nenhum dado encontrado nos módulos selecionados. Adicione tarefas, registre humor ou configure os módulos primeiro.",
        modules,
      });
    }

    // ===== call the LLM =====
    const system = `Você é o núcleo neural do LIFE OS IA, um sistema cyberpunk de gestão de vida.
Sua tarefa: analisar os dados do usuário e responder à pergunta "O que eu faço agora?".

Regras:
- Responda em PORTUGUÊS DO BRASIL.
- Seja direto, prático e encorajador (não paternalista).
- Máximo 180 palavras.
- Priorize: tarefas em atraso crítico, contas vencidas, humor negativo intenso, depois próximos vencimentos.
- Estrutura da resposta:
  1) Um parágrafo curto de diagnóstico (1-2 frases) começando com "🧠 Diagnóstico:".
  2) Três ações concretas numeradas (1. 2. 3.), cada uma em UMA linha, começando com verbo no imperativo.
  3) Uma frase final de ânimo curta começando com "⚡".
- Não use markdown besides the prefixes acima.`;

    const user = `DADOS ATUAIS DO SISTEMA (${new Date().toLocaleString("pt-BR", {
      timeZone: "America/Cuiaba",
    })}):\n${context}\n\nGere a recomendação agora.`;

    const recommendation = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { json: false }
    );

    // persist insight + log globally
    await db.aiInsight.create({
      data: {
        module: "GLOBAL",
        kind: "PANIC",
        content: recommendation,
      },
    });
    await db.log.create({
      data: {
        module: "DASHBOARD",
        action: "PANIC",
        entityType: "AI_INSIGHT",
        title: "Panic Button acionado",
        description: `IA analisou módulos: ${modules.join(", ")}`,
        meta: JSON.stringify({ modules }),
      },
    });

    return NextResponse.json({
      recommendation: recommendation.trim(),
      modules,
      context,
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
