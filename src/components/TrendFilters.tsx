import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COUNTRIES, PERIODS, INDUSTRIES, type TrendFilters as TrendFiltersType } from "@/types/trends";
import { Flame } from "lucide-react";

interface TrendFiltersProps {
  filters: TrendFiltersType;
  onFiltersChange: (filters: TrendFiltersType) => void;
}

export function TrendFilters({ filters, onFiltersChange }: TrendFiltersProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-4 items-end">
      {/* Country */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">Country</label>
        <Select
          value={filters.country}
          onValueChange={(value) => onFiltersChange({ ...filters, country: value })}
        >
          <SelectTrigger className="bg-secondary border-border">
            <SelectValue placeholder="Select country" />
          </SelectTrigger>
          <SelectContent>
            {COUNTRIES.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Time Period */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">Time Period</label>
        <Select
          value={filters.period}
          onValueChange={(value) => onFiltersChange({ ...filters, period: value })}
        >
          <SelectTrigger className="bg-secondary border-border">
            <SelectValue placeholder="Select period" />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((p) => (
              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Industry */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">Industry</label>
        <Select
          value={filters.industry}
          onValueChange={(value) => onFiltersChange({ ...filters, industry: value })}
        >
          <SelectTrigger className="bg-secondary border-border">
            <SelectValue placeholder="Select industry" />
          </SelectTrigger>
          <SelectContent>
            {INDUSTRIES.map((ind) => (
              <SelectItem key={ind} value={ind}>{ind}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* New Only Toggle */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">Filter</label>
        <button
          type="button"
          onClick={() => onFiltersChange({ ...filters, onlyNew: !filters.onlyNew })}
          className={`flex items-center gap-2 h-10 px-4 rounded-md text-sm font-medium transition-colors border ${
            filters.onlyNew
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-secondary text-muted-foreground border-border hover:text-foreground"
          }`}
        >
          <Flame className="h-4 w-4" />
          New Only
        </button>
      </div>
    </div>
  );
}
