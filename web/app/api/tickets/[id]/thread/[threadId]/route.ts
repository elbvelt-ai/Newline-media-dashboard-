import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { ticketInScope } from "@/lib/data";
import { sanitizeHtml } from "@/lib/sanitize";

const N8N_BASE = process.env.N8N_BASE_URL ?? "https://newlinemedia.duckdns.org";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; threadId: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, threadId } = await params;
  if (!/^\d+$/.test(id) || !/^\d+$/.test(threadId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  if (!(await ticketInScope(user, id))) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const upstream = await fetch(`${N8N_BASE}/webhook/ticket-thread?ticketId=${id}&threadId=${threadId}`, {
    cache: "no-store",
  });
  if (!upstream.ok) {
    return NextResponse.json({ error: "Upstream error" }, { status: 502 });
  }
  const body = await upstream.json();
  return NextResponse.json({ ...body, content: sanitizeHtml(body.content ?? "") });
}
