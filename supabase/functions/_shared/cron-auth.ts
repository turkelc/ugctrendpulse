// Shared guard for every scheduled edge function.
// Callers must send the x-cron-secret header; its value lives in the database
// vault (CRON_SECRET) and is read through the get_cron_secret() function.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Returns a 401 Response when the request is not authorized, otherwise null. */
export async function requireCronSecret(
  req: Request,
  extraHeaders: Record<string, string> = {},
): Promise<Response | null> {
  const deny = () =>
    new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...extraHeaders, "Content-Type": "application/json" },
    });

  const provided = req.headers.get("x-cron-secret") ?? "";
  if (!provided) return deny();

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data: expected, error } = await supabase.rpc("get_cron_secret");
  if (error || !expected || !safeEqual(provided, String(expected))) {
    console.error("Cron auth failed", { hasExpected: !!expected, vaultErr: error?.message });
    return deny();
  }
  return null;
}
