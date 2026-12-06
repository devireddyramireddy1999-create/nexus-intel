import { useEffect, useState } from "react";
import { Newspaper } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCachedNewsData, getNewsData, type ApiMeta } from "@/services/backendApi";
import { useRefreshKey } from "@/services/liveRefresh";
import { Freshness } from "@/components/ui/freshness";
import { LeadStory, StoryRow } from "@/components/news/StoryCards";
import type { IntelligenceStory } from "@/types/intel";

type NewsFilter = "all" | "world" | "business" | "markets" | "crypto" | "india" | "tech";

const FILTERS: { id: NewsFilter; label: string; match: (story: IntelligenceStory) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  { id: "world", label: "World", match: (story) => story.section === "World" || story.section === "Geopolitics" },
  { id: "business", label: "Business", match: (story) => story.section === "Business" && story.region !== "india" },
  { id: "markets", label: "Markets", match: (story) => story.section === "Markets" && story.region !== "india" },
  { id: "crypto", label: "Crypto", match: (story) => story.section === "Crypto" },
  { id: "india", label: "India", match: (story) => story.region === "india" },
  { id: "tech", label: "Tech", match: (story) => story.section === "AI & Tech" && story.region !== "india" },
];

export function TopStories() {
  const [filter, setFilter] = useState<NewsFilter>("all");
  const [stories, setStories] = useState<IntelligenceStory[]>(() => getCachedNewsData()?.data.stories ?? []);
  const [meta, setMeta] = useState<ApiMeta | null>(() => getCachedNewsData()?.meta ?? null);
  const [loading, setLoading] = useState(true);
  const hasStories = stories.length > 0;
  const visible = stories.filter(FILTERS.find((item) => item.id === filter)?.match ?? (() => true));

  const refreshKey = useRefreshKey("news");
  useEffect(() => {
    let active = true;

    getNewsData()
      .then((response) => {
        if (!active) return;
        setStories(response.data.stories);
        setMeta(response.meta);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <Card>
      <CardHeader>
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 flex min-w-0 items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
              <Newspaper className="size-4" />
              Top Stories
            </div>
            <CardTitle>Headlines that matter today</CardTitle>
          </div>
          <Freshness feeds={["news"]} />
        </div>
      </CardHeader>
      {meta?.error ? <p className="px-5 pb-3 text-xs text-nexus-ember">News couldn't load. Showing the last saved data until it is back.</p> : null}
      <CardContent>
        {loading && !hasStories ? (
          <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]" aria-label="Loading headlines">
            <div className="aspect-[16/9] nexus-shimmer sm:aspect-[21/9]" />
            <div className="grid gap-3">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="h-16 nexus-shimmer" />
              ))}
            </div>
          </div>
        ) : null}
        {hasStories ? (
          <div role="group" aria-label="Filter news" className="mb-4 flex w-full overflow-x-auto border border-nexus-line [scrollbar-width:none] sm:w-fit [&::-webkit-scrollbar]:hidden">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
                className={
                  filter === item.id
                    ? "shrink-0 bg-primary px-3.5 py-1.5 font-display text-xs font-semibold text-white"
                    : "shrink-0 px-3.5 py-1.5 font-display text-xs font-semibold text-muted-foreground hover:text-foreground"
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
        {visible.length ? (
          <div className="grid min-w-0 gap-4 xl:grid-cols-[1.35fr_1fr]">
            <LeadStory story={visible[0]} />
            <div className="min-w-0">
              {visible.slice(1, 8).map((story) => (
                <StoryRow key={story.id} story={story} />
              ))}
            </div>
          </div>
        ) : hasStories ? (
          <p className="text-sm text-muted-foreground">No stories in this section right now. NEXUS checks again every 5 minutes.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
