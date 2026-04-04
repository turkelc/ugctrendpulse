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

const RELEVANCE_LANG: Record<string, string> = { "US": "en", "TR": "tr" };

const EN_STOPWORDS = new Set("the,a,an,is,are,was,were,be,been,have,has,had,do,does,did,will,would,can,could,should,may,might,shall,must,to,of,in,on,at,for,with,by,from,up,about,into,through,and,or,but,if,then,so,as,that,this,these,those,it,its,i,you,he,she,we,they,my,your,his,her,our,their,vs,ft,feat,new,get,got,how,what,when,where,why,who,just,all,more,out,no,not,also,only,now,im,ive,dont,doesnt,didnt,wont,cant,isnt,arent,wasnt,werent,id,ill,thats,heres,whats,whos,lets,after,before,during,while,because,although,however,therefore,moreover,furthermore,meanwhile,instead,despite,without,within,between,among,around,against,along,across,behind,below,above,near,next,over,under,until,upon,whether,which,whose,whom,each,every,both,either,neither,few,many,much,several,some,any,enough,rather,quite,very,too,almost,already,still,yet,never,always,often,usually,sometimes,perhaps,maybe,probably,certainly,especially,particularly,generally,recently,finally,simply,clearly,quickly,slowly,easily,highly,truly,really,actually,basically,literally,obviously,subscribe,like,comment,share,follow,notification,bell,click,link,sponsor,ad,promo,code,discount,offer,deal,free,win,giveaway,contest,challenge,official,music,video,audio,live,stream,upload,watch,views,subscribers,followers,channel,playlist,episode,season,part,series,compilation,best,top,worst,most,least,first,last,ever,versus,react,reaction,review,unboxing,haul,trying,testing,hacks,tips,tricks,tutorial,diy,making,building,creating,complete,entire,whole,real,fake,true,false,right,wrong,great,amazing,awesome,incredible,insane,crazy,wild,epic,legendary,secret,hidden,rare,exclusive,day,week,month,year,time,today,yesterday,tomorrow,morning,night,evening,short,shorts,breaking,news,politics,viral,trending,fyp,gaming,gameplay,vlog,daily,life".split(","));

const TR_STOPWORDS = new Set("bir,bu,şu,o,ve,ile,de,da,ki,mi,mı,mu,mü,için,olan,gibi,kadar,daha,en,ne,nasıl,hangi,neden,ama,fakat,veya,ya,hem,ben,sen,biz,siz,onlar,benim,senin,onun,bizim,sizin,çok,hiç,az,tam,sadece,zaten,artık,hep,her,bazı,tüm,yani,şimdi,sonra,önce,bugün,dün,yarın,sabah,akşam,gece,hafta,ay,yıl,burada,orada,şurada,buraya,oraya,içinde,dışında,üstünde,altında,yanında,önünde,arkasında,kim,nerede,zaman,mısın,misin,musun,müsün,mıyım,miyim,tır,tir,tur,tür,dır,dir,dur,dür,abone,beğen,yorum,paylaş,bildirim,tıkla,sponsorlu,reklam,ücretsiz,kazan,yarışma,resmi,müzik,video,ses,canlı,yayın,yükle,izle,görüntüleme,takipçi,hayran,kanal,bölüm,sezon,kısım,seri,derleme,iyi,kötü,harika,muhteşem,inanılmaz,çılgın,gizli,nadir,özel,tepki,inceleme,deneme,ipucu,numara,yapmak,oluştur,shorts,short,haber,haberler,haberleri,son,dakika,gündem,keşfet,reels,tiktok,instagram,youtube,eğlence,komedi,komik,mizah,parodi,oyun,oyunlar,seyret,bak".split(","));

const ALL_STOPWORDS = new Set([...EN_STOPWORDS, ...TR_STOPWORDS]);

const URL_JUNK = new Set("https,http,www,com,org,net,youtube,youtu,watch,twitter,instagram,facebook,tiktok,twitch,discord,patreon,spotify,apple,amazon,google,linkedin,reddit,tumblr,snapchat,whatsapp,telegram,bit,goo,linktr,href,html,php,asp,jpg,png,gif,svg,mp4,mp3,wav,pdf,doc,utm,source,medium,campaign,ref,aff,merch,store,shop,bio,linkinbio,beacons,carrd".split(","));

