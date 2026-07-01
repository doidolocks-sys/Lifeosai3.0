import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const moduleFilter = url.searchParams.get("module");
    const limit = Number(url.searchParams.get("limit") ?? "100");
    const since = url.searchParams.get("since"); // ISO date
    const until = url.searchParams.get("until"); // ISO date
    const search = url.searchParams.get("q");

    const where: Prisma.LogWhereInput = {};
    if (moduleFilter && moduleFilter !== "ALL") {
      where.module = moduleFilter;
    }
    if (since || until) {
      where.createdAt = {};
      if (since) where.createdAt.gte = new Date(since);
      if (until) {
        const u = new Date(until);
        u.setHours(23, 59, 59, 999);
        where.createdAt.lte = u;
      }
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { title: { contains: q } },
        { description: { contains: q } },
        { action: { contains: q } },
        { module: { contains: q } },
      ];
    }

    const logs = await db.log.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(limit, 500),
    });
    return NextResponse.json({ logs });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      module: mod,
      action,
      entityId,
      entityType,
      title,
      description,
      meta,
    } = body ?? {};
    if (!mod || !action || !title) {
      return NextResponse.json(
        { error: "module, action and title are required" },
        { status: 400 }
      );
    }
    const log = await db.log.create({
      data: {
        module: mod,
        action,
        entityId: entityId ?? null,
        entityType: entityType ?? null,
        title,
        description: description ?? null,
        meta: meta ? JSON.stringify(meta) : null,
      },
    });
    return NextResponse.json({ log });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const moduleFilter = url.searchParams.get("module");
    const id = url.searchParams.get("id");
    const before = url.searchParams.get("before"); // ISO date — delete logs older than this

    if (id) {
      await db.log.delete({ where: { id } });
      return NextResponse.json({ ok: true, deleted: 1 });
    }
    const where: Prisma.LogWhereInput = {};
    if (before) {
      where.createdAt = { lt: new Date(before) };
    }
    if (moduleFilter && moduleFilter !== "ALL") {
      where.module = moduleFilter;
    }
    const result = await db.log.deleteMany({ where });
    return NextResponse.json({ ok: true, deleted: result.count });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
