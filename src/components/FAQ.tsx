import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useI18n } from "@/i18n/I18nContext";

const FAQ_EN = [
  { q: "What is TrendZone?", a: "TrendZone is a free trend analysis tool that tracks rising hashtags and topics across TikTok, Instagram, and YouTube in real time. Creators, brands, and developers use it to catch trends before they go viral." },
  { q: "Is it free? Do I need to sign up?", a: "Completely free, no signup or credit card required. Open the site, set your filters, and see the trends." },
  { q: "How often is the data updated?", a: "TikTok and YouTube data is updated daily. Instagram data is updated at regular intervals." },
  { q: "Which platforms does it cover?", a: "TikTok, Instagram, and YouTube. Each platform has its own filter." },
  { q: "Is there a country-specific filter?", a: "Yes. Use the country filter to see trends specific to your target audience. The Global filter shows worldwide trends." },
  { q: "What do the badges mean?", a: "Each trend card has a status badge: 🔥 New (just emerged), 🚀 Rising (growing fast, not yet crowded), 🌱 Early (small but promising), ✨ Stable (consistently popular), ⚠️ Saturated (too much content piled up)." },
  { q: "What's the difference between a Rising and a Stable trend?", a: "A Rising trend hasn't peaked yet — this is the best window to create content. A Stable trend has consistent interest over time — safer but more competitive." },
  { q: "Which hashtag should I use?", a: "Pick Rising or New trends that fit your niche. Click on the hashtag to open the detail page — you'll see platform rankings, Google Trends data, and related hashtags." },
  { q: "How many followers do I need to benefit from TrendZone?", a: "None. Trend data provides the biggest advantage to accounts just starting out — using the right hashtag at the right time increases organic reach regardless of follower count." },
  { q: "How can I use trend data for brand collaborations?", a: "Catching rising trends early and creating content around them increases brand visibility. In partnership pitches, data like \"I used this trend X days before it peaked and got Y views\" builds a strong portfolio." },
  { q: "Are the same trends valid for both TikTok and Instagram?", a: "No. The same trend can be at very different stages on each platform. Something peaking on TikTok might still be Rising on Instagram. Checking each platform separately is recommended." },
  { q: "Is TrendZone only for content creators?", a: "No. E-commerce sellers use it for product decisions, game developers for concept inspiration, ad agencies for campaign ideas, and PR teams for agenda tracking." },
];

const FAQ_TR = [
  { q: "TrendZone nedir?", a: "TrendZone, TikTok, Instagram ve YouTube'daki yükselen hashtag ve konuları gerçek zamanlı olarak takip eden ücretsiz bir trend analizi aracıdır. İçerik üreticiler, markalar ve geliştiriciler trendleri viral olmadan önce yakalamak için kullanır." },
  { q: "Ücretsiz mi? Kayıt gerekiyor mu?", a: "Tamamen ücretsiz, kayıt veya kredi kartı gerekmez. Siteye gir, filtreleri ayarla, trendleri gör." },
  { q: "Veriler ne sıklıkla güncelleniyor?", a: "TikTok ve YouTube verileri günlük, Instagram verileri düzenli aralıklarla güncellenir." },
  { q: "Hangi platformları kapsıyor?", a: "TikTok, Instagram ve YouTube. Her platform için ayrı filtre mevcuttur." },
  { q: "Türkiye için özel filtre var mı?", a: "Evet. Ülke filtresiyle Türkiye'ye özel trendleri görebilirsin. Global filtresiyle dünya genelindeki trendlere de ulaşabilirsin." },
  { q: "Badge'ler ne anlama geliyor?", a: "Her trend kartında bir durum badge'i var: 🔥 Yeni (az önce ortaya çıktı), 🚀 Yükselen (hızla büyüyor, henüz kalabalıklaşmadı), 🌱 Erken (küçük ama umut vadeden), ✨ Stabil (sürekli ilgi görüyor), ⚠️ Kalabalık (çok fazla içerik birikmiş)." },
  { q: "Yükselen trend ile stabil trend arasındaki fark nedir?", a: "Yükselen trend henüz zirveye ulaşmamış, büyüyen bir trendi gösterir — içerik üretmek için en iyi pencere budur. Stabil trend sürekli ilgi gören, güvenli ama daha rekabetçi bir trendi gösterir." },
  { q: "Hangi hashtag'i kullanmalıyım?", a: "Nişine uygun Yükselen veya Yeni badge'li trendleri seç. Hashtag'e tıklayarak detay sayfasını aç — platform sıralaması, Google Trends verisi ve ilgili hashtagleri görebilirsin." },
  { q: "Kaç takipçim olmalı TrendZone'dan yararlanmak için?", a: "Hiç. Sıfır takipçiyle başlayan hesaplar için trend verisi en büyük avantajı sağlar — doğru hashtag'i doğru zamanda kullanmak, takipçi sayısından bağımsız olarak organik erişimi artırır." },
  { q: "Marka işbirliği için trend verisi nasıl kullanılır?", a: "Yükselen trendleri erken yakalayarak o trend etrafında içerik üretmek, marka görünürlüğünü artırır. İşbirliği tekliflerinde \"bu trendi X gün önce kullandım, şu kadar görüntüleme aldım\" gibi veriler güçlü bir portfolio oluşturur." },
  { q: "TikTok ve Instagram için aynı trendler mi geçerli?", a: "Hayır. Aynı trend iki platformda çok farklı seviyelerde olabilir. TikTok'ta zirvedeyken Instagram'da henüz yükselen aşamada olabilir. Her platformu ayrı ayrı kontrol etmek önerilir." },
  { q: "TrendZone sadece içerik üreticiler için mi?", a: "Hayır. E-ticaret satıcıları ürün kararları için, oyun geliştiricileri oyun konsepti için, reklam ajansları kampanya fikirleri için, PR ekipleri gündem takibi için de kullanıyor." },
];

export function FAQ() {
  const { locale } = useI18n();
  const items = locale === "tr" ? FAQ_TR : FAQ_EN;
  const title = locale === "tr" ? "Sıkça Sorulan Sorular" : "Frequently Asked Questions";

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": items.map((it) => ({
      "@type": "Question",
      "name": it.q,
      "acceptedAnswer": { "@type": "Answer", "text": it.a },
    })),
  };

  return (
    <section className="rounded-xl border border-border/50 bg-card/50 p-4 sm:p-8">
      <h2 className="font-display text-2xl sm:text-3xl font-bold mb-6 text-center">
        <span className="text-gradient">{title}</span>
      </h2>
      <Accordion type="single" collapsible className="w-full max-w-3xl mx-auto">
        {items.map((it, i) => (
          <AccordionItem key={i} value={`item-${i}`} className="border-border/50">
            <AccordionTrigger className="text-left text-foreground hover:text-primary hover:no-underline">
              {it.q}
            </AccordionTrigger>
            <AccordionContent className="text-muted-foreground leading-relaxed">
              {it.a}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
    </section>
  );
}