// Post-normalization blacklist — applied AFTER keyword extraction
const TOPIC_BLACKLIST = new Set([
  "funny","comedy","edit","full","show","love","videos","dizi","yeni","türkiye",
  "shortvideo","ytshorts","youtubeshorts","moments","world","game","made","one",
  "don","home","fun","dance","movie","ranking","family","papa","mehndi","dizisi",
  "videolar","futbol","serial","hindi","dangal","newepisode","shorts","short",
  "video","music","song","new","like","subscribe","watch","best","top","good",
  "great","amazing","awesome","official","live","stream","clip","clips","reaction",
  "reactions","review","highlights","compilation","vlog","daily","trending","viral",
  "fyp","reels","tiktok","instagram","youtube","gaming","gameplay",
  "aaj","natak","shortsviral","shortsfeed","kpop","kpopdemon","kpopdemonhunters",
  "original","feed","story","moment","make","cute",
  "fragman","videoları","ronaldo","messi","türkçe","rumi","march","people","food",
  "foryou","pov","relatable","funniest","viralvideo","viralshorts","check","play",
  "find","down","laugh","phone","songs","games","animals","entertainment",
  "böyle","tanıtım","büyük","oldu","trend","eğlenceli","burak","liya","şey",
  "ilk","biker","dizileri","dog","humor","couple","bubble","memes",
  "test","var","con","normal","değil","scenes","status","little","pro",
  "use","them","see","sound","mom","latest","film","ice","cream",
  "trendingshorts","naya","car","iphone","çocuk","sahneleri","şaka",
  "mehmet","murat","dünya","araba","fragmanı","april","school","fruit",
  "twist","meme", "fail","team","baba","videosu","hack","pop","automobile","soccer",
"zeynep","ahmet","kaya","yapım","yapim","zeynep","berk","enes",
"burak","emre","ali","can","cem","ömer","omar","malik","nina",
"sara","anna","kate","jack","mike","john","jake","alex","sam",
"max","ben","tom","joe","bob","dan","kim","lee","ray","roy",
"soccer","football","cricket","baseball","hockey","tennis",
"auto","automobile","cars","vehicles","bikes","motors",
"hack","hacks","trick","tips","diy","how","tutorial",
"pop","rap","rnb","jazz","rock","metal","punk","folk",
"yapım","yapımı","yapımevi","videosu","videoları","bölümü",
  "facts","bro","speed","friends","ideas","media","used","idea",
"everyone","nin","gün","mart","adam","seek","nisan","beni",
"iran","asmr","usa","caught","jax","drama","history","animation",
"trump","america","world","global","nation","country","city",
"samsung","iphone","apple","android","phone","tech","device",
"kedi","köpek","sport","kız","final","efsane","olmak","maç",
"seek","samsung", "hilarious","scene","way","even","didn","won","part2","funnyvideo",
"police","creative","respect","drones","cats","emotional","satisfying",
"commentary","girlfriend","romantic","wedding","shortsvideo","şakalar",
"sahneler","duygusal","yorumları","turkish","tek","den","erkan",
"goal","art","yemek","şakalar",
  // Generic English verbs & noise
  "anlar","girl","ring","shot","boy","join","content","screen","other","try",
  "beat","here","aur","support","everything","old","shows","look","come","back",
  "take","give","keep","stay","move","turn","walk","run","call","tell",
  "ask","feel","seem","leave","bring","start","stop","open","close","change",
  "follow","lose","win","miss","break","hold","stand","fall","meet","sit",
  "rest","catch","drop","push","pull","pick","cut","set","put","let","say",
  "know","think","want","need","hate","hear","read","write","speak","talk",
  "learn","teach","study","work","eat","drink","sleep","wake","cry","smile",
  "sing","jump","drive","fly","swim","fight","build","buy","sell","pay",
  "send","receive","share","hide","help","hurt","kill","save","protect",
  "attack","defend","escape","enter","exit","arrive","pass","cross","climb",
  "rise","grow","shrink","expand","contract","spin","bend","stretch","lift",
  "carry","throw","hit","kick",
]);

