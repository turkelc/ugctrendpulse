import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { cleanTopicName } from "../_shared/topic-name.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CATEGORY_MAP: Record<string, string> = {
  // Food & Beverage
  food: "Food & Beverage", foodie: "Food & Beverage", recipe: "Food & Beverage", cooking: "Food & Beverage",
  baking: "Food & Beverage", healthyfood: "Food & Beverage", vegan: "Food & Beverage",
  foodphotography: "Food & Beverage", homecooking: "Food & Beverage", foodtok: "Food & Beverage",
  yummy: "Food & Beverage", restaurant: "Food & Beverage", cafe: "Food & Beverage", coffee: "Food & Beverage",
  datespot: "Food & Beverage", yemek: "Food & Beverage", yemektarifleri: "Food & Beverage",
  tarif: "Food & Beverage", kahve: "Food & Beverage", kahvalti: "Food & Beverage", tatli: "Food & Beverage",
  nepisirsem: "Food & Beverage", vejetaryen: "Food & Beverage", sagliklibeslenme: "Food & Beverage",
  // Apparel & Accessories
  fashion: "Apparel & Accessories", ootd: "Apparel & Accessories", outfit: "Apparel & Accessories",
  streetwear: "Apparel & Accessories", style: "Apparel & Accessories", lookbook: "Apparel & Accessories",
  sneakers: "Apparel & Accessories", accessories: "Apparel & Accessories", menswear: "Apparel & Accessories",
  womenswear: "Apparel & Accessories", outfitinspo: "Apparel & Accessories", moda: "Apparel & Accessories",
  kombin: "Apparel & Accessories", sokakmodasi: "Apparel & Accessories", sporayakkabi: "Apparel & Accessories",
  stil: "Apparel & Accessories", tarz: "Apparel & Accessories", giyim: "Apparel & Accessories",
  aksesuar: "Apparel & Accessories", hazirlan: "Apparel & Accessories", kadinmodasi: "Apparel & Accessories",
  gununkombini: "Apparel & Accessories", stilonerisi: "Apparel & Accessories",
  // Beauty & Personal Care
  skincare: "Beauty & Personal Care", makeup: "Beauty & Personal Care", beauty: "Beauty & Personal Care",
  skincareroutine: "Beauty & Personal Care", glowup: "Beauty & Personal Care", selfcare: "Beauty & Personal Care",
  nailart: "Beauty & Personal Care", hairstyle: "Beauty & Personal Care", grwm: "Beauty & Personal Care",
  cosmetics: "Beauty & Personal Care", ciltbakimi: "Beauty & Personal Care", makyaj: "Beauty & Personal Care",
  guzellik: "Beauty & Personal Care", oje: "Beauty & Personal Care", manikur: "Beauty & Personal Care",
  sacbakimi: "Beauty & Personal Care", kozmetik: "Beauty & Personal Care", sacmodeli: "Beauty & Personal Care",
  bakim: "Beauty & Personal Care",
  // Pets & Animals
  pets: "Pets & Animals", dogsofinstagram: "Pets & Animals", catsofinstagram: "Pets & Animals",
  puppy: "Pets & Animals", kitten: "Pets & Animals", doglife: "Pets & Animals", catlife: "Pets & Animals",
  petcare: "Pets & Animals", wildlife: "Pets & Animals", animals: "Pets & Animals", dogs: "Pets & Animals",
  cats: "Pets & Animals", kopek: "Pets & Animals", kedi: "Pets & Animals", evcilhayvan: "Pets & Animals",
  yavrukopek: "Pets & Animals", yavrukedi: "Pets & Animals", hayvansevgisi: "Pets & Animals",
  patidostu: "Pets & Animals",
  // Gaming
  gaming: "Gaming", roblox: "Gaming", minecraft: "Gaming", valorant: "Gaming", fortnite: "Gaming",
  playstation: "Gaming", xbox: "Gaming", gta: "Gaming", pokemon: "Gaming", esports: "Gaming",
  streamer: "Gaming", videogames: "Gaming", gameplay: "Gaming", oyun: "Gaming", mobiloyun: "Gaming",
  valorantturkish: "Gaming", yayinci: "Gaming", konsol: "Gaming",
  // Entertainment
  celebrity: "Entertainment", popculture: "Entertainment", netflix: "Entertainment", tvshow: "Entertainment",
  series: "Entertainment", movies: "Entertainment", trailer: "Entertainment", reaction: "Entertainment",
  fandom: "Entertainment", drama: "Entertainment", streaming: "Entertainment", watchlist: "Entertainment",
  turkdizileri: "Entertainment", turkdizi: "Entertainment", dizi: "Entertainment", film: "Entertainment",
  filmonerisi: "Entertainment", dizionerisi: "Entertainment", kanald: "Entertainment", nowtv: "Entertainment",
  magazin: "Entertainment", tiyatro: "Entertainment", sinema: "Entertainment", oyuncu: "Entertainment",
  // Music
  newmusic: "Music", music: "Music", pop: "Music", rnb: "Music", edm: "Music", rap: "Music",
  spotify: "Music", song: "Music", livemusic: "Music", beats: "Music", artist: "Music", concert: "Music",
  turkcemuzik: "Music", muzik: "Music", sarki: "Music", turkcerap: "Music", canlimuzik: "Music",
  konser: "Music", sanatci: "Music", sarkici: "Music", yenisarki: "Music",
  // Travel & Events
  travel: "Travel & Events", wanderlust: "Travel & Events", explore: "Travel & Events",
  adventure: "Travel & Events", vacation: "Travel & Events", travelphotography: "Travel & Events",
  backpacking: "Travel & Events", cityguide: "Travel & Events", roadtrip: "Travel & Events",
  hiddengems: "Travel & Events", holiday: "Travel & Events", tourist: "Travel & Events", trip: "Travel & Events",
  seyahat: "Travel & Events", gezi: "Travel & Events", tatil: "Travel & Events", gezgin: "Travel & Events",
  gezilecekyerler: "Travel & Events", gezirehberi: "Travel & Events", rotalar: "Travel & Events",
  yolculuk: "Travel & Events", tur: "Travel & Events", doga: "Travel & Events",
  // Sports
  sports: "Sports", football: "Sports", basketball: "Sports", soccer: "Sports", nba: "Sports",
  fitness: "Sports", running: "Sports", gym: "Sports", workout: "Sports", athlete: "Sports",
  gymmotivation: "Sports", weightloss: "Sports", spor: "Sports", futbolcu: "Sports", superlig: "Sports",
  basketbol: "Sports", motivasyon: "Sports", kosu: "Sports", antrenman: "Sports", sporsalonu: "Sports",
  sporcu: "Sports", zayiflama: "Sports", diyet: "Sports", saglikliyasam: "Sports", vucutgelistirme: "Sports",
  // Autos & Vehicles
  cars: "Autos & Vehicles", supercars: "Autos & Vehicles", automotive: "Autos & Vehicles",
  driving: "Autos & Vehicles", motorcycle: "Autos & Vehicles", racing: "Autos & Vehicles",
  carreview: "Autos & Vehicles", electriccar: "Autos & Vehicles", drift: "Autos & Vehicles",
  trucks: "Autos & Vehicles", araba: "Autos & Vehicles", otomobil: "Autos & Vehicles",
  motorsiklet: "Autos & Vehicles", surucu: "Autos & Vehicles", modifiye: "Autos & Vehicles",
  elektrikliaraba: "Autos & Vehicles", kamyon: "Autos & Vehicles", trafik: "Autos & Vehicles",
  // Education
  study: "Education", lifehacks: "Education", didyouknow: "Education", history: "Education",
  tips: "Education", language: "Education", studytok: "Education", learnontiktok: "Education",
  school: "Education", schooltok: "Education", egitim: "Education", ogrenci: "Education",
  ders: "Education", bilgi: "Education", tarih: "Education", okul: "Education", universite: "Education",
  sinav: "Education", kutuphane: "Education", college: "Education",
  // How-to & Style
  diy: "How-to & Style", tutorial: "How-to & Style", howto: "How-to & Style",
  homedesign: "How-to & Style", interiordesign: "How-to & Style", crafts: "How-to & Style",
  homemade: "How-to & Style", satisfying: "How-to & Style", kendinyap: "How-to & Style",
  elisi: "How-to & Style", evdekorasyon: "How-to & Style", pratik: "How-to & Style",
  dekorasyon: "How-to & Style", tasarim: "How-to & Style", pratikbilgiler: "How-to & Style",
  // People & Blogs
  vlog: "People & Blogs", dayinmylife: "People & Blogs", storytime: "People & Blogs",
  aesthetic: "People & Blogs", family: "People & Blogs",
  motivation: "People & Blogs", mindset: "People & Blogs", selflove: "People & Blogs",
  inspiration: "People & Blogs", contentcreator: "People & Blogs", influencer: "People & Blogs",
  lifeupdate: "People & Blogs", gunluk: "People & Blogs", yasam: "People & Blogs", ilham: "People & Blogs",
  aile: "People & Blogs", hikaye: "People & Blogs",
  // Science & Technology
  science: "Science & Technology", tech: "Science & Technology", ai: "Science & Technology",
  space: "Science & Technology", innovation: "Science & Technology", gadgets: "Science & Technology",
  coding: "Science & Technology", programming: "Science & Technology", robotics: "Science & Technology",
  future: "Science & Technology", startup: "Science & Technology", engineering: "Science & Technology",
  data: "Science & Technology", teknoloji: "Science & Technology", yapayzeka: "Science & Technology",
  yazilim: "Science & Technology", bilisim: "Science & Technology", bilim: "Science & Technology",
  uzay: "Science & Technology", inovasyon: "Science & Technology", girisim: "Science & Technology",
  robot: "Science & Technology", kodlama: "Science & Technology",
  // Advertisement
  ad: "Advertisement", ads: "Advertisement", notanad: "Advertisement", noad: "Advertisement",
  partnership: "Advertisement", reklam: "Advertisement", reklamdegil: "Advertisement",
  isbirligi: "Advertisement", sponsorlu: "Advertisement", tanitim: "Advertisement",
};

