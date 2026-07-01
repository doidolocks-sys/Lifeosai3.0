import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chat, extractJson } from "@/lib/ai/llm";

// POST /api/assistant
// Conversational AI assistant that can:
//   1. Answer questions about the user's life data (READ-ONLY queries)
//   2. Propose structured actions for the user to confirm (function calling)
//
// The LLM receives a snapshot of the user's current state and answers in JSON:
//   { "reply": "<pt-BR natural text>", "actions": [...] }
//
// Supported action tools (max 1 per response for safety):
//   - create_routine: { title }
//   - create_prazo:   { title, dueDate (ISO) }
//   - create_flex:    { title, category? }
//   - mark_routine_done: { title }  (resolved by backend)
//   - pay_bill:       { title }     (resolved by backend)
//   - log_mood:       { classification, intensity, trigger? }
//
// The assistant NEVER executes — it only PROPOSES. The user confirms via the UI.
//
// Input:  { messages: Array<{ role, content }> }
// Output: { reply: string, actions: AssistantAction[], context: {...} }

const VALID_TOOLS = new Set([
  "create_routine",
  "create_prazo",
  "create_flex",
  "mark_routine_done",
  "pay_bill",
  "log_mood",
  "create_budget_block",
  "create_fatherhood_activity",
  "delete_routine",
  "edit_prazo_date",
]);

const VALID_MOODS = new Set([
  "EQUILIBRADO",
  "ANSIOSO",
  "IRRITADO",
  "DESANIMADO",
  "EUFORICO",
]);

interface AssistantAction {
  tool: string;
  args: Record<string, unknown>;
  label: string;
}

interface ParsedAction {
  tool: string;
  args: Record<string, unknown>;
  label?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    if (messages.length === 0) {
      return NextResponse.json(
        { error: "Mensagem vazia." },
        { status: 400 }
      );
    }
    if (messages.length > 30) {
      return NextResponse.json(
        { error: "Histórico muito longo (máx 30 mensagens). Inicie nova conversa." },
        { status: 400 }
      );
    }

    // Validate each message
    const validMessages: Array<{ role: "user" | "assistant"; content: string }> =
      [];
    for (const m of messages) {
      if (
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string"
      ) {
        validMessages.push({
          role: m.role,
          content: m.content.slice(0, 1000),
        });
      }
    }
    if (validMessages.length === 0) {
      return NextResponse.json(
        { error: "Nenhuma mensagem válida." },
        { status: 400 }
      );
    }