// Latin (a-z, àáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿ) and Turkish (çğıöşüÇĞİÖŞÜ)
const LATIN_TURKISH_RE = /^[a-zA-ZàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞŸçğıöşüÇĞİÖŞÜ0-9]+$/;

function isLatinOrTurkish(word: string): boolean {
  return LATIN_TURKISH_RE.test(word);
}

function extractCleanTokens(text: string): string[] {
  const cleaned = text.replace(/https?:\/\/[^\s]+/g, " ").toLowerCase();
  return cleaned.split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
}

function isValidToken(t: string): boolean {
  return t.length >= 3 &&
    !/^\d+$/.test(t) &&
    !ALL_STOPWORDS.has(t) &&
    !URL_JUNK.has(t) &&
    !/^[a-z]{1,2}\d+/.test(t) &&
    isLatinOrTurkish(t);
}

function extractKeywords(text: string): string[] {
  return extractCleanTokens(text).filter(isValidToken);
}

/** Extract unigrams, bigrams, and trigrams from text */
function extractNgrams(text: string): string[] {
  const allTokens = extractCleanTokens(text);
  // Build valid token sequences, preserving order but marking invalid positions
  const valid: (string | null)[] = allTokens.map(t => isValidToken(t) ? t : null);
  
  const ngrams: string[] = [];
  
  for (let i = 0; i < valid.length; i++) {
    if (!valid[i]) continue;
    // Unigram
    ngrams.push(valid[i]!);
    // Bigram — both tokens must be valid and consecutive
if (i + 1 < valid.length && valid[i + 1] && valid[i] !== valid[i + 1]) {
  ngrams.push(`${valid[i]} ${valid[i + 1]}`);
      // Trigram
      if (i + 2 < valid.length && valid[i + 2]) {
        ngrams.push(`${valid[i]} ${valid[i + 1]} ${valid[i + 2]}`);
      }
    }
  }
  return ngrams;
}

function extractNgramsFromVideo(item: any, includeDescription = false): string[] {
  const parts: string[] = [];
  if (item.title) parts.push(item.title);
  if (item.tags && Array.isArray(item.tags)) parts.push(item.tags.join(" "));
  if (includeDescription && item.description) parts.push(item.description);
  return extractNgrams(parts.join(" "));
}

function extractKeywordsFromVideo(item: any, includeDescription = false): string[] {
  const parts: string[] = [];
  if (item.title) parts.push(item.title);
  if (item.tags && Array.isArray(item.tags)) parts.push(item.tags.join(" "));
  if (includeDescription && item.description) parts.push(item.description);
  return extractKeywords(parts.join(" "));
}

