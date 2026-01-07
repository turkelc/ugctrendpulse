import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TrendFilters } from "@/components/TrendFilters";
import { TrendGrid } from "@/components/TrendGrid";
import { useTrends } from "@/hooks/useTrends";
import type { TrendFilters as TrendFiltersType } from "@/types/trends";
import { Sparkles, Zap } from "lucide-react";

const defaultFilters: TrendFiltersType = {
  industry: "All Industries",
  location: "Global",
  ageGroup: "18-24",
  platforms: [],
};

export default function Index() {
  const [filters, setFilters] = useState<TrendFiltersType>(defaultFilters);
  const [hasSearched, setHasSearched] = useState(false);
  const { trends, isLoading, error, analyzeTrends } = useTrends();

  const handleAnalyze = async () => {
    setHasSearched(true);
    await analyzeTrends(filters);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="rounded-lg gradient-primary p-2">
              <Zap className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="font-display text-xl font-bold text-gradient">TrendPulse</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container py-8 space-y-8">
        {/* Hero Section */}
        <section className="text-center space-y-4 py-8">
          <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
            <span className="text-foreground">Catch the </span>
            <span className="text-gradient">Wave</span>
            <span className="text-foreground"> Before It Peaks</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            AI-powered trend analysis for UGC creators. Discover what's hot across social platforms 
            and create content that resonates with your audience.
          </p>
        </section>

        {/* Filters Section */}
        <section className="rounded-xl border border-border/50 bg-card/50 p-6 space-y-6">
          <TrendFilters filters={filters} onFiltersChange={setFilters} />
          
          <div className="flex justify-center">
            <Button
              size="lg"
              onClick={handleAnalyze}
              disabled={isLoading}
              className="gradient-primary text-primary-foreground font-semibold px-8 shadow-glow hover:opacity-90 transition-opacity"
            >
              {isLoading ? (
                <>
                  <Sparkles className="mr-2 h-5 w-5 animate-pulse" />
                  Analyzing...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-5 w-5" />
                  Analyze Trends
                </>
              )}
            </Button>
          </div>
        </section>

        {/* Results Section */}
        <section>
          <TrendGrid 
            trends={trends} 
            isLoading={isLoading} 
            error={error}
            hasSearched={hasSearched}
          />
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/50 py-6 mt-12">
        <div className="container text-center text-sm text-muted-foreground">
          <p>Powered by AI • Built for UGC Creators</p>
        </div>
      </footer>
    </div>
  );
}