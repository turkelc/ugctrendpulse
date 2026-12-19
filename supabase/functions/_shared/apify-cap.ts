// Apify run-option caps are safety ceilings, separate from the actor input's
// normal requested result count. maxItems limits charged dataset items for
// pay-per-result actors; maxTotalChargeUsd applies to pay-per-event actors.
export interface ApifySafetyCap {
  maxItems: number;
  maxTotalChargeUsd: number;
}

export function apifyRunUrl(
  actor: string,
  endpoint: "runs" | "run-sync-get-dataset-items",
  token: string,
  cap: ApifySafetyCap,
  options: Record<string, string> = {},
): string {
  const params = new URLSearchParams({
    token,
    maxItems: String(cap.maxItems),
    maxTotalChargeUsd: cap.maxTotalChargeUsd.toFixed(2),
    ...options,
  });
  return `https://api.apify.com/v2/acts/${actor}/${endpoint}?${params}`;
}

/** A pay-per-result run can return more items than it charges for. */
export function apifyItemCapHit(returnedItems: number, maxItems: number): boolean {
  return returnedItems >= maxItems;
}

export function logApifyItemCapHit(label: string, returnedItems: number, maxItems: number): void {
  if (!apifyItemCapHit(returnedItems, maxItems)) return;
  console.warn(
    `[${label}] Apify safety cap reached: returned ${returnedItems} items; charged-item maxItems=${maxItems}. ` +
    "Raise the cap only after checking the run's item count and cost.",
  );
}