function normalizeForComparison(s: string): string {
  return s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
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

    let body: any = {};
    try { body = await req.json(); } catch {}
    const skipPhase1 = body.skipPhase1 === true;
    const skipPhase2 = body.skipPhase2 === true;

    // ═══════════════════════════════════════════
    // PHASE 1: mostPopular fetch
    // ═══════════════════════════════════════════
    const phase1Summary: any[] = [];

    if (!skipPhase1) {
      console.log("=== PHASE 1: mostPopular fetch ===");
      let quotaExhausted = false;

      for (const country of COUNTRIES) {
        if (quotaExhausted) break;
        for (const catId of CATEGORY_IDS) {
          if (quotaExhausted) break;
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
              quotaUsed++;
              if (!resp.ok) {
                const errText = await resp.text();
                if (resp.status === 403 && errText.includes("quota")) {
                  console.error("Quota exhausted in Phase 1, skipping to Phase 3");
                  quotaExhausted = true;
                } else {
                  console.error(`API error ${country}/${catName} p${page}: ${resp.status}`);
                }
                break;
              }
              const data = await resp.json();
              totalPages++;
              for (const item of (data.items || [])) {
                if (seenIds.has(item.id)) { duplicates++; }
                else { seenIds.add(item.id); items.push(item); }
              }
              nextPageToken = data.nextPageToken;
              if (!nextPageToken) break;
            } catch (e: any) {
              console.error(`Fetch error ${country}/${catName} p${page}:`, e?.message);
              break;
            }
          }

          if (items.length > 0) {
            console.log(`P1 ${country}/${catName}: ${totalPages}p, ${items.length} unique, ${duplicates} dupes`);

            const rawRows = items.map((item: any) => ({
              video_id: item.id,
              title: item.snippet?.title || "",
              description: item.snippet?.description || "",
              channel_title: item.snippet?.channelTitle || "",
              channel_id: item.snippet?.channelId || null,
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

            for (let i = 0; i < rawRows.length; i += 25) {
              const batch = rawRows.slice(i, i + 25);
              const { error } = await supabase
                .from("youtube_trends_raw")
                .upsert(batch, { onConflict: "video_id" });
              if (error) console.error(`Upsert error ${country}/${catName}:`, error.message);
            }
          }

          phase1Summary.push({ country_code: country, category: catName, pages: totalPages, unique: items.length, dupes: duplicates });
        }
      }
    } else {
      console.log("=== PHASE 1: SKIPPED ===");
    }

    // ═══════════════════════════════════════════
    // PHASE 2: Search enrichment
    // ═══════════════════════════════════════════
    let phase2Calls = 0;
    let phase2Videos = 0;

    if (!skipPhase2) {
      console.log(`=== PHASE 2: Keyword extraction + search (Phase 1 used ${quotaUsed} quota) ===`);

      // Dynamic quota: calculate budget ONCE before keyword extraction
      const remainingQuota = 9900 - quotaUsed;
      const maxSearchCalls = Math.floor(remainingQuota / 100);
      const perCountry = Math.floor(maxSearchCalls / COUNTRIES.length);
      const keywordLimit = Math.max(1, Math.min(perCountry, 49));
      console.log(`Dynamic quota: ${remainingQuota} remaining, ${maxSearchCalls} max searches, ${keywordLimit} keywords per country`);

      const topKeywords: Map<string, string[]> = new Map();

      for (const country of COUNTRIES) {
        const freq: Map<string, number> = new Map();
        let offset = 0;
        while (true) {
          const { data, error } = await supabase
            .from("youtube_trends_raw")
            .select("title, tags, description")
            .eq("country_code", country)
            .range(offset, offset + 999);
          if (error || !data || data.length === 0) break;
          for (const v of data) {
            const kws = extractNgramsFromVideo(v, false);
            const unique = new Set(kws);
            for (const kw of unique) freq.set(kw, (freq.get(kw) || 0) + 1);
          }
          offset += 1000;
          if (data.length < 1000) break;
        }

        const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, keywordLimit);
        topKeywords.set(country, sorted.map(([kw]) => kw));
        console.log(`${country} top keywords (${sorted.length}): ${sorted.slice(0, 10).map(([k, v]) => `${k}(${v})`).join(", ")}...`);
      }

      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      let quotaExhausted = false;

      for (const country of COUNTRIES) {
        if (quotaExhausted) break;
        const keywords = topKeywords.get(country) || [];
        const lang = RELEVANCE_LANG[country] || "en";
        for (const keyword of keywords) {
          if (quotaExhausted) break;

          const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(keyword)}&type=video&order=viewCount&publishedAfter=${encodeURIComponent(sevenDaysAgo)}&regionCode=${country}&relevanceLanguage=${lang}&maxResults=50&key=${YOUTUBE_API_KEY}`;

          try {
            const resp = await fetch(searchUrl);
            quotaUsed += 100;
            phase2Calls++;

            if (!resp.ok) {
              if (resp.status === 403) { quotaExhausted = true; console.error("Quota exhausted in Phase 2"); break; }
              continue;
            }

            const data = await resp.json();
            const videoIds = (data.items || []).map((item: any) => item.id?.videoId).filter(Boolean);
            if (videoIds.length === 0) continue;

            const detResp = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(",")}&key=${YOUTUBE_API_KEY}`);
            quotaUsed++;
            if (!detResp.ok) continue;
            const detData = await detResp.json();

            const enrichedRows = (detData.items || []).map((item: any) => ({
              video_id: item.id,
              title: item.snippet?.title || "",
              description: item.snippet?.description || "",
              channel_title: item.snippet?.channelTitle || "",
              channel_id: item.snippet?.channelId || null,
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
              if (error) console.error(`Enriched upsert error:`, error.message);
              phase2Videos += enrichedRows.length;
            }
          } catch (e: any) {
            console.error(`Search error ${country}/${keyword}:`, e?.message);
          }
        }
      }

      console.log(`Phase 2 done: ${phase2Calls} search calls, ${phase2Videos} videos enriched`);
    } else {
      console.log("=== PHASE 2: SKIPPED ===");
    }

    // ═══════════════════════════════════════════
    // PHASE 3: Aggregate into platform_trends
    // ═══════════════════════════════════════════
    console.log("=== PHASE 3: Aggregation ===");

    const LITE_COLS = "video_id, title, tags, view_count, like_count, comment_count, thumbnail_url, channel_title, channel_id, category_id, published_at";
    const allVideos: Map<string, any[]> = new Map();
    for (const country of COUNTRIES) {
      const dedupMap = new Map<string, any>();

      for (const table of ["youtube_trends_raw", "youtube_trends_enriched"] as const) {
        let offset = 0;
        while (true) {
          const { data, error } = await supabase
            .from(table)
            .select(LITE_COLS)
            .eq("country_code", country)
            .range(offset, offset + 999);
          if (error) { console.error(`${table} fetch error:`, error.message); break; }
          if (!data || data.length === 0) break;
          for (const v of data) { if (!dedupMap.has(v.video_id)) dedupMap.set(v.video_id, v); }
          offset += 1000;
          if (data.length < 1000) break;
        }
      }

      allVideos.set(country, [...dedupMap.values()]);
      console.log(`${country}: ${dedupMap.size} unique videos for aggregation`);
    }

    const periods = [7, 14, 30];
    const topicSummary: Map<string, number> = new Map();
    const filterStats: Map<string, any> = new Map();

    for (const country of COUNTRIES) {
      const videos = allVideos.get(country)!;
      const kwCount: Map<string, number> = new Map();
      const kwViews: Map<string, number> = new Map();
      const kwEngagement: Map<string, number> = new Map();
      const kwChannels: Map<string, Set<string>> = new Map(); // unique channels per keyword
      const kwVideos: Map<string, {id:string,title:string,thumb:string,ch:string,chId:string,cat:string,pub:string|null,vc:number}[]> = new Map();

      for (const v of videos) {
        const ngrams = extractNgramsFromVideo(v);
        const unique = new Set(ngrams);
        const ch = v.channel_title || "";
        const chId = v.channel_id || "";
        const lite = {id:v.video_id, title:v.title, thumb:v.thumbnail_url||"", ch, chId, cat:v.category_id||"", pub:v.published_at, vc:v.view_count||0};
        const eng = (v.like_count||0) + (v.comment_count||0);
        for (const kw of unique) {
          kwCount.set(kw, (kwCount.get(kw)||0) + 1);
          kwViews.set(kw, (kwViews.get(kw)||0) + (v.view_count||0));
          kwEngagement.set(kw, (kwEngagement.get(kw)||0) + eng);
          if (!kwChannels.has(kw)) kwChannels.set(kw, new Set());
          // Prefer channel_id for uniqueness, fall back to channel_title
          const channelKey = chId || ch.toLowerCase();
          if (channelKey) kwChannels.get(kw)!.add(channelKey);
          if (!kwVideos.has(kw)) kwVideos.set(kw, []);
          const arr = kwVideos.get(kw)!;
          if (arr.length < 10) arr.push(lite);
        }
      }

      // Subsumption: prefer longer n-grams over shorter ones
      // If "harry potter" has count >= 60% of "harry", remove "harry"
      const multiWordTopics = [...kwCount.keys()].filter(k => k.includes(" "));
      const subsumed = new Set<string>();
      for (const longer of multiWordTopics) {
        const longerCount = kwCount.get(longer) || 0;
        if (longerCount < 5) continue;
        const words = longer.split(" ");
        for (const word of words) {
          const wordCount = kwCount.get(word) || 0;
          if (wordCount > 0 && longerCount >= wordCount * 0.4) {
            subsumed.add(word);
          }
        }
      }
      // Also subsume bigrams into trigrams
      for (const longer of multiWordTopics) {
        const parts = longer.split(" ");
        if (parts.length !== 3) continue;
        const longerCount = kwCount.get(longer) || 0;
        if (longerCount < 5) continue;
        const bi1 = `${parts[0]} ${parts[1]}`;
        const bi2 = `${parts[1]} ${parts[2]}`;
        for (const bi of [bi1, bi2]) {
          const biCount = kwCount.get(bi) || 0;
          if (biCount > 0 && longerCount >= biCount * 0.4) {
            subsumed.add(bi);
          }
        }
      }
      console.log(`${country}: ${subsumed.size} topics subsumed by longer n-grams`);

      // Apply filters
      let blacklisted = 0, channelBias = 0, channelName = 0;

      const filteredKws = [...kwCount.entries()]
        .filter(([kw, count]) => {
          // Min 5 videos
          if (count < 5) return false;

          // Subsumed by longer n-gram
          if (subsumed.has(kw)) return false;

          // Blacklist filter — check each word in multi-word topics too
          const words = kw.split(" ");
          if (words.some(w => TOPIC_BLACKLIST.has(w))) { blacklisted++; return false; }

          // Channel bias: must have >= 2 unique channels
          const channels = kwChannels.get(kw);
          if (!channels || channels.size < 3) { channelBias++; return false; }

          // Channel name filter: if topic matches any channel name in its videos
          const normKw = normalizeForComparison(kw);
          const vids = kwVideos.get(kw) || [];
          const isChannelName = vids.some(v => {
            const normCh = normalizeForComparison(v.ch);
            return normCh.length > 0 && (normCh === normKw || normCh.includes(normKw) || normKw.includes(normCh));
          });
          if (isChannelName) { channelName++; return false; }

          return true;
        })
        .sort((a, b) => (kwViews.get(b[0])||0) - (kwViews.get(a[0])||0));

      filterStats.set(country, { blacklisted, channelBias, channelName });
      console.log(`${country} filters: ${blacklisted} blacklisted, ${channelBias} channel-bias, ${channelName} channel-name`);

      // Delete ALL existing youtube platform_trends for this country
      for (const period of periods) {
        const { error: delErr } = await supabase
          .from("platform_trends")
          .delete()
          .eq("platform", "youtube")
          .eq("country_code", country)
          .eq("period", period);
        if (delErr) console.error(`Delete error ${country}/p${period}:`, delErr.message);
      }

      // Insert for each period
      for (const period of periods) {
        let topicsForPeriod = filteredKws.slice(0, 200);

        // Evergreen filter for period=7: exclude topics that existed in older fetch_dates
        if (period === 7) {
          const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
          // Check which topics from period=14 existed before 7 days ago
          const { data: oldTopics } = await supabase
            .from("platform_trends")
            .select("topic")
            .eq("platform", "youtube")
            .eq("country_code", country)
            .eq("period", 14)
            .lt("fetch_date", sevenDaysAgo);

          if (oldTopics && oldTopics.length > 0) {
            const evergreenSet = new Set(oldTopics.map(t => t.topic));
            const beforeCount = topicsForPeriod.length;
            topicsForPeriod = topicsForPeriod.filter(([kw]) => !evergreenSet.has(kw));
            console.log(`${country}/p7 evergreen filter: removed ${beforeCount - topicsForPeriod.length} topics`);
          }
        }

        topicSummary.set(`${country}/p${period}`, topicsForPeriod.length);

        // Category diversity: max 3 topics per category in top 10
        const catCount: Record<string, number> = {};
        const diversified: typeof topicsForPeriod = [];
        const deferred: typeof topicsForPeriod = [];
        for (const entry of topicsForPeriod) {
          const vids = kwVideos.get(entry[0]) || [];
          const catFreqTmp: Record<string, number> = {};
          for (const v of vids) { if (v.cat) catFreqTmp[v.cat] = (catFreqTmp[v.cat] || 0) + 1; }
          const topCatEntry = Object.entries(catFreqTmp).sort((a, b) => b[1] - a[1])[0];
          const cat = topCatEntry ? (CATEGORY_MAP[topCatEntry[0]] || topCatEntry[0]) : "General";
          if (diversified.length < 10) {
            if ((catCount[cat] || 0) >= 3) {
              deferred.push(entry);
            } else {
              catCount[cat] = (catCount[cat] || 0) + 1;
              diversified.push(entry);
            }
          } else {
            diversified.push(entry);
          }
        }
        // Insert deferred items after position 10
        const finalTopics = [...diversified, ...deferred];

        const rows = finalTopics.map(([kw, count], idx) => {
          const vids = kwVideos.get(kw) || [];
          // Channel diversity: max 2 videos per channel, sorted by views desc
          const sorted = vids.sort((a, b) => b.vc - a.vc);
          const chCounts: Record<string, number> = {};
          const topVids: typeof sorted = [];
          for (const v of sorted) {
            const key = v.chId || v.ch.toLowerCase();
            if ((chCounts[key] || 0) >= 2) continue;
            chCounts[key] = (chCounts[key] || 0) + 1;
            topVids.push(v);
            if (topVids.length >= 6) break;
          }

          const relatedVideos = topVids.map(v => ({
            video_id: v.id, title: v.title, thumbnail_url: v.thumb,
            url: `https://www.youtube.com/watch?v=${v.id}`,
            channel_title: v.ch,
            channel_id: v.chId || null,
            channel_url: v.chId ? `https://www.youtube.com/channel/${v.chId}` : (v.ch ? `https://www.youtube.com/@${v.ch.replace(/\s+/g, "")}` : ""),
          }));

          const catFreq: Record<string, number> = {};
          for (const v of vids) { if (v.cat) catFreq[v.cat] = (catFreq[v.cat] || 0) + 1; }
          const topCat = Object.entries(catFreq).sort((a, b) => b[1] - a[1])[0];
          const category = topCat ? (CATEGORY_MAP[topCat[0]] || topCat[0]) : "General";

          return {
            platform: "youtube", country_code: country, topic: kw, category,
            rank: idx + 1, video_count: count,
            view_count: kwViews.get(kw) || 0,
            engagement_count: kwEngagement.get(kw) || 0,
            is_new: false, period, related_videos: relatedVideos,
            source_url: `https://www.youtube.com/results?search_query=${encodeURIComponent(kw)}`,
            fetch_date: today, fetched_at: new Date().toISOString(),
          };
        });

        for (let i = 0; i < rows.length; i += 25) {
          const batch = rows.slice(i, i + 25);
          const { error } = await supabase.from("platform_trends").insert(batch);
          if (error) console.error(`P3 insert error ${country}/p${period}:`, error.message);
        }
        console.log(`${country}/p${period}: ${rows.length} topics inserted`);
      }
    }

    const totalAll = [...allVideos.values()].reduce((s, v) => s + v.length, 0);

    const finalSummary = {
      success: true,
      phase1: skipPhase1 ? "skipped" : { details: phase1Summary },
      phase2: skipPhase2 ? "skipped" : { search_calls: phase2Calls, videos_enriched: phase2Videos },
      phase3: {
        total_unique_videos: totalAll,
        topics_per_country: Object.fromEntries(topicSummary),
        filter_stats: Object.fromEntries(filterStats),
      },
      quota_used: quotaUsed,
    };

    console.log("=== DONE ===", JSON.stringify(finalSummary));

    return new Response(JSON.stringify(finalSummary), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("fetch-youtube-trends error:", err);
    return new Response(JSON.stringify({ error: (err as any)?.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
