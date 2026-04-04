import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COUNTRIES = ["TR", "US"];
const CATEGORY_IDS = ["1", "2", "10", "15", "17", "19", "20", "22", "23", "24", "25", "26", "27", "28"];

const CATEGORY_MAP: Record<string, string> = {
  "1": "Film & Animation", "2": "Autos & Vehicles", "10": "Music",
  "15": "Pets & Animals", "17": "Sports", "19": "Travel & Events",
  "20": "Gaming", "22": "People & Blogs", "23": "Comedy",
  "24": "Entertainment", "25": "News & Politics", "26": "How-to & Style",
  "27": "Education", "28": "Science & Technology",
};

const EN_STOPWORDS = new Set("the,a,an,is,are,was,were,be,been,have,has,had,do,does,did,will,would,can,could,should,may,might,shall,must,to,of,in,on,at,for,with,by,from,up,about,into,through,and,or,but,if,then,so,as,that,this,these,those,it,its,i,you,he,she,we,they,my,your,his,her,our,their,vs,ft,feat,new,get,got,how,what,when,where,why,who,just,all,more,out,no,not,also,only,now,im,ive,dont,doesnt,didnt,wont,cant,isnt,arent,wasnt,werent,id,ill,thats,heres,whats,whos,lets,after,before,during,while,because,although,however,therefore,moreover,furthermore,meanwhile,instead,despite,without,within,between,among,around,against,along,across,behind,below,above,near,next,over,under,until,upon,whether,which,whose,whom,each,every,both,either,neither,few,many,much,several,some,any,enough,rather,quite,very,too,almost,already,still,yet,never,always,often,usually,sometimes,perhaps,maybe,probably,certainly,especially,particularly,generally,recently,finally,simply,clearly,quickly,slowly,easily,highly,truly,really,actually,basically,literally,obviously,subscribe,like,comment,share,follow,notification,bell,click,link,sponsor,ad,promo,code,discount,offer,deal,free,win,giveaway,contest,challenge,official,music,video,audio,live,stream,upload,watch,views,subscribers,followers,channel,playlist,episode,season,part,series,compilation,best,top,worst,most,least,first,last,ever,versus,react,reaction,review,unboxing,haul,trying,testing,hacks,tips,tricks,tutorial,diy,making,building,creating,complete,entire,whole,real,fake,true,false,right,wrong,great,amazing,awesome,incredible,insane,crazy,wild,epic,legendary,secret,hidden,rare,exclusive,day,week,month,year,time,today,yesterday,tomorrow,morning,night,evening,short,shorts,breaking,news,politics,viral,trending,fyp,gaming,gameplay,vlog,daily,life".split(","));

const TR_STOPWORDS = new Set("bir,bu,şu,o,ve,ile,de,da,ki,mi,mı,mu,mü,için,olan,gibi,kadar,daha,en,ne,nasıl,hangi,neden,ama,fakat,veya,ya,hem,ben,sen,biz,siz,onlar,benim,senin,onun,bizim,sizin,çok,hiç,az,tam,sadece,zaten,artık,hep,her,bazı,tüm,yani,şimdi,sonra,önce,bugün,dün,yarın,sabah,akşam,gece,hafta,ay,yıl,burada,orada,şurada,buraya,oraya,içinde,dışında,üstünde,altında,yanında,önünde,arkasında,kim,nerede,zaman,mısın,misin,musun,müsün,mıyım,miyim,tır,tir,tur,tür,dır,dir,dur,dür,abone,beğen,yorum,paylaş,bildirim,tıkla,sponsorlu,reklam,ücretsiz,kazan,yarışma,resmi,müzik,video,ses,canlı,yayın,yükle,izle,görüntüleme,takipçi,hayran,kanal,bölüm,sezon,kısım,seri,derleme,iyi,kötü,harika,muhteşem,inanılmaz,çılgın,gizli,nadir,özel,tepki,inceleme,deneme,ipucu,numara,yapmak,oluştur,shorts,short,haber,haberler,haberleri,son,dakika,gündem,keşfet,reels,tiktok,instagram,youtube,eğlence,komedi,komik,mizah,parodi,oyun,oyunlar,seyret,bak".split(","));

