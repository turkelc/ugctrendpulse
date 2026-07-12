import { useState, useEffect } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/I18nContext";
import { supabase } from "@/integrations/supabase/client";
import { Sparkles, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { trackEvent } from "@/lib/analytics";

interface EmailSignupProps {
  country?: string;
}

const emailSchema = z.string().trim().email().max(255);

export function EmailSignup({ country }: EmailSignupProps) {
  const { locale } = useI18n();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    console.log("CANARY_EMAILSIGNUP_DEBUG_v2_MOUNTED");
  }, []);

  const t = locale === "tr"
    ? {
        title: "Haftalık trend özetleri al",
        subtitle: "TikTok, Instagram ve YouTube'daki yükselen trendleri her hafta e-postanıza gönderelim.",
        placeholder: "E-posta adresiniz",
        submit: "Abone ol",
        submitting: "Gönderiliyor...",
        success: "Teşekkürler! Abone oldunuz.",
        invalid: "Geçerli bir e-posta adresi girin.",
        error: "Bir hata oluştu. Lütfen tekrar deneyin.",
        duplicate: "Bu e-posta zaten kayıtlı.",
        gdprPrefix: "Abone olarak ",
        gdprLink: "Gizlilik Politikamızı",
        gdprSuffix: " kabul etmiş olursunuz. İstediğiniz zaman abonelikten çıkabilirsiniz.",
      }
    : {
        title: "Get weekly trend digests",
        subtitle: "We'll send you the rising trends from TikTok, Instagram and YouTube every week.",
        placeholder: "Your email address",
        submit: "Subscribe",
        submitting: "Submitting...",
        success: "Thanks! You're subscribed.",
        invalid: "Please enter a valid email address.",
        error: "Something went wrong. Please try again.",
        duplicate: "This email is already subscribed.",
        gdprPrefix: "By subscribing you agree to our ",
        gdprLink: "Privacy Policy",
        gdprSuffix: ". Unsubscribe anytime.",
      };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setStatus("error");
      setErrorMsg(t.invalid);
      return;
    }
    setStatus("loading");
    const urlParams = new URLSearchParams(window.location.search);
    const utm_source = urlParams.get("utm_source");
    const utm_medium = urlParams.get("utm_medium");
    const utm_campaign = urlParams.get("utm_campaign");
    const utm_content = urlParams.get("utm_content");
    const { error } = await supabase.from("email_subscribers").insert({
      email: parsed.data,
      country: country ?? null,
      language: locale,
      utm_source,
      utm_medium,
      utm_campaign,
      utm_content,
    });
    if (error) {
      setStatus("error");
      setErrorMsg(error.code === "23505" ? t.duplicate : t.error);
      return;
    }
    trackEvent("email_signup", { method: "email" });
    (window as any).gtag?.("event", "conversion", {
      send_to: "AW-18076644349/HmVxCMqmzpkcEP3nzqtD",
      value: 1.0,
      currency: "ILS",
    });
    (window as any).fbq?.("track", "Lead");
    setStatus("success");
    setEmail("");
  };

  return (
    <section className="mx-auto max-w-xl rounded-xl border border-border/50 bg-card/50 p-5 sm:p-6">
      <div className="flex items-center gap-2 mb-1.5">
        <Sparkles className="h-4 w-4 text-primary" />
        <h2 className="font-display font-semibold text-base sm:text-lg text-foreground">{t.title}</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-4">{t.subtitle}</p>

      {status === "success" ? (
        <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2.5 text-sm text-foreground">
          <CheckCircle2 className="h-4 w-4 text-primary" />
          <span>{t.success}</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
          <Input
            type="email"
            required
            maxLength={255}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (status === "error") setStatus("idle");
            }}
            placeholder={t.placeholder}
            className="flex-1"
            aria-label={t.placeholder}
            disabled={status === "loading"}
          />
          <Button
            type="submit"
            disabled={status === "loading"}
            className="gradient-primary text-primary-foreground font-semibold shadow-glow hover:opacity-90"
          >
            {status === "loading" ? t.submitting : t.submit}
          </Button>
        </form>
      )}

      {status === "error" && errorMsg && (
        <p className="text-xs text-destructive mt-2">{errorMsg}</p>
      )}

      <p className="text-[11px] text-muted-foreground mt-3 leading-relaxed">
        {t.gdprPrefix}
        <Link to="/privacy" className="underline hover:text-foreground">{t.gdprLink}</Link>
        {t.gdprSuffix}
      </p>
    </section>
  );
}