import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { computeRelatedTags, extractHashtags, normalizePhraseTag, tagKey } from "../_shared/related-tags.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COUNTRIES = ["TR", "US"];

const CATEGORY_MAP: Record<string, string> = {
  "1": "Film & Animation", "2": "Autos & Vehicles", "10": "Music",
  "15": "Pets & Animals", "17": "Sports", "19": "Travel & Events",
  "20": "Gaming", "22": "People & Blogs", "23": "Comedy",
  "24": "Entertainment", "25": "News & Politics", "26": "How-to & Style",
  "27": "Education", "28": "Science & Technology",
};

const EN_STOPWORDS = new Set("the,a,an,is,are,was,were,be,been,have,has,had,do,does,did,will,would,can,could,should,may,might,shall,must,to,of,in,on,at,for,with,by,from,up,about,into,through,and,or,but,if,then,so,as,that,this,these,those,it,its,i,you,he,she,we,they,my,your,his,her,our,their,vs,ft,feat,new,get,got,how,what,when,where,why,who,just,all,more,out,no,not,also,only,now,im,ive,dont,doesnt,didnt,wont,cant,isnt,arent,wasnt,werent,id,ill,thats,heres,whats,whos,lets,after,before,during,while,because,although,however,therefore,moreover,furthermore,meanwhile,instead,despite,without,within,between,among,around,against,along,across,behind,below,above,near,next,over,under,until,upon,whether,which,whose,whom,each,every,both,either,neither,few,many,much,several,some,any,enough,rather,quite,very,too,almost,already,still,yet,never,always,often,usually,sometimes,perhaps,maybe,probably,certainly,especially,particularly,generally,recently,finally,simply,clearly,quickly,slowly,easily,highly,truly,really,actually,basically,literally,obviously,subscribe,like,comment,share,follow,notification,bell,click,link,sponsor,ad,promo,code,discount,offer,deal,free,win,giveaway,contest,challenge,official,music,video,audio,live,stream,upload,watch,views,subscribers,followers,channel,playlist,episode,season,part,series,compilation,best,top,worst,most,least,first,last,ever,versus,react,reaction,review,unboxing,haul,trying,testing,hacks,tips,tricks,tutorial,diy,making,building,creating,complete,entire,whole,real,fake,true,false,right,wrong,great,amazing,awesome,incredible,insane,crazy,wild,epic,legendary,secret,hidden,rare,exclusive,day,week,month,year,time,today,yesterday,tomorrow,morning,night,evening,short,shorts,breaking,news,politics,viral,trending,fyp,gaming,gameplay,vlog,daily,life".split(","));

const TR_STOPWORDS = new Set("bir,bu,şu,o,ve,ile,de,da,ki,mi,mı,mu,mü,için,olan,gibi,kadar,daha,en,ne,nasıl,hangi,neden,ama,fakat,veya,ya,hem,ben,sen,biz,siz,onlar,benim,senin,onun,bizim,sizin,çok,hiç,az,tam,sadece,zaten,artık,hep,her,bazı,tüm,yani,şimdi,sonra,önce,bugün,dün,yarın,sabah,akşam,gece,hafta,ay,yıl,burada,orada,şurada,buraya,oraya,içinde,dışında,üstünde,altında,yanında,önünde,arkasında,kim,nerede,zaman,mısın,misin,musun,müsün,mıyım,miyim,tır,tir,tur,tür,dır,dir,dur,dür,abone,beğen,yorum,paylaş,bildirim,tıkla,sponsorlu,reklam,ücretsiz,kazan,yarışma,resmi,müzik,video,ses,canlı,yayın,yükle,izle,görüntüleme,takipçi,hayran,kanal,bölüm,sezon,kısım,seri,derleme,iyi,kötü,harika,muhteşem,inanılmaz,çılgın,gizli,nadir,özel,tepki,inceleme,deneme,ipucu,numara,yapmak,oluştur,shorts,short,haber,haberler,haberleri,son,dakika,gündem,keşfet,reels,tiktok,instagram,youtube,eğlence,komedi,komik,mizah,parodi,oyun,oyunlar,seyret,bak,işte,kardeş,çünkü,oldu,olur,oluyor,değil,bile,var,yok,niye,böyle,şöyle,öyle,diğer,peki,yoksa,oysa,ancak,lakin,madem,hatta,üstelik,ayrıca,mesela,aslında,belki,gerçekten,tabii,evet,hayır,tamam,lütfen,acaba,galiba,sanki,nasılsa,neyse,zira,üzere,dolayı,rağmen,itibaren,beri,kaç,hangisi,nereye,nereden,neresi,kimse,hiçbir,birşey,herşey,hiçbirşey".split(","));

const ALL_STOPWORDS = new Set([...EN_STOPWORDS, ...TR_STOPWORDS]);

const URL_JUNK = new Set("https,http,www,com,org,net,youtube,youtu,watch,twitter,instagram,facebook,tiktok,twitch,discord,patreon,spotify,apple,amazon,google,linkedin,reddit,tumblr,snapchat,whatsapp,telegram,bit,goo,linktr,href,html,php,asp,jpg,png,gif,svg,mp4,mp3,wav,pdf,doc,utm,source,medium,campaign,ref,aff,merch,store,shop,bio,linkinbio,beacons,carrd".split(","));

