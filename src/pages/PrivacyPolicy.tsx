import { useI18n } from "@/i18n/I18nContext";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function PrivacyPolicy() {
  const { locale } = useI18n();

  return (
    <div className="min-h-screen bg-background">
      <div className="container max-w-3xl py-12 space-y-8">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-4 w-4" />
          {locale === "tr" ? "Geri" : "Back"}
        </Link>

        <h1 className="font-display text-3xl font-bold text-foreground">
          {locale === "tr" ? "Gizlilik Politikası" : "Privacy Policy"}
        </h1>

        <div className="prose prose-sm dark:prose-invert max-w-none space-y-6 text-muted-foreground">
          {locale === "tr" ? (
            <>
              <p><strong>Son güncelleme:</strong> 9 Nisan 2026</p>

              <h2 className="text-foreground">Toplanan Veriler</h2>
              <p>TrendZone herhangi bir kişisel kullanıcı verisi toplamaz. Hesap oluşturma veya giriş yapma zorunluluğu yoktur.</p>

              <h2 className="text-foreground">Google Analytics</h2>
              <p>Bu site, ziyaretçi trafiğini analiz etmek için Google Analytics kullanmaktadır. Google Analytics, çerezler aracılığıyla anonim kullanım verileri toplar. Bu veriler sayfa görüntüleme, oturum süresi ve genel demografik bilgileri içerir. Daha fazla bilgi için <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Google Gizlilik Politikası</a>'nı inceleyebilirsiniz.</p>

              <h2 className="text-foreground">Google AdSense</h2>
              <p>Bu sitede Google AdSense aracılığıyla reklamlar gösterilmektedir. Google AdSense, kişiselleştirilmiş reklamlar sunmak için çerezler kullanabilir. Reklam kişiselleştirme tercihlerinizi <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Google Reklam Ayarları</a>'ndan yönetebilirsiniz.</p>

              <h2 className="text-foreground">Çerezler</h2>
              <p>Bu site yalnızca Google Analytics ve Google AdSense tarafından kullanılan üçüncü taraf çerezleri kullanmaktadır. Çerezleri tarayıcı ayarlarınızdan devre dışı bırakabilirsiniz.</p>

              <h2 className="text-foreground">KVKK</h2>
              <p>Türkiye'deki kullanıcılar KVKK kapsamında verilerine erişim, düzeltme ve silme hakkına sahiptir. İletişim: <a href="mailto:turkelcem@gmail.com" className="text-primary hover:underline">turkelcem@gmail.com</a></p>

              <h2 className="text-foreground">GDPR</h2>
              <p>AB/AEA kullanıcıları verilerine erişme, düzeltme veya silme hakkına sahiptir. Google Analytics takibinden çıkmak için <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Google Analytics Opt-out</a> sayfasını ziyaret edin.</p>

              <h2 className="text-foreground">CCPA</h2>
              <p>Kaliforniya'daki kullanıcılar hangi verilerin toplandığını bilme hakkına sahiptir. TrendZone kişisel verileri satmaz.</p>

              <h2 className="text-foreground">İletişim</h2>
              <p>Sorularınız için bize ulaşabilirsiniz: <a href="mailto:turkelcem@gmail.com" className="text-primary hover:underline">turkelcem@gmail.com</a></p>
            </>
          ) : (
            <>
              <p><strong>Last updated:</strong> April 9, 2026</p>

              <h2 className="text-foreground">Data Collection</h2>
              <p>TrendZone does not collect any personal user data. No account creation or login is required to use this service.</p>

              <h2 className="text-foreground">Google Analytics</h2>
              <p>This site uses Google Analytics to analyze visitor traffic. Google Analytics collects anonymous usage data through cookies, including page views, session duration, and general demographics. For more information, please review <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Google's Privacy Policy</a>.</p>

              <h2 className="text-foreground">Google AdSense</h2>
              <p>This site displays advertisements through Google AdSense. Google AdSense may use cookies to serve personalized ads. You can manage your ad personalization preferences at <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Google Ad Settings</a>.</p>

              <h2 className="text-foreground">Cookies</h2>
              <p>This site only uses third-party cookies from Google Analytics and Google AdSense. You can disable cookies through your browser settings.</p>

              <h2 className="text-foreground">GDPR</h2>
              <p>EU/EEA users have the right to access, correct, or delete their data. To opt out of Google Analytics tracking, visit <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Google Analytics Opt-out</a>.</p>

              <h2 className="text-foreground">CCPA</h2>
              <p>California residents have the right to know what data is collected. TrendZone does not sell personal data.</p>

              <h2 className="text-foreground">KVKK</h2>
              <p>Users in Turkey have the right to access, correct, and delete their data under KVKK. Contact: <a href="mailto:turkelcem@gmail.com" className="text-primary hover:underline">turkelcem@gmail.com</a></p>

              <h2 className="text-foreground">Contact</h2>
              <p>If you have questions about this privacy policy, please contact us at <a href="mailto:turkelcem@gmail.com" className="text-primary hover:underline">turkelcem@gmail.com</a>.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
