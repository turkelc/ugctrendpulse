import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recentDays, type HealthRecord } from "@/lib/pipelineHealth";
import Status from "./Status";

const db = vi.hoisted(() => ({ results: [] as { data: unknown; error: unknown }[] }));

// Every query chain resolves to the next prepared result.
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      const result = db.results.shift();
      const chain: Record<string, unknown> = {
        then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
      };
      for (const method of ["select", "gte", "eq", "order", "limit"]) chain[method] = () => chain;
      return chain;
    },
  },
}));

const days = recentDays(new Date(), 30);
const row = (over: Partial<HealthRecord>): HealthRecord => ({
  id: crypto.randomUUID(), run_date: days[0], check_name: "insights_written", platform: null,
  country_code: null, value: 5, threshold: 1, status: "ok", details: {}, created_at: `${days[0]}T13:00:00Z`, ...over,
});
const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Status />
  </QueryClientProvider>,
);

describe("Status page", () => {
  beforeEach(() => { db.results = []; });

  it("shows a green summary, is noindex, and removes the tag when left", async () => {
    db.results = [{ data: [row({})], error: null }];
    const { unmount } = show();
    expect(await screen.findByText("All OK")).toHaveClass("text-green-500");
    expect(screen.getByText("Last run today")).not.toHaveClass("text-red-500");
    expect(screen.getAllByText("No run")).toHaveLength(13);
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    unmount();
    expect(document.querySelector('meta[name="robots"]')).toBeNull();
  });

  it("counts only the latest run and allows a run from yesterday", async () => {
    db.results = [{ data: [
      row({ run_date: days[1], status: "warn" }),
      row({ run_date: days[2], status: "fail" }),
    ], error: null }];
    show();
    expect(await screen.findByText("0 fail, 1 warn")).toHaveClass("text-amber-500");
    expect(screen.getByText("Last run 1 day ago")).not.toHaveClass("text-red-500");
  });

  it("shows a dead health job in red even when its last run is older than the history", async () => {
    db.results = [
      { data: [], error: null },
      { data: [{ run_date: days[20] }], error: null },
      { data: [row({ run_date: days[20], status: "fail" })], error: null },
    ];
    show();
    expect(await screen.findByText("Last run 20 days ago")).toHaveClass("text-red-500");
    expect(screen.getByText("1 fail, 0 warn")).toHaveClass("text-red-500");
  });

  it("does not look healthy when there is no run or the read fails", async () => {
    db.results = [{ data: [], error: null }, { data: [], error: null }];
    show();
    expect(await screen.findByText("The health job has never run")).toHaveClass("text-red-500");
    db.results = [{ data: null, error: new Error("down") }];
    show();
    expect(await screen.findByText("Could not load the health checks")).toHaveClass("text-red-500");
  });
});