const HARD_BLACKLIST = new Set([
  "aaj","abd","accuracy","ahmet","alex","ali","allah","amazing","america","analiz","ancak","android","animal",
  "animals","animation","anna","april","araba","aracılığıyla","art","asker","asmr","astepe","atvturkiye","aur","auto",
  "automobile","avni","awesome","azra","baba","ball","bana","baseball","bay","bayan","baysel","beauty","believe","ben",
  "benionecikar","beraber","beri","berk","best","bey","biggest","biker","bikes","bile","birlikte","bob","bollywood",
  "boyunca","bozo","bro","broke","bunlar","burak","bölümler","bölümü","böyle","can","candy","cars","cartoon","cats",
  "caught","cem","cemre","cihat","cinematic","city","class","classic","clip","clips","comedy","commentary",
  "compilation","conker","cooking","country","couple","creative","cricket","csk","dad","daily","dair","dan","danyal",
  "david","dek","del","demet","den","derya","design","destek","device","değil","değin","dicle","didn","different",
  "disney","diye","dizi","dizileri","dizisi","doesn","doesnt","dog","dogs","dolayı","don","doğru","drama","drones",
  "dubble","duygusal","dünyanın","easy","edit","efendi","efsane","eksiğiz","emotional","emre","ending","enes",
  "entertainment","erden","erkan","ertuğrul","esnasında","etti","everyone","everything","explained","explore",
  "eğlence","eğlenceli","facts","fail","fakat","favorite","fazla","feed","fenomen","ferdi","film","final","folgen",
  "folk","food","football","foryou","found","fragman","fragmanı","friends","funniest","funny","funnyvideo","futbol",
  "fyp","galaxy","gameplay","games","gaming","geldi","gelen","gerek","gets","girlfriend","global","gmail","goal",
  "going","gol","gone","good","great","guy","göre","gül","güldür","güldüren","gülme garantili","güncel","hack",
  "hakkında","halbuki","haller","hangi","happened","helin","hem","here","herkes","hero","highlight","highlights",
  "hikaye","hilarious","hindi","history","hockey","humor","hüseyin","idea","ideas","iken","ile","ilgili","ilginç",
  "ilk","instagram","international","interview","iphone","iran","ister","itibaren","iyilik","için","işın","jack",
  "jake","japanese","jax","jazz","joe","john","jokes","kadar","kanalı","kandemir","karşı","karşın","kate","kaya",
  "kaygılaroğlu","kaç","kedi","kendi","kere","kerem","kesfet","kez","keşfetbeniöneçıkar","keşfetteyiz","kid","kim",
  "kings","kişi","kişi eksiğiz","komedi","konuşanlar","kpopdemon","kpopdemonhunters","köpek","kıyasla","kız","kızı",
  "lakin","latest","laugh","lee","like","line","live","liya","lol","look","machine","made","malik","march","mart",
  "max","maç","media","mehmet","meme","memes","messi","metal","middle east","mike","mizah","mobil","model","mom",
  "moment","moments","money","mother","motorcycle","motors","movie","murat","music","nasıl","natak","nation","nature",
  "naya","nazaran","nedeniyle","nina","nisan","niye","official","okul","olay","olmak","olmayi unutmayin",
  "olmayı unutmayın","omar","other","oysa","oyunu","para","parodi","part2","people","phone","pipe","police","poor",
  "pop","popular","pov","prens","problem","prototype","punk","que","ramazan","ranking","rap","ray","rağmen","reaction",
  "reactions","reacts","reels","relatable","rescue","respect","revenge","review","rnb","rock","rojbin","ronaldo","roy",
  "rumi","sahneler","sahneleri","said","sam","samsung","sara","satisfying","savaş","school","science","score ipl",
  "secrets","sevgi","shorts","shortsfeed","shortsvideo","shortsviral","shortvideo","shows","sistemi","sizce","skills",
  "skit","smart","soccer","social media","something","song","songs","sonra","sosyal medya","sound","speed","sport",
  "star","steal","stories","story","stream","street","subscribe","super","system","sümeyye","süresince","sürpriz",
  "süvarioğlu","sırasında","takip","tamil","tanıtım","taşacakbudeniz","team","teaser","tech","tek","telefon","tennis",
  "test","thought","tik tok","tiktok","tom","tools","top","tr","trend","trending","trendingshorts","trick","tried",
  "troll","trump","try","turkish","turned","twist","türkiye","türkçe","ulusoy","un","unexpected","united states",
  "update","usa","used","var","vasıtasıyla","vehicles","veya","veyahut","video","videolar","videoları","videos",
  "videosu","viral","viralshorts","viralvideo","volleyball","wait","watch","went","wheel","won","yahut","yanlış",
  "yapim","yaptı","yapılır","yapım","yapımevi","yapımı","yemek","yok","yorumları","youtube","youtubeshorts","ytshorts",
  "yönelik","yüzünden","yıldırım","zeynep","çıkan","ömer","önce","özet","özlem","öğrenci","şaka","şakalar","şarkıları",
  "şok","word","own","hand","than","cop","analysis","host","arrest","vlogs","vlogs family","chaos",
  "dangerous","white","action","craft","there","bad","head","classic","status","scary","online",
  "reality","lol","color","wheel","oil","wins","fan","yoksan","skills","olarak","görünce",
  "hediye","gerçek","siyaset","aboneol","altın","çıktı","korku","asker","çıkan","dram","komedi",
  "teknoloji","komikvideolar","içerik","kavga","şeyi","şey","program","herkes","güldüren yorumlar",
  "bana","full game","seconds","hours","battle","mumbai","indians","mumbai indians","srh","president",
  "full episodes","episode","warning","air","being","getting","horror","truth","defense","prison",
  "breaks down","strike","debate","solo","kamera arkası","arkası","saldırı","otomobil","orta doğu",
  "saat","eğitim","ögretici","öğretici","oynanış","kanala","biliyor","biliyor muydunuz","biliyor musunuz",
  "muydunuz","tamamen","dönem","dakika","son dakika","unutmayın","unutmayin","lütfen","unutmayin lütfen","unutmayın lütfen",
  // Additional Turkish stop words that were leaking through
  "işte","kardeş","gibi","ama","daha","çok","bir","bu","ile","için","var","yok","ne","ben","sen","biz",
  // Common Turkish first names to prevent name-based topics
  "yılmaz","barış","ceren","mert","hakan","hasan","osman","fatih","serkan","sinan","volkan","tolga",
  "deniz","selin","elif","ayşe","merve","ece","esra","tuğba","pınar","gizem","neslihan","başak",
  "mustafa","ömer","yusuf","selim","kaan","arda","alp","baran","emir","koray","onur","umut",
  "hakan","taner","caner","oğuz","polat","aras","yavuz","oğuzhan","gökhan","serhat","furkan","tuna",
  // Generic words too broad for trends
  "küçük","türk","büyük","güzel","fark","uçan","ta","kara","sevdiğimsensin",
  "maçı","evi","atan","arkadaş","tarihi","garip","hoca","anı","kahkaha","yer","şarkı",
  "motor","ateş","atv","spor","gol","evde","yine",
  // More Turkish names
  "kezban","atakan","kemal","sunal","kemal sunal","ibrahim","sıla","ümit","özat","ümit özat",
  "güllervegünahlar","cemrebaysel","muratyıldırım","stormgoretti",
  "nasıl","neden","çünkü","olan","oldu","olur","oluyor","değil","artık","zaten","hep","hiç","bile","sadece",
  "yani","şimdi","sonra","önce","hem","ya","ki","mi","mı","mu","mü","reklam","satisfying",
  // Generic English words
  "off","end","bigger","trailer",
  // Turkish TV/media channels and generic terms
  "show tv","kanald","tv8","star","now","röportaj","belgeseli","ikinci","durum","dinle",
  // Content/production terms
  "bölüm","sezon","yeni","video","izle","full","official","hd","ft","feat","prod","mix","cover","live","tour","vs","ep","pt",
  // Low-quality phrase spam
  "watching thank","por favor comparte"
]);

