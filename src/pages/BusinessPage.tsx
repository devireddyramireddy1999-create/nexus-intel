import { Briefcase } from "lucide-react";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { LeadStory, StoryRow, StoryTile } from "@/components/news/StoryCards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Freshness } from "@/components/ui/freshness";
import { cn } from "@/lib/utils";
import { getCachedNewsData, getNewsData } from "@/services/backendApi";
import { useRefreshKey } from "@/services/liveRefresh";
import type { IntelligenceStory } from "@/types/intel";

/**
 * Company and industry news, picture-first. Sources: BBC Business, CNBC Business and
 * Economic Times Industry (India). The Tech filter brings in AI & Tech stories, which are mostly
 * company news too, so they stay one tap away from the bottom bar.
 */

type Filter = "all" | "global" | "india" | "tech";

const FILTERS: { id: Filter; label: string; match: (story: IntelligenceStory) => boolean }[] = [
  { id: "all", label: "All", match: (story) => story.section === "Business" || story.section === "AI & Tech" },
  { id: "global", label: "Global", match: (story) => story.section === "Business" && story.region !== "india" },
  { id: "india", label: "India", match: (story) => story.region === "india" && (story.section === "Business" || story.section === "Markets") },
  { id: "tech", label: "Tech", match: (story) => story.section === "AI & Tech" },
];

export function BusinessPage() {
  const refreshKey = useRefreshKey("news");
  const [stories, setStories] = useState<IntelligenceStory[]>(() => getCachedNewsData()?.data.stories ?? []);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let active = true;
    getNewsData()
      .then((response) => {
        if (active) setStories(response.data.stories);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const match = FILTERS.find((item) => item.id === filter)?.match ?? (() => true);
  const visible = stories.filter(match);

  return (
    <>
      <PageHeader
        eyebrow="Business"
        title="Business & Companies"
        description="Company, industry and deal news from the US, UK and India."
        icon={Briefcase}
        badge={<Freshness feeds={["news"]} refreshable />}
      />

      <div role="group" aria-label="Filter business news" className="mb-5 flex w-full overflow-x-auto border border-nexus-line [scrollbar-width:none] sm:w-fit [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
            className={cn(
              "shrink-0 px-4 py-2 font-display text-sm font-semibold",
              filter === item.id ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && !stories.length ? <div className="glass-card h-64 animate-pulse motion-reduce:animate-none" aria-label="Loading business news" /> : null}
      {!loading && !visible.length ? (
        <p className="glass-card p-5 text-sm text-muted-foreground">No stories here right now. NEXUS checks again every 5 minutes.</p>
      ) : null}

      {visible.length ? <LeadStory story={visible[0]} /> : null}

      {visible.length > 1 ? (
        <div className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.slice(1, 7).map((story) => (
            <StoryTile key={story.id} story={story} />
          ))}
        </div>
      ) : null}

      {visible.length > 7 ? (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle>More business news</CardTitle>
          </CardHeader>
          <CardContent>
            {visible.slice(7, 15).map((story) => (
              <StoryRow key={story.id} story={story} />
            ))}
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
