import { ExternalLink, Globe2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { IntelligenceStory } from "@/types/intel";

/**
 * Picture-first news: a lead story with a large photo and the headline over it, then compact rows
 * with a thumbnail. Fewer words on screen; tap a story to read the original article.
 */

const SENTIMENT: Partial<Record<IntelligenceStory["sentiment"], { label: string; className: string }>> = {
  risk: { label: "Risk", className: "border-nexus-danger/40 text-nexus-danger" },
  caution: { label: "Caution", className: "border-nexus-ember/40 text-nexus-ember" },
  bullish: { label: "Positive", className: "border-nexus-good/40 text-nexus-good" },
};

export function timeAgo(value?: string) {
  if (!value) return "";
  const minutes = Math.round((Date.now() - Date.parse(value)) / 60_000);
  if (!Number.isFinite(minutes)) return "";
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} d ago`;
}

function articleHref(story: IntelligenceStory) {
  return story.url && story.sourceType !== "fallback" && /^https?:\/\//.test(story.url) ? story.url : undefined;
}

/** Story photo with a fixed shape (no layout jump) and a quiet stand-in when there is none. */
export function StoryImage({ story, className }: { story: IntelligenceStory; className?: string }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = !failed ? story.image ?? undefined : undefined;

  return (
    // Shimmers while the photo downloads, then the photo fades in (no sudden pop).
    <div className={cn("relative overflow-hidden bg-nexus-raised", src && !loaded && "nexus-shimmer", className)}>
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-out motion-reduce:transition-none",
            loaded ? "opacity-100" : "opacity-0",
          )}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-[repeating-linear-gradient(-62deg,rgba(255,255,255,0.03)_0_2px,transparent_2px_12px)]">
          <Globe2 className="size-6 text-muted-foreground/40" aria-hidden />
        </div>
      )}
    </div>
  );
}

function Tag({ story }: { story: IntelligenceStory }) {
  const tone = SENTIMENT[story.sentiment];
  if (!tone) return null;
  return <span className={cn("border px-1.5 py-0.5 font-display text-[0.65rem] font-bold uppercase leading-none", tone.className)}>{tone.label}</span>;
}

function Meta({ story, className }: { story: IntelligenceStory; className?: string }) {
  const ago = timeAgo(story.publishedAt);
  return (
    <p className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-display text-xs font-semibold text-muted-foreground", className)}>
      <span className="text-foreground/90">{story.source ?? "NEXUS"}</span>
      {ago ? <span>{ago}</span> : null}
      <span>{story.section}</span>
      {story.region === "india" ? (
        <span className="border border-nexus-line px-1.5 py-0.5 font-display text-[0.65rem] font-bold uppercase leading-none text-foreground/80">India</span>
      ) : null}
      <Tag story={story} />
    </p>
  );
}

/** One big picture with the headline laid over it, like a broadcast lead graphic. */
export function LeadStory({ story }: { story: IntelligenceStory }) {
  const href = articleHref(story);
  const others = (story.coveredBy ?? []).filter((source) => source !== story.source);
  const Wrapper = href ? "a" : "div";

  return (
    <Wrapper
      {...(href ? { href, target: "_blank", rel: "noopener noreferrer" } : {})}
      // self-start: in a grid row it keeps its photo's height instead of stretching (no gap under the photo).
      // w-full: on full-width pages the parent is a flex column, where self-start alone would shrink it to nothing.
      className="group relative block w-full min-w-0 self-start overflow-hidden border border-nexus-line"
    >
      <StoryImage story={story} className="aspect-[16/9] w-full sm:aspect-[21/9]" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#07090d] via-[#07090d]/70 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
        <Meta story={story} />
        <h3 className="mt-1.5 line-clamp-2 max-w-3xl font-display text-lg font-bold leading-tight text-white sm:text-2xl">{story.title}</h3>
        <p className="mt-1 hidden max-w-2xl truncate text-sm text-foreground/80 sm:block">{story.summary}</p>
        {href ? (
          <p className="mt-1.5 hidden items-center gap-1.5 font-display text-xs font-semibold text-muted-foreground group-hover:text-white sm:flex">
            Read the full story
            <ExternalLink className="size-3.5" />
            {others.length ? <span className="ml-2 font-normal">Also covered by {others.slice(0, 2).join(" and ")}</span> : null}
          </p>
        ) : null}
      </div>
    </Wrapper>
  );
}

/** Compact row: thumbnail, headline (two lines max), source and time. */
export function StoryRow({ story }: { story: IntelligenceStory }) {
  const href = articleHref(story);
  const Wrapper = href ? "a" : "div";

  return (
    <Wrapper
      {...(href ? { href, target: "_blank", rel: "noopener noreferrer" } : {})}
      className="group flex min-w-0 items-center gap-3 border-b border-nexus-line py-2.5 last:border-b-0"
    >
      <StoryImage story={story} className="h-14 w-20 shrink-0 sm:h-16 sm:w-24" />
      <div className="min-w-0 flex-1">
        <h4 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-foreground group-hover:text-white">{story.title}</h4>
        <Meta story={story} className="mt-1" />
      </div>
    </Wrapper>
  );
}

/** Compact card for grids: small photo on the left, headline and source beside it. */
export function StoryTile({ story, kicker }: { story: IntelligenceStory; kicker?: string }) {
  const href = articleHref(story);
  const Wrapper = href ? "a" : "div";

  return (
    <Wrapper
      {...(href ? { href, target: "_blank", rel: "noopener noreferrer" } : {})}
      className="glass-card group flex min-w-0 items-stretch overflow-hidden"
    >
      <StoryImage story={story} className="min-h-[84px] w-24 shrink-0 self-stretch sm:w-28" />
      <div className="flex min-w-0 flex-1 flex-col justify-center p-3">
        {kicker ? <p className="mb-0.5 font-display text-[0.7rem] font-semibold text-muted-foreground">{kicker}</p> : null}
        <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-foreground group-hover:text-white">{story.title}</h3>
        <Meta story={story} className="mt-1.5" />
      </div>
    </Wrapper>
  );
}
