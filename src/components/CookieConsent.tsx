import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";

const STORAGE_KEY = "cookie_consent";

declare global {
  interface Window {
    dataLayer: unknown[];
  }
}

const updateConsent = (granted: boolean) => {
  const value = granted ? "granted" : "denied";
  try {
    window.dataLayer = window.dataLayer || [];
    // gtag pushes its `arguments` object onto dataLayer; mimic that shape
    window.dataLayer.push({
      0: "consent",
      1: "update",
      2: {
        ad_storage: value,
        ad_user_data: value,
        ad_personalization: value,
        analytics_storage: value,
      },
      length: 3,
    } as unknown as Record<string, unknown>);
  } catch {
    // ignore
  }
};

export function CookieConsent() {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setVisible(true);
    } catch {
      // localStorage may be unavailable; show banner anyway
      setVisible(true);
    }
  }, []);

  const decide = (value: "accepted" | "declined") => {
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // ignore
    }
    updateConsent(value === "accepted");
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-[100] rounded-xl border border-border/50 bg-card/95 backdrop-blur-sm p-4 shadow-glow">
      <p className="text-sm text-foreground/90 mb-3">{t("cookie.message")}</p>
      <div className="flex gap-2 justify-end">
        <Button size="sm" variant="ghost" onClick={() => decide("declined")}>
          {t("cookie.decline")}
        </Button>
        <Button
          size="sm"
          onClick={() => decide("accepted")}
          className="gradient-primary text-primary-foreground hover:opacity-90"
        >
          {t("cookie.accept")}
        </Button>
      </div>
    </div>
  );
}