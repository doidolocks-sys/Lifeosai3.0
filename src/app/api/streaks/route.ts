import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/streaks
// Computes "streaks" — consecutive-day metrics that gamify habit formation:
//   - rotinaStreak: consecutive days with at least one ROTINA DONE action
//   - moodStreak: consecutive days with at least one Mood entry
//   - captureStreak: consecutive days with at least one QUICK_CAPTURE log
//   - bestRotinaStreak: best historical rotinaStreak (max ever)
//   - totalActions: all-time action count
//   - achievements: array of unlocked achievement objects
//
// Also returns a per-day activity heatmap (last 14 days) so the UI can
// render a small grid like GitHub's contribution graph.
export async function GET() {
  try {
    const now = new Date();
    // Local date key (YYYY-MM-DD) in America/Cuiaba-ish (UTC-4)
    const localDate = (d: Date): string => {
      // shift to UTC-4 so "today" matches user perception
      const shifted = new Date(d.getTime() - 4 * 60 * 60 * 1000);
      return shifted.toISOString().slice(0, 10);
    };

    const todayKey = localDate(now);

    // Build the last 14 days list (oldest → newest)
    const days: string[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      days.push(localDate(d));
    }

    // Pull last 60 days of logs (for streak calc + heatmap)
    const sixtyAgo = new Date(now);
    sixtyAgo.setDate(sixtyAgo.getDate() - 60);
    const logs = await db.log.findMany({
      where: { createdAt: { gte: sixtyAgo } },
      select: { module: true, action: true, createdAt: true },
    });

    // Build a per-day activity map for the last 14 days
    const heatmap: Array<{ day: string; count: number; modules: string[] }> = days.map(
      (day) => ({
        day,
        count: 0,
        modules: [],
      })
    );
    const heatmapMap = new Map(heatmap.map((h) => [h.day, h]));
    for (const log of logs) {
      const day = localDate(log.createdAt);
      const h = heatmapMap.get(day);
      if (h) {
        h.count += 1;
        if (!h.modules.includes(log.module)) h.modules.push(log.module);
      }
    }

    // Helper: get all distinct local-date strings where some predicate holds
    function distinctDays(
      predicate: (l: { module: string; action: string; createdAt: Date }) => boolean
    ): Set<string> {
      const set = new Set<string>();
      for (const l of logs) {
        if (predicate(l)) set.add(localDate(l.createdAt));
      }
      return set;
    }

    const rotinaDoneDays = distinctDays(
      (l) => l.module === "ROTINA" && l.action === "DONE"
    );
    const moodDays = distinctDays((l) => l.module === "HUMOR");
    const captureDays = distinctDays(
      (l) => l.action === "QUICK_CAPTURE" || l.action === "AI_IMPORT"
    );

    // Compute current streak: count consecutive days back from today
    function currentStreak(daySet: Set<string>): number {
      let streak = 0;
      const cursor = new Date(now);
      // allow today to be "in progress" — if today not in set, start from yesterday
      const todayInSet = daySet.has(localDate(cursor));
      if (!todayInSet) {
        cursor.setDate(cursor.getDate() - 1);
      }
      while (true) {
        const key = localDate(cursor);
        if (daySet.has(key)) {
          streak += 1;
          cursor.setDate(cursor.getDate() - 1);
        } else break;
      }
      return streak;
    }

    // Compute best streak using a sorted-array walk
    function bestStreak(daySet: Set<string>): number {
      const sorted = Array.from(daySet).sort();
      if (sorted.length === 0) return 0;
      let best = 1;
      let cur = 1;
      for (let i = 1; i < sorted.length; i++) {
        const prev = new Date(sorted[i - 1] + "T12:00:00Z");
        const curr = new Date(sorted[i] + "T12:00:00Z");
        const diffDays = Math.round(
          (curr.getTime() - prev.getTime()) / (24 * 60 * 60 * 1000)
        );
        if (diffDays === 1) {
          cur += 1;
          best = Math.max(best, cur);
        } else {
          cur = 1;
        }
      }
      return best;
    }

    const rotinaStreak = currentStreak(rotinaDoneDays);
    const moodStreak = currentStreak(moodDays);
    const captureStreak = currentStreak(captureDays);
    const bestRotinaStreak = bestStreak(rotinaDoneDays);

    // Total counts (all-time)
    const totalLogs = await db.log.count();
    // NOTE: existing tier-1 achievements use `status: "DONE"` which never matches
    // (schema uses "CONCLUIDA" / "PAGO"). We keep them intact per spec and
    // compute CORRECT cumulative counts via logs for the new tier-2 achievements.
    const totalRoutineDone = await db.routineTask.count({
      where: { status: "DONE" },
    });
    const totalMoods = await db.mood.count();
    const totalBillsPaid = await db.bill.count({ where: { status: "PAGO" } });
    const totalActivities = await db.fatherhoodActivity.count({
      where: { doneAt: { not: null } },
    });

    // ===== Cumulative totals via logs (correct counts for tier-2 milestones) =====
    // Each STATUS_CHANGE log stores meta JSON `{"from":"X","to":"Y"}` — we match
    // the serialized form to count every "marked done" event ever.
    const [
      routineConcluidaLogs,
      billsPaidLogs,
      activitiesDoneLogs,
      panicLogsCount,
      earlyBirdLogs,
      midnightOwlLogs,
    ] = await Promise.all([
      db.log.count({
        where: {
          module: "ROTINA",
          action: "STATUS_CHANGE",
          meta: { contains: '"to":"CONCLUIDA"' },
        },
      }),
      db.log.count({
        where: {
          module: "GASTOS",
          action: "STATUS_CHANGE",
          meta: { contains: '"to":"PAGO"' },
        },
      }),
      db.log.count({
        where: {
          module: "PATERNIDADE",
          action: "STATUS_CHANGE",
          meta: { contains: '"to":"DONE"' },
        },
      }),
      db.log.count({
        where: { module: "DASHBOARD", action: "PANIC" },
      }),
      db.log.count({
        where: {
          module: "HUMOR",
          createdAt: { gte: sixtyAgo },
        },
      }),
      db.log.count({
        where: {
          createdAt: { gte: sixtyAgo },
        },
      }),
    ]);

    // ===== Rare achievement computations =====
    // Local hour (UTC-4 / America-Cuiaba-ish)
    const localHour = (d: Date): number => {
      const shifted = new Date(d.getTime() - 4 * 60 * 60 * 1000);
      return shifted.getUTCHours();
    };

    // early_bird: any HUMOR log created before 07:00 local time
    let earlyBirdUnlocked = false;
    if (earlyBirdLogs > 0) {
      const humorLogs = await db.log.findMany({
        where: { module: "HUMOR" },
        select: { createdAt: true },
      });
      earlyBirdUnlocked = humorLogs.some((l) => localHour(l.createdAt) < 7);
    }

    // midnight_owl: any log (any module) created 00:00-04:59 local time
    let midnightOwlUnlocked = false;
    if (midnightOwlLogs > 0) {
      const recentLogsAll = await db.log.findMany({
        where: { createdAt: { gte: sixtyAgo } },
        select: { createdAt: true },
      });
      midnightOwlUnlocked = recentLogsAll.some(
        (l) => localHour(l.createdAt) < 5
      );
    }

    // multi_module_day: any single day (local) with 5+ distinct modules used
    let multiModuleDayUnlocked = false;
    {
      const perDayModules = new Map<string, Set<string>>();
      for (const l of logs) {
        const day = localDate(l.createdAt);
        if (!perDayModules.has(day)) perDayModules.set(day, new Set());
        perDayModules.get(day)!.add(l.module);
      }
      multiModuleDayUnlocked = Array.from(perDayModules.values()).some(
        (s) => s.size >= 5
      );
    }

    // perfect_week: last 7 days each had at least one CONCLUIDA log AND no PULADA log
    let perfectWeekUnlocked = false;
    {
      const sevenAgo = new Date(now);
      sevenAgo.setDate(sevenAgo.getDate() - 6); // today + 6 prev = 7 days
      const sevenDayLogs = await db.log.findMany({
        where: {
          module: "ROTINA",
          action: "STATUS_CHANGE",
          createdAt: { gte: sevenAgo },
        },
        select: { meta: true, createdAt: true },
      });
      const perDayStatus = new Map<string, { concluida: boolean; pulada: boolean }>();
      for (const l of sevenDayLogs) {
        const day = localDate(l.createdAt);
        if (!perDayStatus.has(day)) {
          perDayStatus.set(day, { concluida: false, pulada: false });
        }
        const entry = perDayStatus.get(day)!;
        if (l.meta?.includes('"to":"CONCLUIDA"')) entry.concluida = true;
        if (l.meta?.includes('"to":"PULADA"')) entry.pulada = true;
      }
      // Check every one of the last 7 days is "perfect"
      const last7Days: string[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        last7Days.push(localDate(d));
      }
      perfectWeekUnlocked =
        last7Days.length === 7 &&
        last7Days.every((day) => {
          const e = perDayStatus.get(day);
          return !!e && e.concluida && !e.pulada;
        });
    }

    // Achievements (unlocked based on thresholds)
    interface Achievement {
      id: string;
      label: string;
      description: string;
      icon: string;
      color: string;
      unlocked: boolean;
      progress: number; // 0-1
      metric: string; // human-readable current/target
      rare?: boolean; // rare achievements get special UI treatment
      tier?: 1 | 2; // tier-2 = milestone extension of tier-1
    }

    const achievements: Achievement[] = [
      {
        id: "first_steps",
        label: "Primeiros Passos",
        description: "Registre seu primeiro evento no sistema",
        icon: "Footprints",
        color: "#22e5ff",
        unlocked: totalLogs >= 1,
        progress: Math.min(1, totalLogs / 1),
        metric: `${totalLogs}/1`,
        tier: 1,
      },
      {
        id: "routine_warrior",
        label: "Guerreiro da Rotina",
        description: "Conclua 10 tarefas de rotina",
        icon: "Swords",
        color: "#2bff88",
        unlocked: totalRoutineDone >= 10,
        progress: Math.min(1, totalRoutineDone / 10),
        metric: `${totalRoutineDone}/10`,
        tier: 1,
      },
      {
        id: "streak_3",
        label: "Trinca Neural",
        description: "Mantenha 3 dias seguidos de rotina concluída",
        icon: "Flame",
        color: "#ffb627",
        unlocked: bestRotinaStreak >= 3,
        progress: Math.min(1, bestRotinaStreak / 3),
        metric: `${bestRotinaStreak}/3`,
        tier: 1,
      },
      {
        id: "streak_7",
        label: "Semana Perfeita",
        description: "Mantenha 7 dias seguidos de rotina concluída",
        icon: "Trophy",
        color: "#ff2d95",
        unlocked: bestRotinaStreak >= 7,
        progress: Math.min(1, bestRotinaStreak / 7),
        metric: `${bestRotinaStreak}/7`,
        tier: 1,
      },
      {
        id: "mood_tracker",
        label: "Rastreador Emocional",
        description: "Registre 5 humores",
        icon: "HeartPulse",
        color: "#ff2d95",
        unlocked: totalMoods >= 5,
        progress: Math.min(1, totalMoods / 5),
        metric: `${totalMoods}/5`,
        tier: 1,
      },
      {
        id: "bill_slayer",
        label: "Caça-Contas",
        description: "Pague 5 contas",
        icon: "Wallet",
        color: "#ff3b5c",
        unlocked: totalBillsPaid >= 5,
        progress: Math.min(1, totalBillsPaid / 5),
        metric: `${totalBillsPaid}/5`,
        tier: 1,
      },
      {
        id: "father_figured",
        label: "Pai Presente",
        description: "Registre 5 atividades com seu filho",
        icon: "Baby",
        color: "#b14dff",
        unlocked: totalActivities >= 5,
        progress: Math.min(1, totalActivities / 5),
        metric: `${totalActivities}/5`,
        tier: 1,
      },
      {
        id: "neural_master",
        label: "Mestre Neural",
        description: "Registre 100 eventos totais",
        icon: "BrainCircuit",
        color: "#b14dff",
        unlocked: totalLogs >= 100,
        progress: Math.min(1, totalLogs / 100),
        metric: `${totalLogs}/100`,
        tier: 1,
      },

      // ===== TIER-2 MILESTONES (proportional extensions of tier-1) =====
      {
        id: "routine_done_25",
        label: "Maratonista da Rotina",
        description: "Conclua 25 rotinas (acumuladas)",
        icon: "Medal",
        color: "#2bff88",
        unlocked: routineConcluidaLogs >= 25,
        progress: Math.min(1, routineConcluidaLogs / 25),
        metric: `${routineConcluidaLogs}/25`,
        tier: 2,
      },
      {
        id: "routine_done_50",
        label: "Mestre da Disciplina",
        description: "Conclua 50 rotinas (acumuladas)",
        icon: "Award",
        color: "#2bff88",
        unlocked: routineConcluidaLogs >= 50,
        progress: Math.min(1, routineConcluidaLogs / 50),
        metric: `${routineConcluidaLogs}/50`,
        tier: 2,
      },
      {
        id: "routine_done_100",
        label: "Lendário",
        description: "Conclua 100 rotinas (acumuladas)",
        icon: "Crown",
        color: "#2bff88",
        unlocked: routineConcluidaLogs >= 100,
        progress: Math.min(1, routineConcluidaLogs / 100),
        metric: `${routineConcluidaLogs}/100`,
        tier: 2,
      },
      {
        id: "bills_paid_25",
        label: "Gestor Financeiro",
        description: "Pague 25 contas (acumuladas)",
        icon: "Banknote",
        color: "#ff3b5c",
        unlocked: billsPaidLogs >= 25,
        progress: Math.min(1, billsPaidLogs / 25),
        metric: `${billsPaidLogs}/25`,
        tier: 2,
      },
      {
        id: "bills_paid_50",
        label: "Magnata",
        description: "Pague 50 contas (acumuladas)",
        icon: "Gem",
        color: "#ff3b5c",
        unlocked: billsPaidLogs >= 50,
        progress: Math.min(1, billsPaidLogs / 50),
        metric: `${billsPaidLogs}/50`,
        tier: 2,
      },
      {
        id: "mood_logged_30",
        label: "Autoconsciente",
        description: "Registre 30 humores",
        icon: "Smile",
        color: "#ff2d95",
        unlocked: totalMoods >= 30,
        progress: Math.min(1, totalMoods / 30),
        metric: `${totalMoods}/30`,
        tier: 2,
      },
      {
        id: "mood_logged_100",
        label: "Mestre Interior",
        description: "Registre 100 humores",
        icon: "Sparkles",
        color: "#ff2d95",
        unlocked: totalMoods >= 100,
        progress: Math.min(1, totalMoods / 100),
        metric: `${totalMoods}/100`,
        tier: 2,
      },
      {
        id: "activities_done_25",
        label: "Pai Presente (Lendário)",
        description: "Conclua 25 atividades de paternidade",
        icon: "Baby",
        color: "#b14dff",
        unlocked: activitiesDoneLogs >= 25,
        progress: Math.min(1, activitiesDoneLogs / 25),
        metric: `${activitiesDoneLogs}/25`,
        tier: 2,
      },

      // ===== RARE / SPECIAL ACHIEVEMENTS =====
      {
        id: "perfect_week",
        label: "Perfeccionista",
        description: "100% rotina concluída por 7 dias seguidos (sem pular)",
        icon: "Crown",
        color: "#ffb627",
        unlocked: perfectWeekUnlocked,
        progress: perfectWeekUnlocked ? 1 : 0,
        metric: perfectWeekUnlocked ? "✓ 7/7" : "raro",
        rare: true,
        tier: 2,
      },
      {
        id: "early_bird",
        label: "Madrugador",
        description: "Registre humor antes das 07h",
        icon: "Sunrise",
        color: "#ffb627",
        unlocked: earlyBirdUnlocked,
        progress: earlyBirdUnlocked ? 1 : 0,
        metric: earlyBirdUnlocked ? "✓ antes 07h" : "raro",
        rare: true,
        tier: 2,
      },
      {
        id: "midnight_owl",
        label: "Coruja Noturna",
        description: "Use o sistema após a meia-noite (00h–05h)",
        icon: "Moon",
        color: "#b14dff",
        unlocked: midnightOwlUnlocked,
        progress: midnightOwlUnlocked ? 1 : 0,
        metric: midnightOwlUnlocked ? "✓ após 00h" : "raro",
        rare: true,
        tier: 2,
      },
      {
        id: "multi_module_day",
        label: "Polímata",
        description: "Use 5+ módulos diferentes no mesmo dia",
        icon: "Layers",
        color: "#22e5ff",
        unlocked: multiModuleDayUnlocked,
        progress: multiModuleDayUnlocked ? 1 : 0,
        metric: multiModuleDayUnlocked ? "✓ 5+ módulos" : "raro",
        rare: true,
        tier: 2,
      },
      {
        id: "panic_survivor",
        label: "Sobrevivente",
        description: "Use o Panic Button 10 vezes",
        icon: "ShieldAlert",
        color: "#ff3b5c",
        unlocked: panicLogsCount >= 10,
        progress: Math.min(1, panicLogsCount / 10),
        metric: `${panicLogsCount}/10`,
        rare: true,
        tier: 2,
      },
    ];

    const unlockedCount = achievements.filter((a) => a.unlocked).length;

    return NextResponse.json({
      streaks: {
        rotina: rotinaStreak,
        mood: moodStreak,
        capture: captureStreak,
        bestRotina: bestRotinaStreak,
      },
      totals: {
        logs: totalLogs,
        routineDone: totalRoutineDone,
        moods: totalMoods,
        billsPaid: totalBillsPaid,
        activities: totalActivities,
      },
      achievements,
      unlockedCount,
      heatmap,
      todayKey,
    });
  } catch (e) {
    console.error("[streaks] error:", e);
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
