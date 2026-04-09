import { useEffect, useRef } from "react";

interface AdPlaceholderProps {
  variant?: "card" | "banner";
}

declare global {
  interface Window {
    adsbygoogle: unknown[];
  }
}

export function AdPlaceholder({ variant = "card" }: AdPlaceholderProps) {
  const adRef = useRef<HTMLModElement>(null);
  const pushed = useRef(false);

  useEffect(() => {
    if (pushed.current) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushed.current = true;
    } catch {
      // adsbygoogle not ready
    }
  }, []);

  if (variant === "banner") {
    return (
      <div className="col-span-full">
        <ins
          ref={adRef}
          className="adsbygoogle"
          style={{ display: "block" }}
          data-ad-client="ca-pub-8862694376242127"
          data-ad-slot="7518048506"
          data-ad-format="horizontal"
          data-full-width-responsive="true"
        />
      </div>
    );
  }

  return (
    <ins
      ref={adRef}
      className="adsbygoogle"
      style={{ display: "block" }}
      data-ad-client="ca-pub-8862694376242127"
      data-ad-slot="7518048506"
      data-ad-format="auto"
      data-full-width-responsive="true"
    />
  );
}
