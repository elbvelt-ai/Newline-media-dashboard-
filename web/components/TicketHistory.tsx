"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Mail, MessageSquare, Paperclip } from "lucide-react";

type HistoryItem = {
  id: string;
  kind: string; // "thread" | "comment"
  direction: "in" | "out" | null;
  visibility: "public" | "private" | null;
  channel: string | null;
  createdTime: string;
  author: string | null;
  summary: string;
  hasAttach: boolean;
};

type HistoryResponse = { ticketId: string; count: number; items: HistoryItem[] };

// Plain fetch() calls are not basePath-aware (only next/link and the router are),
// so API calls made from client components must prefix the basePath themselves or
// they silently hit the wrong path once deployed behind a reverse proxy that only
// routes /dashboard* here (everything else falls through to the n8n container).
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" }) + " UTC";

function Entry({ ticketId, item }: { ticketId: string; item: HistoryItem }) {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && content === null && item.kind === "thread") {
      setLoading(true);
      setErr(null);
      try {
        const res = await fetch(`${BASE_PATH}/api/tickets/${ticketId}/thread/${item.id}`);
        if (!res.ok) throw new Error();
        const body = await res.json();
        setContent(body.content || "<p>(no content)</p>");
      } catch {
        setErr("Couldn't load the full message.");
      } finally {
        setLoading(false);
      }
    }
  };

  const isComment = item.kind !== "thread";
  const isPrivate = item.visibility === "private";

  return (
    <div className="gd-thread-entry" data-dir={item.direction ?? "note"}>
      <button type="button" className="gd-thread-head" onClick={toggle} aria-expanded={open}>
        {open ? <ChevronDown aria-hidden="true" width={14} height={14} /> : <ChevronRight aria-hidden="true" width={14} height={14} />}
        {isComment ? <MessageSquare aria-hidden="true" width={14} height={14} /> : <Mail aria-hidden="true" width={14} height={14} />}
        <span className="gd-thread-author">{item.author ?? "Unknown"}</span>
        {isComment && <span className="gd-thread-tag">{isPrivate ? "Private note" : "Comment"}</span>}
        {!isComment && item.direction && <span className="gd-thread-tag">{item.direction === "out" ? "Sent" : "Received"}</span>}
        {item.hasAttach && <Paperclip aria-hidden="true" width={12} height={12} />}
        <span className="gd-thread-time">{fmt(item.createdTime)}</span>
      </button>
      {!open && <p className="gd-thread-summary">{item.summary}</p>}
      {open && (
        <div className="gd-thread-body">
          {isComment ? (
            <p className="gd-thread-summary">{item.summary}</p>
          ) : loading ? (
            <p className="gd-thread-summary">Loading full message…</p>
          ) : err ? (
            <p className="gd-thread-summary">{err}</p>
          ) : (
            <div className="gd-thread-html" dangerouslySetInnerHTML={{ __html: content ?? "" }} />
          )}
        </div>
      )}
    </div>
  );
}

export default function TicketHistory({ ticketId }: { ticketId: string }) {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${BASE_PATH}/api/tickets/${ticketId}/history`);
        if (!res.ok) throw new Error();
        const body = (await res.json()) as HistoryResponse;
        if (!cancelled) setData(body);
      } catch {
        if (!cancelled) setErr("Couldn't load conversation history for this ticket.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ticketId]);

  if (err) return <p className="gd-thread-summary">{err}</p>;
  if (!data) return <p className="gd-thread-summary">Loading history…</p>;
  if (data.count === 0) return <p className="gd-thread-summary">No conversation history yet.</p>;

  return (
    <div className="gd-thread-list">
      {data.items.map((item) => (
        <Entry key={item.id} ticketId={ticketId} item={item} />
      ))}
    </div>
  );
}
