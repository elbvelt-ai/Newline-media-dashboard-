import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { getDashboard } from "@/lib/data";
import NlmDashboard from "@/components/NlmDashboard";

export const dynamic = "force-dynamic";

// Per-analyst charts are Gus's internal team view. Set SHOW_ANALYSTS_TO_MARKETS=true to show them to market logins too.
const ANALYSTS_FOR_MARKETS = process.env.SHOW_ANALYSTS_TO_MARKETS === "true";

type DateRange = { from: Date; to: Date };

// Turns the "range"/"from"/"to" query params into a concrete date window for the tickets list.
// Unknown or missing values fall back to no filter (the original all-time behavior).
function computeRange(range?: string, from?: string, to?: string): DateRange | null {
  const now = new Date();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 3600 * 1000);

  switch (range) {
    case "24h":
      return { from: new Date(now.getTime() - 24 * 3600 * 1000), to: now };
    case "7d":
      return { from: daysAgo(7), to: now };
    case "30d":
      return { from: daysAgo(30), to: now };
    case "90d":
      return { from: daysAgo(90), to: now };
    case "custom": {
      if (from && to) {
        const f = new Date(from + "T00:00:00Z");
        const t = new Date(to + "T23:59:59Z");
        if (!isNaN(f.getTime()) && !isNaN(t.getTime())) return { from: f, to: t };
      }
      return null;
    }
    default:
      return null;
  }
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ market?: string; range?: string; from?: string; to?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { market, range, from, to } = await searchParams;
  const m = user.isMaster ? market || null : null;
  const dateRange = computeRange(range, from, to);
  const data = await getDashboard(user, m, dateRange);

  return (
    <NlmDashboard
      data={data}
      label={user.label}
      isMaster={user.isMaster}
      market={m}
      showAnalysts={user.isMaster || ANALYSTS_FOR_MARKETS}
      range={range ?? null}
      rangeFrom={from ?? null}
      rangeTo={to ?? null}
    />
  );
}
