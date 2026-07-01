import { db } from "@/lib/db";

// GET /api/notifications
// Returns current neural alerts: overdue tasks, overdue bills, mood reminder
export async function GET() {
  try {
    const now = new Date();
    const notifications: Array<{
      id: string;
      type: "overdue_task" | "overdue_bill" | "mood_reminder";
      title: string;
      description: string;
      moduleTarget: string;
      accent: string;
      createdAt: number;
      read: boolean;
    }> = [];

    // Check overdue prazo tasks
    const overdueTasks = await db.deadlineTask.findMany({
      where: { status: "PENDENTE", dueDate: { lt: now } },
      orderBy: { dueDate: "asc" },
      take: 10,
    });
    for (const task of overdueTasks) {
      const daysLate = Math.floor(
        (now.getTime() - new Date(task.dueDate).getTime()) / 86400000
      );
      notifications.push({
        id: `overdue-task-${task.id}`,
        type: "overdue_task",
        title: task.title,
        description: `Atrasada há ${daysLate} dia(s)`,
        moduleTarget: "PRAZO",
        accent: "#ffb627",
        createdAt: new Date(task.dueDate).getTime(),
        read: false,
      });
    }

    // Check overdue bills
    const overdueBills = await db.bill.findMany({
      where: { status: "PENDENTE", dueDate: { lt: now } },
      orderBy: { dueDate: "asc" },
      take: 10,
    });
    for (const bill of overdueBills) {
      const daysLate = bill.dueDate
        ? Math.floor(
            (now.getTime() - new Date(bill.dueDate).getTime()) / 86400000
          )
        : 0;
      notifications.push({
        id: `overdue-bill-${bill.id}`,
        type: "overdue_bill",
        title: bill.label,
        description: `R$ ${bill.amount.toFixed(2)} — atrasada há ${daysLate} dia(s)`,
        moduleTarget: "GASTOS",
        accent: "#ff3b5c",
        createdAt: bill.dueDate ? new Date(bill.dueDate).getTime() : now.getTime(),
        read: false,
      });
    }

    // Check if mood not logged today
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    const todayMoods = await db.mood.count({
      where: { createdAt: { gte: todayStart } },
    });
    if (todayMoods === 0 && now.getHours() >= 14) {
      notifications.push({
        id: "mood-reminder",
        type: "mood_reminder",
        title: "Humor não registrado",
        description:
          "Já passou das 14h e você ainda não registrou seu humor hoje",
        moduleTarget: "HUMOR",
        accent: "#b14dff",
        createdAt: now.getTime(),
        read: false,
      });
    }

    // Sort by createdAt (oldest first = most overdue)
    notifications.sort((a, b) => a.createdAt - b.createdAt);

    return Response.json({ notifications });
  } catch (e) {
    return Response.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
