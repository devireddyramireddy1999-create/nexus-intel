import { useEffect, useState } from "react";
import { BrainCircuit } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { getCachedNewsData, getNewsData, type ApiMeta } from "@/services/backendApi";
import { useRefreshKey } from "@/services/liveRefresh";
import { Freshness } from "@/components/ui/freshness";
import { LeadStory, StoryTile } from "@/components/news/StoryCards";
import { LoadingCards } from "@/components/ui/page-skeleton";
import type { IntelligenceStory, TechSignal } from "@/types/intel";

export function AITechPage() {
  const [initialState] = useState(() => getCachedAiTechState());
  const [signals, setSignals] = useState<TechSignal[]>(initialState.signals);
  const [stories, setStories] = useState<IntelligenceStory[]>(initialState.stories);
  const [meta, setMeta] = useState<ApiMeta | null>(initialState.meta);
  const [loading, setLoading] = useState(true);

  const refreshKey = useRefreshKey("news");
  useEffect(() => {
    let active = true;

    getNewsData()
      .then((response) => {
        if (!active) return;
        setSignals(response.data.techSignals);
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

  const aiStories = stories.filter((story) => story.section === "AI & Tech");

  return (
    <>
      <PageHeader
        eyebrow="AI & Tech"
        title="Machine Intelligence Signals"
        description="The AI and tech stories that matter today, with what is driving them."
        icon={BrainCircuit}
        badge={<Freshness feeds={["news"]} refreshable />}
      />
      {meta?.error ? <p className="mb-4 text-xs text-nexus-ember">News couldn't load. Showing the last saved data until it is back.</p> : null}
      {loading && !signals.length && !stories.length ? <LoadingCards className="mb-5" /> : null}
      {aiStories.length ? (
        <>
          <LeadStory story={aiStories[0]} />
          {aiStories.length > 1 ? (
            <div className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {aiStories.slice(1, 10).map((story) => (
                <StoryTile key={story.id} story={story} kicker={signals.find((signal) => signal.title === story.title)?.label} />
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function getCachedAiTechState() {
  const cached = getCachedNewsData();

  return {
    meta: cached?.meta ?? null,
    signals: cached?.data.techSignals ?? [],
    stories: cached?.data.stories ?? [],
  };
}