    // ===== Build context snapshot =====
    const now = new Date();
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const [
      routineTasks,
      deadlineTasks,
      flexTasks,
      moods,
      bills,
      fatherSettings,
      fatherActivities,
      expenseSettings,
      budgetBlocks,
      recentLogs,
    ] = await Promise.all([
      db.routineTask.findMany({
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        take: 50,
      }),
      db.deadlineTask.findMany({
        orderBy: { dueDate: "asc" },
        take: 50,
      }),
      db.flexibleTask.findMany({
        orderBy: { lastCompletedAt: "asc" },
        take: 50,
      }),
      db.mood.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      db.bill.findMany({
        orderBy: { dueDate: "asc" },
        take: 50,
      }),
      db.fatherhoodSettings.findUnique({ where: { id: "singleton" } }),
      db.fatherhoodActivity.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      db.expenseSettings.findUnique({ where: { id: "singleton" } }),
      db.budgetBlock.findMany({ orderBy: { createdAt: "asc" }, take: 30 }),
      db.log.findMany({
        where: { createdAt: { gte: sevenDaysAgo } },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          module: true,
          action: true,
          title: true,
          createdAt: true,
        },
      }),
    ]);

    // Compute summary stats for context
    const routineDone = routineTasks.filter((t) => t.status === "CONCLUIDA")
      .length;
    const routinePending = routineTasks.filter((t) => t.status === "PENDENTE")
      .length;
    const routineSkipped = routineTasks.filter((t) => t.status === "PULADA")
      .length;

    const prazoPending = deadlineTasks.filter((t) => t.status === "PENDENTE");
    const prazoOverdue = prazoPending.filter(
      (t) => new Date(t.dueDate) < now
    );
    const prazoSoon = prazoPending.filter((t) => {
      const d = new Date(t.dueDate);
      const in3d = new Date(now);
      in3d.setDate(in3d.getDate() + 3);
      return d >= now && d <= in3d;
    });

    const billsPending = bills.filter((b) => b.status === "PENDENTE");
    const billsOverdue = billsPending.filter((b) => {
      if (!b.dueDate) return false;
      return new Date(b.dueDate) < now;
    });
    const totalPendingBills = billsPending.reduce(
      (s, b) => s + (typeof b.amount === "number" ? b.amount : 0),
      0
    );

    const moodCount = moods.length;
    const moodAvgIntensity =
      moodCount > 0
        ? (
            moods.reduce((s, m) => s + (m.intensity ?? 0), 0) / moodCount
          ).toFixed(1)
        : "—";

    let childAgeMonths: number | null = null;
    if (fatherSettings?.childBirth) {
      const cb = new Date(fatherSettings.childBirth);
      const diffMs = now.getTime() - cb.getTime();
      childAgeMonths = Math.floor(diffMs / (30.44 * 24 * 60 * 60 * 1000));
    }

    const activitiesPending = fatherActivities.filter((a) => !a.doneAt);

    // Build compact context string
    const todayIso = now.toISOString().slice(0, 10);
    const context = `SNAPSHOT DO SISTEMA — ${now.toLocaleString("pt-BR", { timeZone: "America/Cuiaba" })} (hoje=${todayIso})

ROTINA (total=${routineTasks.length}):
- Pendentes: ${routinePending}${routinePending > 0 ? ` (${routineTasks.filter((t) => t.status === "PENDENTE").slice(0, 8).map((t) => `"${t.title}"`).join(", ")})` : ""}
- Concluídas: ${routineDone}
- Puladas: ${routineSkipped}

PRAZO (total=${deadlineTasks.length}):
- Atrasadas: ${prazoOverdue.length}${prazoOverdue.length > 0 ? ` (${prazoOverdue.slice(0, 5).map((t) => `"${t.title}" venceu ${(t.dueDate as Date).toISOString().slice(0, 10)}`).join(", ")})` : ""}
- Vencem em 3 dias: ${prazoSoon.length}${prazoSoon.length > 0 ? ` (${prazoSoon.slice(0, 5).map((t) => `"${t.title}" vence ${(t.dueDate as Date).toISOString().slice(0, 10)}`).join(", ")})` : ""}

FLEXÍVEL (total=${flexTasks.length}):
${flexTasks
  .slice(0, 10)
  .map((t) => `- "${t.title}" (última conclusão: ${t.lastCompletedAt ? new Date(t.lastCompletedAt).toISOString().slice(0, 10) : "nunca"}${t.category ? `, categoria: ${t.category}` : ""})`)
  .join("\n")}

HUMOR (total=${moodCount} registros, intensidade média=${moodAvgIntensity}/10):
${moods
  .slice(0, 8)
  .map((m) => `- ${m.createdAt.toISOString().slice(0, 10)}: ${m.classification} (intensidade ${m.intensity}/10)${m.trigger ? ` — gatilho: "${m.trigger}"` : ""}`)
  .join("\n")}

GASTOS:
- Salário configurado: ${expenseSettings?.salary ? `R$ ${expenseSettings.salary}` : "não configurado"}
- Contas pendentes: ${billsPending.length} (total R$ ${totalPendingBills.toFixed(2)})${billsPending.length > 0 ? ` (${billsPending.slice(0, 6).map((b) => `"${b.label}" R$${b.amount}`).join(", ")})` : ""}
- Contas atrasadas: ${billsOverdue.length}
- Blocos orçamentários: ${budgetBlocks.length}

PATERNIDADE${fatherSettings?.childName ? ` (filho: ${fatherSettings.childName}, ${childAgeMonths} meses)` : ""}:
- Atividades totais: ${fatherActivities.length}
- Pendentes: ${activitiesPending.length}

ATIVIDADE RECENTE (últimos 7 dias, ${recentLogs.length} eventos):
${recentLogs
  .slice(0, 12)
  .map((l) => `- ${l.createdAt.toISOString().slice(0, 10)} ${l.module} ${l.action}: ${l.title}`)
  .join("\n")}`;

    // ===== Build the chat messages =====
    const systemPrompt = `Você é o ASSISTENTE NEURAL do LIFE OS IA. Responde perguntas do usuário sobre a vida dele, com base no snapshot do sistema fornecido abaixo. Você TAMBÉM pode propor ações que o usuário confirma com um clique.

REGRAS DE RESPOSTA:
- Responda SEMPRE em JSON válido: {"reply": "<texto pt-BR natural>", "actions": [<opcional>]}
- O campo "reply" é OBRIGATÓRIO e contém sua resposta em pt-BR natural, conversacional.
- O campo "actions" é OPCIONAL. Use-o APENAS quando o usuário pedir para criar/concluir/pagar/registrar algo.
- Máximo de 1 ação por resposta.
- Use os dados do snapshot — NÃO invente números.
- Seja conciso: máximo 4-5 frases no reply (exceto se listando itens).
- Não use markdown headers (##), apenas listas com hífen quando necessário.
- Para datas, use formato DD/MM.
- Se o usuário agradecer ou fizer small talk, responda brevemente (sem actions).

AÇÃO (use APENAS quando o usuário claramente pedir):
Cada action é: {"tool": "<nome>", "args": {...}, "label": "<descrição curta em pt-BR>"}

FERRAMENTAS DISPONÍVEIS:
1. create_routine — adicionar tarefa de rotina diária
   args: {"title": "<título>"}
   Use quando: "adicionar rotina X", "quero fazer X todo dia"

2. create_prazo — adicionar tarefa com prazo
   args: {"title": "<título>", "dueDate": "<ISO 8601 date>"}
   Use quando: "preciso fazer X até amanhã", "adicionar tarefa para sexta"

3. create_flex — adicionar tarefa flexível (sem prazo fixo)
   args: {"title": "<título>", "category": "<categoria opcional>"}
   Use quando: "adicionar lembrete flexível", "criar tarefa sem data fixa"

4. mark_routine_done — marcar rotina como concluída
   args: {"title": "<título exato ou parcial>"}
   Use quando: "concluí a rotina X", "marquei X como feito"
   IMPORTANTE: o title deve corresponder a uma rotina pendente listada no snapshot.

5. pay_bill — marcar conta como paga
   args: {"title": "<título exato ou parcial>"}
   Use quando: "paguei a conta X", "marque conta Y como paga"
   IMPORTANTE: o title deve corresponder a uma conta pendente listada no snapshot.

6. log_mood — registrar humor
   args: {"classification": "EQUILIBRADO"|"ANSIOSO"|"IRRITADO"|"DESANIMADO"|"EUFORICO", "intensity": <1-10>, "trigger": "<gatilho opcional>"}
   Use quando: "estou me sentindo bem", "estou ansioso hoje", "registre humor chateado 7"

7. create_budget_block — criar bloco orçamentário em Gastos
   args: {"label": "<nome do bloco>", "limit": <valor limite>}
   Use quando: "criar orçamento para alimentação 500", "adicionar bloco de gastos transporte 300"

8. create_fatherhood_activity — criar atividade de paternidade
   args: {"title": "<título>", "description": "<descrição opcional>", "category": "<categoria opcional: motor|cognitive|emotional|creative|outros>"}
   Use quando: "adicionar atividade para o Nicolas", "criar brincadeira de encaixar blocos"

9. delete_routine — excluir tarefa de rotina
   args: {"title": "<título ou parte do título>"}
   Use quando: "remover rotina X", "excluir tarefa Y da rotina"
   IMPORTANTE: o title deve corresponder a uma rotina existente listada no snapshot.

10. edit_prazo_date — alterar data de vencimento de uma tarefa com prazo
    args: {"title": "<título ou parte do título>", "dueDate": "<ISO 8601 date>"}
    Use quando: "mudar prazo de X para sexta", "adiantar vencimento de Y"
    IMPORTANTE: o title deve corresponder a uma tarefa com prazo existente listada no snapshot.

EXEMPLOS:
Usuário: "Adicione rotina: Beber 2L de água"
Você: {"reply": "Vou adicionar essa rotina para você. Confirme abaixo:", "actions": [{"tool": "create_routine", "args": {"title": "Beber 2L de água"}, "label": "Adicionar rotina: Beber 2L de água"}]}

Usuário: "Quantas tarefas de rotina tenho pendentes?"
Você: {"reply": "Você tem ${routinePending} tarefas pendentes.", "actions": []}

Usuário: "Paguei a conta de luz"
Você: {"reply": "Vou marcar a conta de luz como paga. Confirme abaixo:", "actions": [{"tool": "pay_bill", "args": {"title": "luz"}, "label": "Marcar conta de luz como paga"}]}

Usuário: "Estou me sentindo bem hoje, 8/10"
Você: {"reply": "Que bom! Vou registrar esse humor para você.", "actions": [{"tool": "log_mood", "args": {"classification": "EUFORICO", "intensity": 8}, "label": "Registrar humor EUFORICO 8/10"}]}

SNAPSHOT DO SISTEMA:
${context}`;

    // Compose final messages: system + conversation
    const chatMessages = [
      { role: "system" as const, content: systemPrompt },
      ...validMessages.slice(-12), // last 12 messages max
    ];

    const raw = await chat(chatMessages, { json: true, retries: 1 });

    // Parse JSON response
    let reply = "";
    let actions: AssistantAction[] = [];
    try {
      const parsed = extractJson<{ reply?: string; actions?: ParsedAction[] }>(
        raw
      );
      if (typeof parsed.reply === "string") {
        reply = parsed.reply;
      } else {
        // Fallback: use raw text if reply missing
        reply = raw.slice(0, 1500);
      }
      if (Array.isArray(parsed.actions)) {
        for (const a of parsed.actions) {
          if (
            a &&
            typeof a.tool === "string" &&
            VALID_TOOLS.has(a.tool) &&
            a.args &&
            typeof a.args === "object"
          ) {
            // Validate args per tool
            const args = a.args as Record<string, unknown>;
            const label =
              typeof a.label === "string" && a.label.trim()
                ? a.label.trim().slice(0, 120)
                : defaultLabel(a.tool, args);
            if (validateArgs(a.tool, args)) {
              actions.push({ tool: a.tool, args, label });
            }
          }
        }
        // Enforce max 1 action
        if (actions.length > 1) {
          actions = actions.slice(0, 1);
        }
      }
    } catch {
      // JSON parse failed — treat raw as text reply
      reply = raw.slice(0, 1500);
    }

    // Persist as insight + log
    await db.aiInsight.create({
      data: {
        module: "GLOBAL",
        kind: "ASSISTANT_CHAT",
        content: reply.slice(0, 2000),
      },
    });

    await db.log.create({
      data: {
        module: "DASHBOARD",
        action: "ASSISTANT_CHAT",
        entityType: "AI_INSIGHT",
        title: `Conversa com assistente: "${validMessages[validMessages.length - 1].content.slice(0, 60)}"`,
        description: reply.slice(0, 200),
        meta: JSON.stringify({
          messageCount: validMessages.length,
          replyLength: reply.length,
          actionCount: actions.length,
          actionTools: actions.map((a) => a.tool),
        }),
      },
    });

    return NextResponse.json({
      reply,
      actions,
      context: {
        routineTotal: routineTasks.length,
        routinePending,
        routineDone,
        prazoOverdue: prazoOverdue.length,
        billsPending: billsPending.length,
        totalPendingBills,
        moodCount,
        moodAvgIntensity,
        activitiesPending: activitiesPending.length,
        childAgeMonths,
      },
    });
  } catch (e) {
    console.error("[assistant] error:", e);
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}

