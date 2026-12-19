import { useState } from "react";
import { ImageOff } from "lucide-react";

/** A cover image that turns into a neutral placeholder when it cannot be loaded. */
export function ThumbImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div data-testid="thumb-placeholder" className="flex h-full w-full items-center justify-center bg-secondary/40">
        <ImageOff className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className="w-full h-full object-cover"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
