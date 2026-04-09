interface AdPlaceholderProps {
  variant?: "card" | "banner";
}

export function AdPlaceholder({ variant = "card" }: AdPlaceholderProps) {
  if (variant === "banner") {
    return (
      <div className="col-span-full rounded-lg border border-dashed border-border/50 bg-muted/30 flex items-center justify-center h-[90px]">
        <span className="text-sm text-muted-foreground">Reklam</span>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-dashed border-border/50 bg-muted/30 flex items-center justify-center min-h-[200px]">
      <span className="text-sm text-muted-foreground">Reklam</span>
    </div>
  );
}