const TR_HASHTAGS = new Set([
  "moda","kombin","sokakmodasi","sporayakkabi","stil","tarz","giyim","aksesuar","hazirlan","kadinmodasi","gununkombini","stilonerisi",
  "ciltbakimi","makyaj","guzellik","oje","manikur","sacbakimi","kozmetik","sacmodeli","bakim",
  "kopek","kedi","evcilhayvan","yavrukopek","yavrukedi","hayvansevgisi","patidostu",
  "oyun","mobiloyun","valorantturkish","yayinci","konsol",
  "turkdizileri","turkdizi","dizi","film","filmonerisi","dizionerisi","kanald","nowtv","magazin","tiyatro","sinema","oyuncu",
  "yemek","yemektarifleri","tarif","kahve","kahvalti","tatli","nepisirsem","vejetaryen","sagliklibeslenme",
  "turkcemuzik","muzik","sarki","turkcerap","canlimuzik","konser","sanatci","sarkici","yenisarki",
  "seyahat","gezi","tatil","gezgin","gezilecekyerler","gezirehberi","rotalar","yolculuk","tur","doga",
  "spor","futbolcu","superlig","basketbol","motivasyon","kosu","antrenman","sporsalonu","sporcu","zayiflama","diyet","saglikliyasam","vucutgelistirme",
  "araba","otomobil","motorsiklet","surucu","modifiye","elektrikliaraba","kamyon","trafik",
  "egitim","ogrenci","ders","bilgi","tarih","okul","universite","sinav","kutuphane",
  "kendinyap","elisi","evdekorasyon","pratik","dekorasyon","tasarim","pratikbilgiler",
  "gunluk","yasam","ilham","aile","hikaye",
  "teknoloji","yapayzeka","yazilim","bilisim","bilim","uzay","inovasyon","girisim","robot","kodlama",
  "reklam","reklamdegil","isbirligi","sponsorlu","tanitim",
]);