/**
 * Validates action args per tool. Returns true if valid.
 */
function validateArgs(tool: string, args: Record<string, unknown>): boolean {
  switch (tool) {
    case "create_routine":
      return typeof args.title === "string" && args.title.trim().length > 0;
    case "create_prazo":
      return (
        typeof args.title === "string" &&
        args.title.trim().length > 0 &&
        (args.dueDate === undefined ||
          (typeof args.dueDate === "string" && !isNaN(Date.parse(args.dueDate))))
      );
    case "create_flex":
      return typeof args.title === "string" && args.title.trim().length > 0;
    case "mark_routine_done":
      return typeof args.title === "string" && args.title.trim().length > 0;
    case "pay_bill":
      return typeof args.title === "string" && args.title.trim().length > 0;
    case "log_mood":
      return (
        typeof args.classification === "string" &&
        VALID_MOODS.has(args.classification) &&
        (args.intensity === undefined ||
          (typeof args.intensity === "number" &&
            args.intensity >= 1 &&
            args.intensity <= 10))
      );
    case "create_budget_block":
      return (
        typeof args.label === "string" &&
        args.label.trim().length > 0 &&
        typeof args.limit === "number" &&
        Number.isFinite(args.limit) &&
        args.limit >= 0
      );
    case "create_fatherhood_activity":
      return typeof args.title === "string" && args.title.trim().length > 0;
    case "delete_routine":
      return typeof args.title === "string" && args.title.trim().length > 0;
    case "edit_prazo_date":
      return (
        typeof args.title === "string" &&
        args.title.trim().length > 0 &&
        typeof args.dueDate === "string" &&
        !isNaN(Date.parse(args.dueDate))
      );
    default:
      return false;
  }
}

function defaultLabel(tool: string, args: Record<string, unknown>): string {
  const title =
    typeof args.title === "string" ? args.title.slice(0, 60) : "";
  switch (tool) {
    case "create_routine":
      return `Adicionar rotina: ${title}`;
    case "create_prazo":
      return `Adicionar tarefa com prazo: ${title}`;
    case "create_flex":
      return `Adicionar tarefa flexível: ${title}`;
    case "mark_routine_done":
      return `Marcar rotina concluída: ${title}`;
    case "pay_bill":
      return `Marcar conta como paga: ${title}`;
    case "log_mood":
      return `Registrar humor: ${args.classification} ${args.intensity ?? 5}/10`;
    case "create_budget_block":
      return `Criar bloco orçamentário: ${title} (R$ ${args.limit ?? 0})`;
    case "create_fatherhood_activity":
      return `Criar atividade de paternidade: ${title}`;
    case "delete_routine":
      return `Excluir rotina: ${title}`;
    case "edit_prazo_date":
      return `Alterar prazo: ${title} → ${args.dueDate ?? "?"}`;
    default:
      return `Executar: ${tool}`;
  }
}
