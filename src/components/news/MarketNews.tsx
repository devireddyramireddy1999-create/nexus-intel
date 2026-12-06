import { Newspaper } from "lucide-react";
import { useEffect, useState } from "react";
import { StoryRow } from "@/components/news/StoryCards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { getCachedNewsData, getNewsData } from "@/services/backendApi";
import { useRefreshKey } from "@/services/liveRefresh";
import type { IntelligenceStory } from "@/types/intel";

/** Market headlines next to the prices: US (CNBC, Yahoo Finance) and India (Economic Times, Livemint). */
export function MarketNews({ className }: { className?: string } = {}) {
  const refreshKey = useRefreshKey("news");
  const [stories, setStories] = useState<IntelligenceStory[]>(() => getCachedNewsData()?.data.stories ?? []);
  const [region, setRegion] = useState<"us" | "india">("us");

  useEffect(() => {
    let active = true;
    getNewsData().then((response) => {
      if (active) setStories(response.data.stories);
    });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  // Crypto stories live on the Crypto page; business news on the Business page.
  const markets = stories.filter((story) => story.section === "Markets" || (story.region === "india" && story.section !== "AI & Tech"));
  const visible = markets
    .filter((story) => (region === "india" ? story.region === "india" : story.region !== "india"))
    .sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""))
    .slice(0, 6);

  return (
    <Card className={cn("mt-5", className)}>
      <CardHeader>
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
              <Newspaper className="size-4" />
              Market news
            </p>
            <CardTitle className="mt-1">What's moving the markets</CardTitle>
          </div>
          <div role="group" aria-label="Choose region" className="flex border border-nexus-line">
            {(
              [
                ["us", "US & global"],
                ["india", "India"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={region === id}
                onClick={() => setRegion(id)}
                className={cn(
                  "px-3 py-1.5 font-display text-xs font-semibold",
                  region === id ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {visible.length ? (
          visible.map((story) => <StoryRow key={story.id} story={story} />)
        ) : (
          <p className="text-sm text-muted-foreground">No market stories right now. NEXUS checks again every 5 minutes.</p>
        )}
      </CardContent>
    </Card>
  );
}