function mapCategory(topic: string | null): string | null {
  if (!topic) return null;
  return CATEGORY_MAP[topic.toLowerCase()] || null;
}

function mapCountry(topic: string | null): string {
  if (!topic) return "US";
  return TR_HASHTAGS.has(topic.toLowerCase()) ? "TR" : "US";
}

function parseViewCountFromCaption(caption: string): number {
  // Pattern: username username VIEW_COUNT rest...
  const match = caption.match(/^\S+\s+\S+\s+([\d.,]+)\s*(mil|mn|m|k|b)?\s/i);
  if (!match) return 0;
  const suffix = (match[2] || "").toLowerCase();
  const raw = match[1];
  if (suffix) {
    // Has unit suffix — treat dots/commas as decimal separator
    const num = parseFloat(raw.replace(/,/g, "."));
    if (isNaN(num)) return 0;
    if (suffix === "m" || suffix === "mil" || suffix === "mn") return Math.round(num * 1_000_000);
    if (suffix === "k") return Math.round(num * 1_000);
    if (suffix === "b") return Math.round(num * 1_000_000_000);
  }
  // No suffix — commas are thousand separators, remove them and parse as integer
  const num = parseFloat(raw.replace(/,/g, ""));
  if (isNaN(num)) return 0;
  return Math.round(num);
}

function extractHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/#[\w\u00C0-\u024F\u0400-\u04FF]+/g);
  return matches ? [...new Set(matches.map((h) => cleanTopicName(h.toLowerCase())).filter(Boolean))] : [];
}

