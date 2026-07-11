import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { DIZI_KEYWORDS, DIZI_TITLES } from "@/config/diziKeywords";
import trendzoneLogo from "@/assets/trendzone-logo-final.png";

interface Row {
  topic: string;
  platform: string;
  rank: number;
  fetch_date: string;
  trending_histogram: number[] | null;
  related_videos: any[] | null;
  view_count: number | null;
}

interface Insight {
  topic: string;
  reason_tr: string | null;
}

function SparkLine({ data }: { data: number[] }) {
  if (!data || data.length < 2) return <div className="h-full w-full" />;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const w = 160;
  const h = 70;
  const pad = 4;
  const pts = data
    .map((v, i) => {
      const x = pad + (i / (data.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / range) * (h - pad * 2);
      return `${x},${y}`;
    })
    .join(" ");
  const area = `${pad},${h - pad} ${pts} ${w - pad},${h - pad}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="dziGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.4" />
          <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill="url(#dziGrad)" />
      <polyline points={pts} fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function extractThumbs(related: any[] | null | undefined): string[] {
  if (!Array.isArray(related)) return [];
  const urls: string[] = [];
  for (const r of related) {
    const u = r?.thumbnail_url || r?.thumbnail || r?.cover || r?.image;
    if (typeof u === "string" && u.startsWith("http")) urls.push(u);
    if (urls.length >= 3) break;
  }
  return urls;
}

export default function DiziTrendleri() {
  const [rows, setRows] = useState<Row[]>([]);
  const [insights, setInsights] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("platform_trends")
        .select("topic,platform,rank,fetch_date,trending_histogram,related_videos,view_count")
        .eq("country_code", "TR")
        .in("topic", DIZI_KEYWORDS)
        .order("fetch_date", { ascending: false })
        .order("rank", { ascending: true })
        .limit(200);

      const { data: ins } = await supabase
        .from("topic_insights")
        .select("topic,reason_tr")
        .eq("country_code", "TR")
        .in("topic", DIZI_KEYWORDS);

      // Pick best row per topic: prefer latest fetch_date, best rank
      const best = new Map<string, Row>();
      for (const r of (data ?? []) as Row[]) {
        const cur = best.get(r.topic);
        if (!cur) best.set(r.topic, r);
        else if (r.fetch_date > cur.fetch_date || (r.fetch_date === cur.fetch_date && r.rank < cur.rank)) {
          best.set(r.topic, r);
        }
      }
      const ordered = DIZI_KEYWORDS.map((k) => best.get(k)).filter(Boolean) as Row[];

      const insMap: Record<string, string> = {};
      for (const i of (ins ?? []) as Insight[]) {
        if (i.reason_tr && !insMap[i.topic]) insMap[i.topic] = i.reason_tr;
      }

      setRows(ordered);
      setInsights(insMap);
      setLoading(false);
    })();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm sticky top-0 z-40">
        <div className="container flex h-12 items-center gap-2 px-3">
          <img src={trendzoneLogo} alt="TrendZone" className="h-6" style={{ width: "auto" }} />
          <span className="font-display text-base font-bold text-gradient">TV Dizi Trendleri</span>
          <span className="ml-auto text-[10px] uppercase tracking-wide text-muted-foreground">Türkiye</span>
        </div>
      </header>

      <main className="container px-3 py-3 space-y-2 max-w-full">
        {loading && <p className="text-sm text-muted-foreground text-center py-8">Yükleniyor…</p>}
        {!loading && rows.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-8">Bu dizilerle eşleşen trend bulunamadı.</p>
        )}
        {rows.map((r, idx) => {
          const thumbs = extractThumbs(r.related_videos);
          const title = DIZI_TITLES[r.topic] ?? r.topic;
          const reason = insights[r.topic];
          return (
            <article
              key={r.topic}
              className="rounded-xl border border-border/50 bg-card/60 p-3 flex flex-col gap-2"
              style={{ minHeight: 220 }}
            >
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full gradient-primary text-primary-foreground text-xs font-bold shrink-0">
                  {idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display font-semibold text-sm truncate">{title}</h3>
                  <p className="text-[11px] text-muted-foreground truncate">#{r.topic} · {r.platform}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 flex-1">
                <div className="rounded-lg bg-muted/30 p-2 flex items-center justify-center overflow-hidden">
                  <SparkLine data={(r.trending_histogram as number[]) ?? []} />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {thumbs.length === 0 && (
                    <div className="col-span-3 rounded-md bg-muted/30 flex items-center justify-center text-[10px] text-muted-foreground">
                      görsel yok
                    </div>
                  )}
                  {thumbs.map((u, i) => (
                    <div key={i} className="aspect-[9/16] rounded-md overflow-hidden bg-muted">
                      <img src={u} alt="" loading="lazy" className="w-full h-full object-cover" />
                    </div>
                  ))}
                </div>
              </div>

              {reason && (
                <p className="text-[11px] text-muted-foreground line-clamp-2 leading-snug">{reason}</p>
              )}
            </article>
          );
        })}
      </main>
    </div>
  );
}