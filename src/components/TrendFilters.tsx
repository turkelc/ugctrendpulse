import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { INDUSTRIES, LOCATIONS, AGE_GROUPS, PLATFORMS, type TrendFilters as TrendFiltersType } from "@/types/trends";

interface TrendFiltersProps {
  filters: TrendFiltersType;
  onFiltersChange: (filters: TrendFiltersType) => void;
}

export function TrendFilters({ filters, onFiltersChange }: TrendFiltersProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {/* Industry Filter */}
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
              {INDUSTRIES.map((industry) => (
                <SelectItem key={industry} value={industry}>
                  {industry}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Location Filter */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted-foreground">Location</label>
          <Select
            value={filters.location}
            onValueChange={(value) => onFiltersChange({ ...filters, location: value })}
          >
            <SelectTrigger className="bg-secondary border-border">
              <SelectValue placeholder="Select location" />
            </SelectTrigger>
            <SelectContent>
              {LOCATIONS.map((location) => (
                <SelectItem key={location} value={location}>
                  {location}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Age Group Filter */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted-foreground">Age Group</label>
          <Select
            value={filters.ageGroup}
            onValueChange={(value) => onFiltersChange({ ...filters, ageGroup: value })}
          >
            <SelectTrigger className="bg-secondary border-border">
              <SelectValue placeholder="Select age group" />
            </SelectTrigger>
            <SelectContent>
              {AGE_GROUPS.map((age) => (
                <SelectItem key={age} value={age}>
                  {age}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Platform Toggle */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">Platforms</label>
        <ToggleGroup
          type="multiple"
          value={filters.platforms}
          onValueChange={(value) => onFiltersChange({ ...filters, platforms: value })}
          className="flex flex-wrap justify-start gap-2"
        >
          {PLATFORMS.map((platform) => (
            <ToggleGroupItem
              key={platform}
              value={platform}
              className="px-4 py-2 rounded-full border border-border bg-secondary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground transition-all"
            >
              {platform}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  );
}