function cleanCaption(text: string): string {
  if (!text) return "";
  // Remove the "username username VIEW_COUNT" prefix
  const cleaned = text.replace(/^\S+\s+\S+\s+[\d.,]+\s*(?:mil|mn|m|k|b)?\s*/i, "");
  return cleaned
    .replace(/#[\w\u00C0-\u024F\u0400-\u04FF]+/g, "")
    .replace(/@[\w.]+/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractHashtagTopic(inputUrl: string): string | null {
  if (!inputUrl) return null;
  const segments = inputUrl.replace(/\/+$/, "").split("/");
  const last = segments[segments.length - 1];
  return cleanTopicName(last.toLowerCase()) || null;
}

function normalizePostUrl(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/\/reels?\/([A-Za-z0-9_-]+)/);
  if (match) return `https://www.instagram.com/reel/${match[1]}/`;
  return url;
}

function extractReelId(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/\/(?:reels?|p)\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}

async function uploadThumbnail(
  supabase: ReturnType<typeof createClient>,
  imageUrl: string,
  reelId: string,
  supabaseUrl: string,
): Promise<string | null> {
  try {
    const res = await fetch(imageUrl, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.warn(`Fetch thumb failed ${reelId}: ${res.status}`);
      return null;
    }
    const contentType = res.headers.get("content-type") || "image/jpeg";
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength === 0) return null;

    const path = `instagram/${reelId}.jpg`;
    const { error } = await supabase.storage
      .from("thumbnails1")
      .upload(path, bytes, { contentType, upsert: true, cacheControl: "31536000" });
    if (error) {
      console.warn(`Upload failed ${reelId}: ${error.message}`);
      return null;
    }
    return `${supabaseUrl}/storage/v1/object/public/thumbnails1/${path}`;
  } catch (e) {
    console.warn(`Thumb error ${reelId}:`, e instanceof Error ? e.message : e);
    return null;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const payload = await req.json();
    console.log("Raw payload:", JSON.stringify(payload).slice(0, 5000));

    const hashtagGroups = Array.isArray(payload) ? payload : [payload];
    const rows: Record<string, unknown>[] = [];

    for (const group of hashtagGroups) {
      const posts = group.posts || [];
      const hashtagTopic = extractHashtagTopic(group.input?.url || "") ||
                           (group.hashtag ? cleanTopicName(group.hashtag.toLowerCase()) || null : null);
      const category = mapCategory(hashtagTopic);
      const country = mapCountry(hashtagTopic);

      console.log(`Group "${group.hashtag}": ${posts.length} posts, topic=${hashtagTopic}, category=${category}, country=${country}`);

      for (const post of posts) {
        const caption = (post.caption as string) || "";
        const username = (post.username as string) || null;
        const postUrl = normalizePostUrl((post.post_url as string) || null);
        let imageUrl = (post.image_url as string) || null;
        // Prefer webhook payload's view_count; fall back to caption parse.
        // Bright Data sends view_count as a small float in millions (e.g. 2.2 = 2.2M),
        // so scale up when the value looks like a millions-shorthand (< 1000).
        const rawViewCount = post.view_count != null ? Number(post.view_count) : 0;
        const normalizedRaw = rawViewCount > 0 && rawViewCount < 1000
          ? Math.round(rawViewCount * 1_000_000)
          : Math.round(rawViewCount);
        const viewCount = normalizedRaw > 0 ? normalizedRaw : parseViewCountFromCaption(caption);
        const hashtags = extractHashtags(caption);

        if (imageUrl) {
          const reelId = extractReelId(postUrl);
          if (reelId) {
            const stored = await uploadThumbnail(supabase, imageUrl, reelId, supabaseUrl);
            if (stored) imageUrl = stored;
          }
        }

        rows.push({
          platform: "instagram",
          username,
          view_count: viewCount,
          hashtags: hashtags.length > 0 ? hashtags : null,
          clean_caption: cleanCaption(caption),
          post_url: postUrl,
          image_url: imageUrl,
          hashtag_topic: hashtagTopic,
          category,
          country,
          scraped_at: new Date().toISOString(),
        });
      }
    }

    console.log(`Total rows: ${rows.length}`);
    if (rows.length > 0) console.log("Sample:", JSON.stringify(rows[0]));

    let inserted = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i += 50) {
      const batch = rows.slice(i, i + 50);
      const { error } = await supabase.from("instagram_reels").upsert(batch, { onConflict: "post_url,hashtag_topic" });
      if (error) {
        console.error(`Batch ${i} error:`, error.message);
        errors.push(`Batch ${i}: ${error.message}`);
      } else {
        inserted += batch.length;
      }
    }

    console.log(`Inserted ${inserted}/${rows.length}`);

    return new Response(
      JSON.stringify({ success: true, inserted, total: rows.length, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Fatal error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