const SOFT_BLACKLIST = new Set([
  "abone","aboneol","about","above","across","action","actual","actually","adam","after","again","against","akıllı",
  "alive","almost","along","already","also","although","altın","always","alçak","among","analysis","ancient","and",
  "angry","anlar","anne","antik","anybody","anyone","anything","anywhere","appear","appeared","approximate","arm",
  "around","arrive","artificial","artık","ask","at","attack","available","average","aydınlık","aynı","az","açık",
  "ağır","baby","back","bad","basic","basically","basit","bazen","beat","beautiful","became","because","become",
  "bedava","before","began","begin","behind","belki","below","bend","bende","benden","beni","benim","benzer","beside",
  "between","beyaz","big","biraz","bird","birisi","biz","bizde","bizden","bize","bizi","bizim","black","blue","body",
  "both","bottom","boy","boş","brave","break","bright","bring","broken","brother","brought","brown","bubble","build",
  "busy","but","buy","by","büyük","call","came","car","carried","carry","cat","catch","certainly","change","chaos",
  "cheap","check","child","chocolate","chosen","clean","clearly","clever","climb","close","coffee","cold","color",
  "colorful","come","common","competition","complete","complex","con","content","continue","continued","contract",
  "cop","correct","cream","cross","cry","curved","cut","cute","daha","dance","dangerous","dar","dark","daughter",
  "dağınık","dead","deep","defend","definitely","derin","develop","developed","dijital","dirty","dolu","donuk",
  "double","down","dram","drink","drive","drop","dull","dumb","during","dümdüz","düzenli","düzgün","early","earth",
  "easily","eat","either","ekonomi","eksiğiz","electric","elektrikli","empty","en","enemy","enter","epey","erdoğan",
  "escape","eski","especially","even","ever","everybody","everywhere","exact","exit","expand","expensive","extra",
  "eye","eğri","face","fall","fallen","famous","far","farklı","fast","fat","father","feel","felt","fight","finally",
  "find","fire","first","fish","fiziksel","flat","flavor","flavors","fly","follow","foot","for","found","free","fresh",
  "friend","from","front","frozen","fruit","full","fun","furthermore","game","garanti","gave","gayet","general",
  "generally","geniş","gentle","genç","geri","gerçek","get","giant","girl","give","go","going","gold","golden",
  "gordon","gorgeous","got","grand","gray","green","grew","grey","gri","grow","gum","görünce","gülme",
  "gülme garantili","gün","güzel","hafif","hair","hand","handsome","happen","happened","happy","hard","hate","he",
  "head","healthy","hear","heard","heart","heavy","hediye","held","help","henüz","hep","hepsi","her","hers","herself",
  "hidden","hide","high","highly","him","himself","his","hit","hiçbiri","hiçkimse","hold","home","host","hot",
  "however","huge","hurt","husband","hızlı","i","ice","if","imkansız","important","impossible","in","ince","inside",
  "instead","intense","into","ipl","iri","it","its","itself","iyi","içerik","join","jump","just","kahverengi","kalın",
  "kapalı","karanlık","karmaşık","kavga","kaçta","kaçıncı","keep","kept","kesinlikle","kick","kill","kimde","kimden",
  "kime","kimi","kimse","kişi","knew","know","kocaman","kolay","kolayca","komik","komikvideolar","korku","kpop",
  "kurgu","kuru","kötü","küresel","kırmızı","large","largely","last","late","lazy","lean","learn","leave","left","leg",
  "let","lezzetli","life","lift","light","lightning","literally","little","live","lived","local","long","lose","lost",
  "loud","love","lovely","low","made","main","mainly","major","make","man","mavi","maximum","maybe","me","meanwhile",
  "medya","meet","mega","messy","micro","middle east","mind","mine","mini","minik","minimum","miss","missing","modern",
  "mor","moreover","mostly","move","moved","much","muhtemelen","multiple","mutlaka","mutlu","my","myself","mükemmel",
  "mümkün","nadir","nano","narrow","national","natural","nazik","near","nearly","necessary","neden","need","neither",
  "never","new","next","nice","nin","nobody","noisy","nor","normal","nothing","now","nowhere","nın","obvious",
  "obviously","of","often","ol","olarak","olağan","old","oldu","oldukça","olmayi unutmayin","olsun","on","ona","onda",
  "ondan","one","onlar","onlara","onlarda","onlardan","onları","onların","online","only","onto","onu","onun","open",
  "or","orange","organic","organik","original","our","ours","ourselves","out","outside","over","own","pahalı","parlak",
  "part","partial","particularly","pass","pay","pek","pembe","perfect","perhaps","personal","pet","pets","physical",
  "pick","piece","pink","pişmiş","place","play","played","playtime","point","poppy","popüler","possible","powerful",
  "pranks","previous","private","pro","probably","produce","produced","program","protect","public","pull","purple",
  "push","put","quick","quite","ramsay","ran","random","rapid","rare","rather","raw","rcb","reach","reached","read",
  "ready","reality","really","receive","recent","recently","red","regular","renkli","rest","rich","right","rise",
  "risen","romantic","rough","rude","run","sad","safe","sahte","said","salt","sana","sanal","sarı","save","saw","say",
  "scared","scary","scene","score ipl","screen","see","seek","seem","sell","sen","send","sende","senden","seni",
  "senin","serdar","sert","set","shallow","share","sharp","she","shopping","short","show","showed","shrink","shy",
  "siblings","sick","side","silent","silver","similar","simple","simply","since","sing","single","sister","sit",
  "siyah","siyaset","siz","sizde","sizden","size","sizi","sizin","sleep","slightly","slim","slow","small","smile",
  "smooth","so","soft","somebody","someone","sometimes","somewhere","son","soon","sosyal","space","speak","special",
  "specific","spice","spin","stand","start","started","states","status","still","stood","stop","strange","stretch",
  "strong","study","stupid","sugar","support","surely","sweet","swift","swim","sıradan","sığ","take","talk","talked",
  "tall","tasty","tea","teach","teen","tehlikeli","teknoloji","tekrar","tell","temiz","than","that","their","theirs",
  "them","themselves","then","there","therefore","these","they","thick","thin","think","this","those","though",
  "thought","three","through","throw","thunder","thus","tik tok","time","tiny","tipik","tired","together","told","too",
  "took","toplam","total","toward","towards","truly","tuhaf","turn","turned","turuncu","twisted","two","typical",
  "ucuz","ufak","ugly","ultra","ulusal","uluslararası","under","unique","united","unknown","unless","until","up",
  "upon","us","use","usual","usually","uzun","very","violent","virtual","vlog","wake","want","warm","water","way","we",
  "weak","wedding","weird","well","went","what","which","while","white","who","whole","whom","whose","wide","wife",
  "wind","wise","with","within","without","woman","word","work","world","write","wrong","yapay","yavaş","yaşlı",
  "yellow","yeni","yeniden","yet","yeşil","you","young","your","yours","yourself","yumuşak","yuvarlak","zaten","zayıf",
  "zeki","zor","çabuk","çirkin","çocuk","çok","çürük","çıktı","ünlü","ılık","ıslak","şey","şeyi","şiddetli","şişman",
  "şık","mode","state","family","friendly","spring","guide","turkey"
]);

