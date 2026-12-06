import { useEffect, useState } from "react";
import { Globe2, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getCachedNewsData, getNewsData, type ApiMeta } from "@/services/backendApi";
import type { IntelligenceStory, RiskSignal, WatchItem } from "@/types/intel";
import { useRefreshKey } from "@/services/liveRefresh";
import { Freshness } from "@/components/ui/freshness";
import { LeadStory, StoryRow, StoryTile } from "@/components/news/StoryCards";
import { LoadingCards } from "@/components/ui/page-skeleton";
import { riskBadgeTone } from "@/lib/signalColors";

export function GeopoliticsPage() {
  const [initialState] = useState(() => getCachedNewsState());
  const [watch, setWatch] = useState<WatchItem[]>(initialState.watch);
  const [risks, setRisks] = useState<RiskSignal[]>(initialState.risks);
  const [stories, setStories] = useState<IntelligenceStory[]>(initialState.stories);
  const [meta, setMeta] = useState<ApiMeta | null>(initialState.meta);
  const [loading, setLoading] = useState(true);

  const refreshKey = useRefreshKey("news");
  useEffect(() => {
    let active = true;

    getNewsData()
      .then((response) => {
        if (!active) return;
        setWatch(response.data.geopoliticalWatch);
        setRisks(response.data.riskSignals);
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

  const geoStories = stories.filter((story) => story.section === "World" || story.section === "Geopolitics");

  return (
    <>
      <PageHeader
        eyebrow="Geopolitics"
        title="Global Watch Floor"
        description="Regional pressure, shipping exposure, supply-chain sensitivity, and defense technology demand in one briefing surface."
        icon={Globe2}
        badge={<Freshness feeds={["news"]} refreshable />}
      />
      {meta?.error ? <p className="mb-4 text-xs text-nexus-ember">News couldn't load. Showing the last saved data until it is back.</p> : null}
      {loading && !watch.length && !stories.length ? <LoadingCards className="mb-5" /> : null}
      {geoStories.length ? (
        <div className="grid min-w-0 gap-5 xl:grid-cols-[1.6fr_1fr]">
          <LeadStory story={geoStories[0]} />
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Risk Channels</CardTitle>
              <ShieldAlert className="size-5 text-nexus-ember" />
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {risks.map((signal) => (
              <div key={signal.label}>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-medium text-foreground">{signal.label}</p>
                  <Badge variant={riskBadgeTone(signal.value)}>{signal.posture}</Badge>
                </div>
                <Progress value={signal.value} tone="risk" />
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{signal.description}</p>
              </div>
            ))}
          </CardContent>
        </Card>
        </div>
      ) : null}

      {geoStories.length > 1 ? (
        <div className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {geoStories.slice(1, 7).map((story) => {
            const pressure = watch.find((item) => item.title === story.title);
            return (
              <StoryTile
                key={story.id}
                story={story}
                kicker={pressure ? `${pressure.region}, ${pressure.severity}` : undefined}
              />
            );
          })}
        </div>
      ) : null}

      {geoStories.length > 7 ? (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle>More headlines</CardTitle>
          </CardHeader>
          <CardContent>
            {geoStories.slice(7, 14).map((story) => (
              <StoryRow key={story.id} story={story} />
            ))}
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}

function getCachedNewsState() {
  const cached = getCachedNewsData();

  return {
    meta: cached?.meta ?? null,
    risks: cached?.data.riskSignals ?? [],
    stories: cached?.data.stories ?? [],
    watch: cached?.data.geopoliticalWatch ?? [],
  };
}
