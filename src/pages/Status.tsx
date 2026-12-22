import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  CHECKS, daysSince, formatValue, historyCell, lastRunText, recentDays, summarize, worstStatus,
  type HealthRecord,
} from "@/lib/pipelineHealth";

const TEXT_COLOR: Record<string, string> = {
  ok: "text-green-500",
  warn: "text-amber-500",
  fail: "text-red-500",
};

/** Rows of the last 14 days or, when there are none, of the last run before that. */
async function loadHealth(): Promise<HealthRecord[]> {
  const days = recentDays(new Date());
  const { data, error } = await supabase
    .from("pipeline_health").select("*")
    .gte("run_date", days[days.length - 1])
    .order("run_date", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw error;
  if (data.length > 0) return data;

  const { data: last, error: lastError } = await supabase
    .from("pipeline_health").select("run_date").order("run_date", { ascending: false }).limit(1);
  if (lastError) throw lastError;
  if (last.length === 0) return [];
  const { data: rows, error: rowsError } = await supabase
    .from("pipeline_health").select("*").eq("run_date", last[0].run_date);
  if (rowsError) throw rowsError;
  return rows;
}

function useNoIndex() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Pipeline status — TrendZone";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    return () => {
      meta.remove();
      document.title = previousTitle;
    };
  }, []);
}

const detail = (row: HealthRecord, key: string): unknown =>
  row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details[key] : undefined;

function rowLabel(row: HealthRecord): string {
  const period = detail(row, "period");
  return [row.platform, row.country_code, period ? `${period} days` : null].filter(Boolean).join(" · ") || "All";
}

function CheckTable({ rows }: { rows: HealthRecord[] }) {
  const sorted = [...rows].sort((a, b) =>
    rowLabel(a).localeCompare(rowLabel(b), "en", { numeric: true }));
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Scope</TableHead>
          <TableHead className="text-right">Value</TableHead>
          <TableHead className="text-right">Threshold</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((row) => {
          const note = detail(row, "note") ?? detail(row, "error");
          return (
            <TableRow key={row.id}>
              <TableCell>
                {rowLabel(row)}
                {typeof note === "string" && <p className="text-xs text-muted-foreground">{note}</p>}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatValue(row.check_name, row.value)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatValue(row.check_name, row.threshold)}</TableCell>
              <TableCell className={cn("font-medium", TEXT_COLOR[row.status])}>{row.status}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Report({ rows }: { rows: HealthRecord[] }) {
  if (rows.length === 0) {
    return <p className="text-lg font-semibold text-red-500">The health job has never run</p>;
  }
  const now = new Date();
  const lastRun = rows.reduce((max, r) => (r.run_date > max ? r.run_date : max), rows[0].run_date);
  const latest = rows.filter((r) => r.run_date === lastRun);
  const summary = summarize(latest);
  const age = daysSince(lastRun, now);

  return (
    <>
      <p className="text-lg font-semibold">
        <span className={TEXT_COLOR[summary.status]}>{summary.text}</span>
        <span className="text-muted-foreground"> · </span>
        <span className={age > 1 ? "text-red-500" : "text-muted-foreground"}>{lastRunText(age)}</span>
      </p>

      {CHECKS.map((check) => {
        const checkRows = latest.filter((r) => r.check_name === check.name);
        return (
          <section key={check.name} className="space-y-2">
            <h2 className="font-display text-xl font-semibold">{check.label}</h2>
            <p className="text-sm text-muted-foreground">{check.description}</p>
            {checkRows.length > 0
              ? <CheckTable rows={checkRows} />
              : <p className="text-sm text-red-500">Missing from the last run</p>}
          </section>
        );
      })}

      <section className="space-y-2">
        <h2 className="font-display text-xl font-semibold">Last 14 days</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date (UTC)</TableHead>
              {CHECKS.map((c) => <TableHead key={c.name}>{c.label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentDays(now).map((day) => {
              const dayRows = rows.filter((r) => r.run_date === day);
              return (
                <TableRow key={day}>
                  <TableCell className="whitespace-nowrap tabular-nums">{day}</TableCell>
                  {dayRows.length === 0 ? (
                    <TableCell colSpan={CHECKS.length} className="text-muted-foreground">No run</TableCell>
                  ) : CHECKS.map((c) => {
                    const cell = dayRows.filter((r) => r.check_name === c.name);
                    const status = worstStatus(cell);
                    return (
                      <TableCell key={c.name} className={cn("whitespace-nowrap tabular-nums", status && TEXT_COLOR[status])}>
                        {historyCell(c.name, cell)}{status && status !== "ok" && ` (${status})`}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>
    </>
  );
}

export default function Status() {
  useNoIndex();
  const { data, isPending, error } = useQuery({ queryKey: ["pipeline-health"], queryFn: loadHealth });

  return (
    <div className="min-h-screen bg-background">
      <main className="container max-w-4xl space-y-8 px-4 py-10">
        <h1 className="font-display text-3xl font-bold">Pipeline status</h1>
        {isPending && <p className="text-muted-foreground">Loading…</p>}
        {error && <p className="text-lg font-semibold text-red-500">Could not load the health checks</p>}
        {data && <Report rows={data} />}
      </main>
    </div>
  );
}