const LATIN_TURKISH_RE = /^[a-zA-ZàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞŸçğıöşüÇĞİÖŞÜ0-9]+$/;

function isLatinOrTurkish(word: string): boolean {
  return LATIN_TURKISH_RE.test(word);
}

function extractCleanTokens(text: string): string[] {
  const cleaned = text
    .replace(/https?:\/\/[^\s]+/g, " ")
    .replace(/\w+'\w+/g, " ")
    .toLowerCase();
  return cleaned.split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
}

// Extract tokens preserving original case for proper noun detection
function extractOriginalCaseTokens(text: string): string[] {
  const cleaned = text
    .replace(/https?:\/\/[^\s]+/g, " ")
    .replace(/\w+'\w+/g, " ");
  return cleaned.split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
}

const TR_2CHAR_EXCEPTIONS = new Set(["bu","de","da","ki","mi","mu","mü","mı","ve","ya","bi","ne","şu",
  "me","el","se","yt","us","ın","go","ev","ok","al","az","öz","üç","ön","ay","ak","at","iç",
  "so","do","yo","no","oh","le","la","ye","sa","lo","ke","ge","ha","4k"]);

function isValidToken(t: string, countryCode?: string): boolean {
  const minLen = (countryCode === "TR" && t.length === 2 && !TR_2CHAR_EXCEPTIONS.has(t) && isLatinOrTurkish(t)) ? 2 : 3;
  return t.length >= minLen &&
    !/^\d+$/.test(t) &&
    !ALL_STOPWORDS.has(t) &&
    !URL_JUNK.has(t) &&
    !/^[a-z]{1,2}\d+/.test(t) &&
    isLatinOrTurkish(t);
}

// Number words to filter
const NUMBER_WORDS = new Set("one,two,three,four,five,six,seven,eight,nine,ten,eleven,twelve,thirteen,fourteen,fifteen,sixteen,seventeen,eighteen,nineteen,twenty,hundred,thousand,million,billion,bir,iki,üç,dört,beş,altı,yedi,sekiz,dokuz,on,yirmi,otuz,kırk,elli,yüz,bin,milyon,milyar,first,second,third,fourth,fifth".split(","));

function extractNgrams(text: string, countryCode?: string, unigramsAllowed = true): string[] {
  const allTokens = extractCleanTokens(text);
  const valid: (string | null)[] = allTokens.map(t => {
    if (!isValidToken(t, countryCode)) return null;
    if (NUMBER_WORDS.has(t)) return null;
    return t;
  });
  const ngrams: string[] = [];
  for (let i = 0; i < valid.length; i++) {
    if (!valid[i]) continue;
    if (unigramsAllowed) ngrams.push(valid[i]!);
    if (i + 1 < valid.length && valid[i + 1] && valid[i] !== valid[i + 1]) {
      ngrams.push(`${valid[i]} ${valid[i + 1]}`);
      if (i + 2 < valid.length && valid[i + 2]) {
        ngrams.push(`${valid[i]} ${valid[i + 1]} ${valid[i + 2]}`);
      }
    }
  }
  return ngrams;
}

// Extract capitalized (proper noun candidate) unigrams from original-case text
function extractCapitalizedTokens(text: string): Set<string> {
  const origTokens = extractOriginalCaseTokens(text);
  const caps = new Set<string>();
  for (let i = 0; i < origTokens.length; i++) {
    const t = origTokens[i];
    // Skip first word of title (always capitalized)
    if (i === 0) continue;
    // If starts with uppercase → proper noun candidate
    if (t.length >= 2 && t[0] === t[0].toUpperCase() && t[0] !== t[0].toLowerCase()) {
      caps.add(t.toLowerCase());
    }
  }
  return caps;
}

// Language detection: does text contain Turkish-specific characters?
const TR_SPECIFIC_CHARS = /[çğıöşüÇĞİÖŞÜ]/;
function hasTurkishChars(text: string): boolean {
  return TR_SPECIFIC_CHARS.test(text);
}

/**
 * What a video is tagged with, for related hashtags: its own tags plus the
 * hashtags written in its title and description, never the channel's name.
 */
function videoRelatedTags(v: any): string[] {
  const channel = tagKey(v.channel_title || "");
  const out = new Map<string, string>();
  const add = (t: string | null) => {
    if (!t) return;
    const k = tagKey(t);
    if (!k || out.has(k)) return;
    // The channel's own name, also as part of a longer tag ("alisha marie" on "Alisha Marie Vlogs").
    if (k === channel || (channel.length >= 5 && k.length >= 5 && (k.startsWith(channel) || channel.startsWith(k)))) return;
    out.set(k, t);
  };
  if (Array.isArray(v.tags)) for (const t of v.tags) add(normalizePhraseTag(t));
  for (const t of extractHashtags(`${v.title || ""} ${v.description || ""}`)) add(t);
  return [...out.values()].slice(0, 40);
}

function extractNgramsFromVideo(item: any, includeDescription = false, countryCode?: string): string[] {
  const hasTags = item.tags && Array.isArray(item.tags) && item.tags.length > 0;

  if (hasTags) {
    // Tags available → extract n-grams per-tag so bigrams only form within a tag
    // (joining tags with " " would create artificial bigrams across unrelated tags
    // and bypass the unigram context filter)
    const out: string[] = [];
    for (const tag of item.tags) {
      if (typeof tag !== "string" || !tag.trim()) continue;
      out.push(...extractNgrams(tag, countryCode, true));
    }
    return out;
  } else {
    // No tags → extract bigrams + trigrams from title only (no unigrams - too noisy)
    const parts: string[] = [];
    if (item.title) parts.push(item.title);
    if (includeDescription && item.description) parts.push(item.description);
    return extractNgrams(parts.join(" "), countryCode, false);
  }
}

function normalizeForComparison(s: string): string {
  return s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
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

    let targetDate: string;
    let period: number;
    let countryParam: string | null = null;
    try {
      const body = await req.json();
      targetDate = body?.target_date || new Date().toISOString().split("T")[0];
      period = body?.period ? parseInt(body.period, 10) : 7;
      countryParam = typeof body?.country === "string" ? body.country.toUpperCase() : null;
    } catch {
      targetDate = new Date().toISOString().split("T")[0];
      period = 7;
    }
    if (![7, 14, 30].includes(period)) period = 7;
    const targetCountries = countryParam && COUNTRIES.includes(countryParam) ? [countryParam] : COUNTRIES;
    const errors: string[] = [];
    const rowCounts: Record<string, any> = {};

    console.log(`=== AGGREGATE YOUTUBE TRENDS for ${targetDate} period=${period} countries=${targetCountries.join(',')} ===`);

    const LITE_COLS = "video_id, title, description, tags, view_count, like_count, comment_count, thumbnail_url, channel_title, channel_id, category_id, published_at, fetch_date";

    const sinceDate = new Date(targetDate);
    sinceDate.setDate(sinceDate.getDate() - period);
    const sinceDateStr = sinceDate.toISOString().split("T")[0];

    const allVideos: Map<string, any[]> = new Map();

    for (const country of targetCountries) {
      const dedupMap = new Map<string, any>();

      let fetched = 0;
      for (const table of ["youtube_trends_raw", "youtube_trends_enriched"] as const) {
        let offset = 0;
        while (true) {
          const { data, error } = await supabase
            .from(table)
            .select(LITE_COLS)
            .eq("country_code", country)
            .gte("fetch_date", sinceDateStr)
            .lte("fetch_date", targetDate)
            .order("fetch_date", { ascending: true })
            .order("id", { ascending: true })
            .range(offset, offset + 999);
          if (error) { const m = `${table} ${country} fetch error @${offset}: ${error.message}`; console.error(m); errors.push(m); break; }
          if (!data || data.length === 0) break;
          fetched += data.length;
          for (const v of data) {
            // Dedupe by video_id, keeping the latest fetch only
            const prev = dedupMap.get(v.video_id);
            if (!prev || (v.fetch_date || "") > (prev.fetch_date || "")) dedupMap.set(v.video_id, v);
          }
          offset += 1000;
          if (data.length < 1000) break;
        }
      }

      console.log(`${country}: fetched ${fetched} rows -> ${dedupMap.size} unique videos`);
      rowCounts[country] = { fetched_rows: fetched, unique_videos: dedupMap.size };
      // published_at filter: only videos published within (period * 2) days before targetDate.
      // Drops null published_at as unreliable.
      const publishedCutoff = new Date(targetDate);
      publishedCutoff.setDate(publishedCutoff.getDate() - period * 2);
      const publishedCutoffMs = publishedCutoff.getTime();
      let publishedSkipped = 0;
      const dateFiltered: any[] = [];
      for (const v of dedupMap.values()) {
        if (!v.published_at) { publishedSkipped++; continue; }
        const pubMs = new Date(v.published_at).getTime();
        if (isNaN(pubMs) || pubMs < publishedCutoffMs) { publishedSkipped++; continue; }
        dateFiltered.push(v);
      }
      console.log(`${country}: ${publishedSkipped} videos skipped by published_at filter (cutoff=${publishedCutoff.toISOString().split("T")[0]}, period=${period})`);

      // Language filter: TR → only videos with Turkish chars, US → only videos without Turkish chars
      const langFiltered: any[] = [];
      let langSkipped = 0;
      for (const v of dateFiltered) {
        const textToCheck = `${v.title || ""} ${Array.isArray(v.tags) ? v.tags.join(" ") : ""}`;
        const isTurkish = hasTurkishChars(textToCheck);
        if (country === "TR" && !isTurkish) { langSkipped++; continue; }
        if (country === "US" && isTurkish) { langSkipped++; continue; }
        langFiltered.push(v);
      }

      allVideos.set(country, langFiltered);
      console.log(`${country}: ${langFiltered.length} language-matched videos (${langSkipped} skipped) for period=${period}`);
    }

    const topicSummary: Record<string, number> = {};
    const filterStats: Map<string, any> = new Map();

    for (const country of targetCountries) {
      const videos = allVideos.get(country)!;
      topicSummary[country] = 0;

      if (videos.length === 0) continue;

      {

        const kwCount: Map<string, number> = new Map();
        const kwViews: Map<string, number> = new Map();
        const kwEngagement: Map<string, number> = new Map();
        const kwChannels: Map<string, Set<string>> = new Map();
        const kwVideos: Map<string, {id:string,title:string,thumb:string,ch:string,chId:string,cat:string,pub:string|null,vc:number}[]> = new Map();
        // Track how often each unigram appears capitalized (proper noun detection)
        // Every video of a keyword (ids only) and each video's tags, for related hashtags.
        const kwVideoIds: Map<string, string[]> = new Map();
        const vidTags: Map<string, string[]> = new Map();
        const videoById = new Map<string, any>(videos.map((v: any) => [v.video_id, v]));
        // Tags are worked out only for videos of the topics that make the list (CPU time is limited).
        const tagsOf = (id: string): string[] => {
          let t = vidTags.get(id);
          if (!t) {
            const v = videoById.get(id);
            t = v ? videoRelatedTags(v) : [];
            vidTags.set(id, t);
          }
          return t;
        };
        const RELATED_TAG_VIDEOS = 60; // most-viewed videos of a topic used for its related hashtags
        const kwCapCount: Map<string, number> = new Map();
        const kwTotalCount: Map<string, number> = new Map();

        for (const v of videos) {
          const ngrams = extractNgramsFromVideo(v, false, country);
          const unique = new Set(ngrams);
          const ch = v.channel_title || "";
          const chId = v.channel_id || "";
          const lite = {id:v.video_id, title:v.title, thumb:v.thumbnail_url||"", ch, chId, cat:v.category_id||"", pub:v.published_at, vc:v.view_count||0};
          const eng = (v.like_count||0) + (v.comment_count||0);

          // Track capitalized tokens from title
          const capsInTitle = extractCapitalizedTokens(v.title || "");

          for (const kw of unique) {
            kwCount.set(kw, (kwCount.get(kw)||0) + 1);
            kwViews.set(kw, (kwViews.get(kw)||0) + (v.view_count||0));
            kwEngagement.set(kw, (kwEngagement.get(kw)||0) + eng);
            if (!kwChannels.has(kw)) kwChannels.set(kw, new Set());
            const channelKey = chId || ch.toLowerCase();
            if (channelKey) kwChannels.get(kw)!.add(channelKey);
            if (!kwVideoIds.has(kw)) kwVideoIds.set(kw, []);
            kwVideoIds.get(kw)!.push(v.video_id);
            if (!kwVideos.has(kw)) kwVideos.set(kw, []);
            const arr = kwVideos.get(kw)!;
            if (arr.length < 10) arr.push(lite);

            // Track capitalization for unigrams
            if (!kw.includes(" ")) {
              kwTotalCount.set(kw, (kwTotalCount.get(kw)||0) + 1);
              if (capsInTitle.has(kw)) {
                kwCapCount.set(kw, (kwCapCount.get(kw)||0) + 1);
              }
            }
          }
        }

        // Subsumption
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

        // Turkish verb suffix filter
        const TR_VERB_SUFFIXES = [
          "madan","meden","yarak","yerek","maya","meye",
          "acak","ecek","arak","erek","ınca","ince",
          "ıyor","iyor","uyor","üyor",
          "malı","meli","mayı","meyi",
          "mak","mek",
          "yın","yin","yun","yün",
          "dı","di","du","dü","tı","ti","tu","tü",
          "ır","ir","ur","ür","ar","er","ma","me",
        ];
        // Turkish noun suffixes — words ending with these are too generic
        const TR_NOUN_SUFFIXES = ["leri","ları","sı","si","de","da"];
        function hasTurkishVerbSuffix(word: string): boolean {
          if (word.length <= 3) return false;
          return TR_VERB_SUFFIXES.some(s => word.endsWith(s));
        }
        function hasTurkishNounSuffix(word: string): boolean {
          if (word.length <= 4) return false;
          return TR_NOUN_SUFFIXES.some(s => word.endsWith(s));
        }

        let blacklisted = 0, channelBias = 0, channelName = 0, verbSuffix = 0, properNoun = 0, langFiltered = 0;

        const filteredKws = [...kwCount.entries()]
          .filter(([kw, count]) => {
            const wordCount = kw.split(" ").length;
            const unigramMin = 8; // US and TR
            const minVideos = wordCount === 1 ? unigramMin : wordCount === 2 ? 2 : 2;
            if (count < minVideos) return false;
            if (subsumed.has(kw)) return false;

            const words = kw.split(" ");
            if (words.length === 1) {
              if (HARD_BLACKLIST.has(kw) || SOFT_BLACKLIST.has(kw)) { blacklisted++; return false; }
              for (const bl of HARD_BLACKLIST) {
                if (bl.length >= 4 && kw.startsWith(bl) && kw !== bl) { blacklisted++; return false; }
              }
              for (const bl of SOFT_BLACKLIST) {
                if (bl.length >= 4 && kw.startsWith(bl) && kw !== bl) { blacklisted++; return false; }
              }

              // Proper noun filter: if >60% of occurrences are capitalized, it's likely a name
              const totalOccurrences = kwTotalCount.get(kw) || 0;
              const capOccurrences = kwCapCount.get(kw) || 0;
              if (totalOccurrences >= 5 && capOccurrences / totalOccurrences > 0.6) {
                properNoun++;
                return false;
              }

              // Unigram context filter: require at least one bi/trigram containing this unigram with >=5 videos
              let hasContext = false;
              for (const [otherKw, otherCount] of kwCount) {
                if (otherCount < 5) continue;
                const otherWords = otherKw.split(" ");
                if (otherWords.length < 2) continue;
                if (otherWords.includes(kw)) { hasContext = true; break; }
              }
              if (!hasContext) return false;
            } else {
              if (words.some(w => HARD_BLACKLIST.has(w))) { blacklisted++; return false; }
              for (const bl of HARD_BLACKLIST) {
                if (bl.includes(" ") && kw.includes(bl)) { blacklisted++; return false; }
              }
              if (SOFT_BLACKLIST.has(kw)) { blacklisted++; return false; }
              for (const bl of SOFT_BLACKLIST) {
                if (bl.includes(" ") && kw === bl) { blacklisted++; return false; }
              }
            }

            if (country === "TR" && words.length <= 3) {
              const lastWord = words[words.length - 1];
              if (hasTurkishVerbSuffix(lastWord)) { verbSuffix++; return false; }
              // Filter unigrams with Turkish noun suffixes
              if (words.length === 1 && hasTurkishNounSuffix(kw)) { verbSuffix++; return false; }
            }

            const channels = kwChannels.get(kw);
            const minChannels = words.length >= 2 ? 3 : 3;
            if (!channels || channels.size < minChannels) { channelBias++; return false; }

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

        filterStats.set(country, { blacklisted, channelBias, channelName, verbSuffix, properNoun, langFiltered });

        // Video overlap deduplication
        const topicVideoSets = new Map<string, Set<string>>();
        for (const [kw] of filteredKws) {
          const vids = kwVideos.get(kw) || [];
          topicVideoSets.set(kw, new Set(vids.map(v => v.id)));
        }
        const overlapRemoved = new Set<string>();
        const sortedForDedup = filteredKws.map(([kw]) => kw);
        for (let i = 0; i < sortedForDedup.length; i++) {
          if (overlapRemoved.has(sortedForDedup[i])) continue;
          const setA = topicVideoSets.get(sortedForDedup[i])!;
          for (let j = i + 1; j < sortedForDedup.length; j++) {
            if (overlapRemoved.has(sortedForDedup[j])) continue;
            const setB = topicVideoSets.get(sortedForDedup[j])!;
            const minSize = Math.min(setA.size, setB.size);
            if (minSize === 0) continue;
            let shared = 0;
            for (const id of setA) { if (setB.has(id)) shared++; }
            const overlapRatio = shared / minSize;
            if (overlapRatio > 0.6) {
              const kwA = sortedForDedup[i];
              const kwB = sortedForDedup[j];
              const wordsA = kwA.split(" ").length;
              const wordsB = kwB.split(" ").length;
              if (wordsA > wordsB) { overlapRemoved.add(kwB); }
              else if (wordsB > wordsA) { overlapRemoved.add(kwA); break; }
              else {
                if ((kwCount.get(kwA)||0) >= (kwCount.get(kwB)||0)) { overlapRemoved.add(kwB); }
                else { overlapRemoved.add(kwA); break; }
              }
            }
          }
        }
        let deduplicatedKws = filteredKws.filter(([kw]) => !overlapRemoved.has(kw));

        // Person-name filter for TR Entertainment
        if (country === "TR") {
          const deduplicatedKwSet = new Set(deduplicatedKws.map(([kw]) => kw));
          deduplicatedKws = deduplicatedKws.filter(([kw, count]) => {
            const words = kw.split(" ");
            if (words.length < 2) return true;
            const vids = kwVideos.get(kw) || [];
            if (vids.length === 0) return true;
            const entCount = vids.filter(v => v.cat === "24").length;
            if (entCount < vids.length * 0.8) return true;
            const allWordsLowFreq = words.every(w => {
              const unigramCount = kwCount.get(w) || 0;
              return !deduplicatedKwSet.has(w) && unigramCount < count * 5;
            });
            if (allWordsLowFreq) return false;
            return true;
          });
        }

        // Duplicate view_count filter for Entertainment
        {
          const seenEntViewCounts: { vc: number; kw: string }[] = [];
          deduplicatedKws = deduplicatedKws.filter(([kw]) => {
            const words = kw.split(" ");
            if (words.length < 2) return true;
            const vids = kwVideos.get(kw) || [];
            const entCount = vids.filter(v => v.cat === "24").length;
            if (entCount < vids.length * 0.7) return true;
            const vc = kwViews.get(kw) || 0;
            if (vc === 0) return true;
            const isDup = seenEntViewCounts.some(s => {
              const diff = Math.abs(s.vc - vc) / Math.max(s.vc, vc);
              return diff < 0.05;
            });
            if (isDup) return false;
            seenEntViewCounts.push({ vc, kw });
            return true;
          });
        }

        // Delete existing youtube platform_trends for this country, date, and period
        const { error: delErr } = await supabase
          .from("platform_trends")
          .delete()
          .eq("platform", "youtube")
          .eq("country_code", country)
          .eq("fetch_date", targetDate)
          .eq("period", period);
        if (delErr) { const m = `Delete error ${country} p${period}: ${delErr.message}`; console.error(m); errors.push(m); }

        const topicsToInsert = deduplicatedKws.slice(0, 200);
        topicSummary[country] = topicsToInsert.length;

        // Related hashtags: tags and title/description hashtags shared by at
        // least 2 of the topic's own videos.
        function getYtRelatedTags(keyword: string): string[] {
          const ids = [...(kwVideoIds.get(keyword) || [])]
            .sort((a, b) => (videoById.get(b)?.view_count || 0) - (videoById.get(a)?.view_count || 0))
            .slice(0, RELATED_TAG_VIDEOS);
          return computeRelatedTags(keyword, ids.map((id) => ({ id, tags: tagsOf(id) })));
        }

        const rows = topicsToInsert.map(([kw, count], idx) => {
          const vids = kwVideos.get(kw) || [];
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

          const relatedTags = getYtRelatedTags(kw);

          return {
            platform: "youtube", country_code: country, topic: kw, category,
            rank: idx + 1, video_count: count,
            view_count: kwViews.get(kw) || 0,
            engagement_count: kwEngagement.get(kw) || 0,
            is_new: false, period, related_videos: relatedVideos,
            related_tags: relatedTags.length > 0 ? relatedTags : null,
            source_url: `https://www.youtube.com/results?search_query=${encodeURIComponent(kw)}`,
            fetch_date: targetDate, fetched_at: new Date().toISOString(),
          };
        });

        let inserted = 0;
        for (let i = 0; i < rows.length; i += 25) {
          const batch = rows.slice(i, i + 25);
          const { error } = await supabase.from("platform_trends").insert(batch);
          if (error) { const m = `Insert error ${country} p${period} batch ${i}: ${error.message}`; console.error(m); errors.push(m); }
          else inserted += batch.length;
        }
        rowCounts[country] = { ...rowCounts[country], inserted };
        console.log(`${country} period=${period}: ${inserted}/${rows.length} topics inserted`);
      }
    }

    const totalAll = [...allVideos.values()].reduce((s, v) => s + v.length, 0);
    const summary = {
      success: errors.length === 0,
      target_date: targetDate,
      period,
      countries: targetCountries,
      row_counts: rowCounts,
      errors,
      total_unique_videos: totalAll,
      topics_per_country: topicSummary,
      filter_stats: Object.fromEntries(filterStats),
    };

    console.log("=== DONE ===", JSON.stringify(summary));
    return new Response(JSON.stringify(summary), {
      status: errors.length === 0 ? 200 : 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("aggregate-youtube-trends error:", err);
    return new Response(JSON.stringify({ error: (err as any)?.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