const ALL_STOPWORDS = new Set([...EN_STOPWORDS, ...TR_STOPWORDS]);

const URL_JUNK = new Set("https,http,www,com,org,net,youtube,youtu,watch,twitter,instagram,facebook,tiktok,twitch,discord,patreon,spotify,apple,amazon,google,linkedin,reddit,tumblr,snapchat,whatsapp,telegram,bit,goo,linktr,href,html,php,asp,jpg,png,gif,svg,mp4,mp3,wav,pdf,doc,utm,source,medium,campaign,ref,aff,merch,store,shop,bio,linkinbio,beacons,carrd".split(","));

function extractKeywords(text: string): string[] {
  // Remove URLs first
  const cleaned = text.replace(/https?:\/\/[^\s]+/g, " ").toLowerCase();
  const tokens = cleaned.split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
  return tokens.filter(t =>
    t.length >= 3 &&
    !/^\d+$/.test(t) &&
    !ALL_STOPWORDS.has(t) &&
    !URL_JUNK.has(t) &&
    !/^[a-z]{1,2}\d+/.test(t) // filter codes like v2, t3 etc
  );
}

function extractKeywordsFromVideo(item: any): string[] {
  const parts: string[] = [];
  if (item.title) parts.push(item.title);
  if (item.tags && Array.isArray(item.tags)) parts.push(item.tags.join(" "));
  if (item.description) parts.push(item.description);
  return extractKeywords(parts.join(" "));
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const YOUTUBE_API_KEY = Deno.env.get("YOUTUBE_API_KEY");
    if (!YOUTUBE_API_KEY) throw new Error("YOUTUBE_API_KEY not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const today = new Date().toISOString().split("T")[0];
    let quotaUsed = 0;

    // ═══════════════════════════════════════════
    // PHASE 1: mostPopular fetch
    // ═══════════════════════════════════════════
    console.log("=== PHASE 1: mostPopular fetch ===");
    const phase1Summary: any[] = [];
    const allRawVideos: Map<string, any[]> = new Map(); // country -> videos

    for (const country of COUNTRIES) {
      allRawVideos.set(country, []);
      for (const catId of CATEGORY_IDS) {
        const catName = CATEGORY_MAP[catId] || catId;
        const seenIds = new Set<string>();
        let items: any[] = [];
        let nextPageToken: string | undefined = undefined;
        let totalPages = 0;
        let duplicates = 0;

        for (let page = 0; page < 200; page++) {
          let url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=${country}&videoCategoryId=${catId}&maxResults=50&key=${YOUTUBE_API_KEY}`;
          if (nextPageToken) url += `&pageToken=${nextPageToken}`;

          try {
            const resp = await fetch(url);
            quotaUsed++; // each videos.list call = 1 quota unit
            if (!resp.ok) {
              const errText = await resp.text();
              console.error(`API error ${country}/${catName} p${page}: ${resp.status} ${errText}`);
              break;
            }
            const data = await resp.json();
            totalPages++;
            for (const item of (data.items || [])) {
              if (seenIds.has(item.id)) { duplicates++; }
              else {
                seenIds.add(item.id);
                items.push(item);
              }
            }
            nextPageToken = data.nextPageToken;
            if (!nextPageToken) break;
          } catch (e) {
            console.error(`Fetch error ${country}/${catName} p${page}:`, e.message);
            break;
          }
        }

        console.log(`P1 ${country}/${catName}: ${totalPages}p, ${items.length} unique, ${duplicates} dupes`);

        // Upsert into youtube_trends_raw
        if (items.length > 0) {
          const rawRows = items.map((item: any) => ({
            video_id: item.id,
            title: item.snippet?.title || "",
            description: item.snippet?.description || "",
            channel_title: item.snippet?.channelTitle || "",
            category_id: item.snippet?.categoryId || "",
            tags: item.snippet?.tags || [],
            view_count: parseInt(item.statistics?.viewCount || "0", 10),
            like_count: parseInt(item.statistics?.likeCount || "0", 10),
            comment_count: parseInt(item.statistics?.commentCount || "0", 10),
            thumbnail_url: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url || "",
            country_code: country,
            published_at: item.snippet?.publishedAt || null,
            fetch_date: today,
          }));

          // Store for keyword extraction
          for (const r of rawRows) {
            allRawVideos.get(country)!.push(r);
          }

          for (let i = 0; i < rawRows.length; i += 25) {
            const batch = rawRows.slice(i, i + 25);
            const { error } = await supabase
              .from("youtube_trends_raw")
              .upsert(batch, { onConflict: "video_id" });
            if (error) console.error(`Upsert error ${country}/${catName}:`, error.message);
          }
        }

        phase1Summary.push({
          country_code: country,
          category: catName,
          pages: totalPages,
          unique: items.length,
          dupes: duplicates,
        });
      }
    }

    // ═══════════════════════════════════════════
    // KEYWORD EXTRACTION from Phase 1
    // ═══════════════════════════════════════════
    console.log("=== KEYWORD EXTRACTION ===");
    const topKeywords: Map<string, string[]> = new Map();

    for (const country of COUNTRIES) {
      const videos = allRawVideos.get(country) || [];
      const freq: Map<string, number> = new Map();

      for (const v of videos) {
        const kws = extractKeywordsFromVideo(v);
        const unique = new Set(kws); // count once per video
        for (const kw of unique) {
          freq.set(kw, (freq.get(kw) || 0) + 1);
        }
      }

      // Sort by frequency, take top 49
      const sorted = [...freq.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 49);

      topKeywords.set(country, sorted.map(([kw]) => kw));
      console.log(`${country} top keywords (${sorted.length}): ${sorted.slice(0, 10).map(([k, v]) => `${k}(${v})`).join(", ")}...`);
    }

    // ═══════════════════════════════════════════
    // PHASE 2: Search enrichment
    // ═══════════════════════════════════════════
    console.log("=== PHASE 2: Search enrichment ===");
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    let phase2Videos = 0;
    let phase2Calls = 0;

    for (const country of COUNTRIES) {
      const keywords = topKeywords.get(country) || [];
      for (const keyword of keywords) {
        // search.list costs 100 quota units
        const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(keyword)}&type=video&order=viewCount&publishedAfter=${encodeURIComponent(sevenDaysAgo)}&regionCode=${country}&maxResults=50&key=${YOUTUBE_API_KEY}`;

        try {
          const resp = await fetch(searchUrl);
          quotaUsed += 100;
          phase2Calls++;

          if (!resp.ok) {
            const errText = await resp.text();
            console.error(`Search error ${country}/${keyword}: ${resp.status} ${errText}`);
            if (resp.status === 403) {
              console.error("Quota likely exceeded, stopping Phase 2");
              break;
            }
            continue;
          }

          const data = await resp.json();
          const videoIds = (data.items || [])
            .map((item: any) => item.id?.videoId)
            .filter(Boolean);

          if (videoIds.length === 0) continue;

          // Get full video details (statistics) — 1 quota unit
          const detailsUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(",")}&key=${YOUTUBE_API_KEY}`;
          const detResp = await fetch(detailsUrl);
          quotaUsed++;

          if (!detResp.ok) continue;
          const detData = await detResp.json();

          const enrichedRows = (detData.items || []).map((item: any) => ({
            video_id: item.id,
            title: item.snippet?.title || "",
            description: item.snippet?.description || "",
            channel_title: item.snippet?.channelTitle || "",
            category_id: item.snippet?.categoryId || "",
            tags: item.snippet?.tags || [],
            view_count: parseInt(item.statistics?.viewCount || "0", 10),
            like_count: parseInt(item.statistics?.likeCount || "0", 10),
            comment_count: parseInt(item.statistics?.commentCount || "0", 10),
            thumbnail_url: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url || "",
            country_code: country,
            published_at: item.snippet?.publishedAt || null,
            fetch_date: today,
            source: "search",
          }));

          if (enrichedRows.length > 0) {
            const { error } = await supabase
              .from("youtube_trends_enriched")
              .upsert(enrichedRows, { onConflict: "video_id" });
            if (error) console.error(`Enriched upsert error ${country}/${keyword}:`, error.message);
            phase2Videos += enrichedRows.length;
          }
        } catch (e) {
          console.error(`Search fetch error ${country}/${keyword}:`, e.message);
        }
      }
    }

    console.log(`Phase 2 done: ${phase2Calls} search calls, ${phase2Videos} videos enriched`);

    // ═══════════════════════════════════════════
    // PHASE 3: Re-aggregate into platform_trends
    // ═══════════════════════════════════════════
    console.log("=== PHASE 3: Aggregation ===");

    // Fetch all raw + enriched videos
    const allVideos: Map<string, any[]> = new Map();
    for (const country of COUNTRIES) {
      allVideos.set(country, []);
    }

    // Fetch from youtube_trends_raw
    for (const country of COUNTRIES) {
      let offset = 0;
      while (true) {
        const { data, error } = await supabase
          .from("youtube_trends_raw")
          .select("video_id, title, description, tags, view_count, like_count, comment_count, thumbnail_url, channel_title, category_id, published_at")
          .eq("country_code", country)
          .range(offset, offset + 999);
        if (error) { console.error("Raw fetch error:", error.message); break; }
        if (!data || data.length === 0) break;
        allVideos.get(country)!.push(...data);
        offset += 1000;
        if (data.length < 1000) break;
      }
    }

    // Fetch from youtube_trends_enriched
    for (const country of COUNTRIES) {
      let offset = 0;
      while (true) {
        const { data, error } = await supabase
          .from("youtube_trends_enriched")
          .select("video_id, title, description, tags, view_count, like_count, comment_count, thumbnail_url, channel_title, category_id, published_at")
          .eq("country_code", country)
          .range(offset, offset + 999);
        if (error) { console.error("Enriched fetch error:", error.message); break; }
        if (!data || data.length === 0) break;
        allVideos.get(country)!.push(...data);
        offset += 1000;
        if (data.length < 1000) break;
      }
    }

    // Deduplicate by video_id per country
    for (const country of COUNTRIES) {
      const seen = new Map<string, any>();
      for (const v of allVideos.get(country)!) {
        if (!seen.has(v.video_id)) seen.set(v.video_id, v);
      }
      allVideos.set(country, [...seen.values()]);
      console.log(`${country}: ${seen.size} unique videos for aggregation`);
    }

    // Build keyword -> video mapping
    const periods = [7, 14, 30];
    const topicSummary: Map<string, number> = new Map();

    for (const country of COUNTRIES) {
      const videos = allVideos.get(country)!;

      // keyword -> { videoIds, viewCount, engagement, videos[] }
      const kwMap: Map<string, { videoIds: Set<string>; viewCount: number; engagement: number; videos: any[] }> = new Map();

      for (const v of videos) {
        const kws = extractKeywordsFromVideo(v);
        const unique = new Set(kws);
        for (const kw of unique) {
          if (!kwMap.has(kw)) {
            kwMap.set(kw, { videoIds: new Set(), viewCount: 0, engagement: 0, videos: [] });
          }
          const entry = kwMap.get(kw)!;
          if (!entry.videoIds.has(v.video_id)) {
            entry.videoIds.add(v.video_id);
            entry.viewCount += (v.view_count || 0);
            entry.engagement += (v.like_count || 0) + (v.comment_count || 0);
            entry.videos.push(v);
          }
        }
      }

      // Two-pass normalization: absorb longer keywords into shorter ones if shorter is a whole-word substring
      const sortedKws = [...kwMap.keys()].sort((a, b) => a.length - b.length);
      const absorbed = new Set<string>();

      for (let i = 0; i < sortedKws.length; i++) {
        const shorter = sortedKws[i];
        if (absorbed.has(shorter)) continue;
        const regex = new RegExp(`\\b${shorter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        for (let j = i + 1; j < sortedKws.length; j++) {
          const longer = sortedKws[j];
          if (absorbed.has(longer)) continue;
          if (regex.test(longer) && longer !== shorter) {
            // Merge longer into shorter
            const src = kwMap.get(longer)!;
            const dst = kwMap.get(shorter)!;
            for (const vid of src.videos) {
              if (!dst.videoIds.has(vid.video_id)) {
                dst.videoIds.add(vid.video_id);
                dst.viewCount += (vid.view_count || 0);
                dst.engagement += (vid.like_count || 0) + (vid.comment_count || 0);
                dst.videos.push(vid);
              }
            }
            absorbed.add(longer);
          }
        }
      }

      // Filter: min 5 videos, sort by viewCount
      const validTopics = sortedKws
        .filter(kw => !absorbed.has(kw) && kwMap.get(kw)!.videoIds.size >= 5)
        .map(kw => ({ topic: kw, ...kwMap.get(kw)! }))
        .sort((a, b) => b.viewCount - a.viewCount);

      topicSummary.set(country, validTopics.length);
      console.log(`${country}: ${validTopics.length} topics with ≥5 videos`);

      // Delete existing youtube platform_trends for this country
      for (const period of periods) {
        const { error: delErr } = await supabase
          .from("platform_trends")
          .delete()
          .eq("platform", "youtube")
          .eq("country_code", country)
          .eq("period", period)
          .eq("fetch_date", today);
        if (delErr) console.error(`Delete error ${country}/p${period}:`, delErr.message);
      }

      // Insert for each period
      for (const period of periods) {
        const now = new Date();
        const cutoff = new Date(now.getTime() - period * 24 * 60 * 60 * 1000);

        const periodTopics = validTopics.map(t => {
          // Filter videos by publish date for this period
          const periodVideos = t.videos.filter(v => {
            if (!v.published_at) return true;
            return new Date(v.published_at) >= cutoff;
          });
          return { ...t, periodVideos };
        }).filter(t => t.periodVideos.length >= 5);

        const rows = periodTopics.slice(0, 200).map((t, idx) => {
          // Pick top 6 videos by view count for related_videos
          const topVids = t.periodVideos
            .sort((a: any, b: any) => (b.view_count || 0) - (a.view_count || 0))
            .slice(0, 6);

          const relatedVideos = topVids.map((v: any) => ({
            video_id: v.video_id,
            title: v.title,
            thumbnail_url: v.thumbnail_url || "",
            url: `https://www.youtube.com/watch?v=${v.video_id}`,
            channel_title: v.channel_title || "",
            channel_url: v.channel_title ? `https://www.youtube.com/@${v.channel_title.replace(/\s+/g, "")}` : "",
          }));

          const periodViewCount = t.periodVideos.reduce((s: number, v: any) => s + (v.view_count || 0), 0);
          const periodEngagement = t.periodVideos.reduce((s: number, v: any) => s + (v.like_count || 0) + (v.comment_count || 0), 0);

          // Determine category from most common category_id
          const catFreq: Record<string, number> = {};
          for (const v of t.periodVideos) {
            if (v.category_id) catFreq[v.category_id] = (catFreq[v.category_id] || 0) + 1;
          }
          const topCat = Object.entries(catFreq).sort((a, b) => b[1] - a[1])[0];
          const category = topCat ? (CATEGORY_MAP[topCat[0]] || topCat[0]) : null;

          return {
            platform: "youtube",
            country_code: country,
            topic: t.topic,
            category,
            rank: idx + 1,
            video_count: t.periodVideos.length,
            view_count: periodViewCount,
            engagement_count: periodEngagement,
            is_new: false,
            period,
            related_videos: relatedVideos,
            source_url: `https://www.youtube.com/results?search_query=${encodeURIComponent(t.topic)}`,
            fetch_date: today,
            fetched_at: new Date().toISOString(),
          };
        });

        // Batch insert
        for (let i = 0; i < rows.length; i += 25) {
          const batch = rows.slice(i, i + 25);
          const { error } = await supabase
            .from("platform_trends")
            .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });
          if (error) console.error(`P3 upsert error ${country}/p${period}:`, error.message);
        }

        console.log(`${country}/p${period}: ${rows.length} topics inserted`);
      }
    }

    const totalRaw = [...allRawVideos.values()].reduce((s, v) => s + v.length, 0);
    const totalAll = [...allVideos.values()].reduce((s, v) => s + v.length, 0);

    const finalSummary = {
      success: true,
      phase1: { videos_fetched: totalRaw, details: phase1Summary },
      phase2: { search_calls: phase2Calls, videos_enriched: phase2Videos },
      phase3: {
        total_unique_videos: totalAll,
        topics_per_country: Object.fromEntries(topicSummary),
      },
      quota_used: quotaUsed,
    };

    console.log("=== DONE ===", JSON.stringify(finalSummary, null, 2));

    return new Response(JSON.stringify(finalSummary), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("fetch-youtube-trends error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
