import { describe, expect, it } from "vitest";
import { apifyItemCapHit, apifyRunUrl } from "../../supabase/functions/_shared/apify-cap";

describe("Apify scraper safety caps", () => {
  it("adds item and charge ceilings without changing the other run options", () => {
    const url = new URL(apifyRunUrl("owner~actor", "run-sync-get-dataset-items", "secret", {
      maxItems: 150,
      maxTotalChargeUsd: 0.35,
    }, { timeout: "300" }));
    expect(url.pathname).toBe("/v2/acts/owner~actor/run-sync-get-dataset-items");
    expect(url.searchParams.get("maxItems")).toBe("150");
    expect(url.searchParams.get("maxTotalChargeUsd")).toBe("0.35");
    expect(url.searchParams.get("timeout")).toBe("300");
  });

  it("reports a cap hit at or above the ceiling, never below it", () => {
    expect(apifyItemCapHit(149, 150)).toBe(false);
    expect(apifyItemCapHit(150, 150)).toBe(true);
    expect(apifyItemCapHit(151, 150)).toBe(true);
  });
});
