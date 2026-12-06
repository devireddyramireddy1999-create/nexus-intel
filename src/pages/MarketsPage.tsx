import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AreaChart, ArrowUpDown, ChartCandlestick, Check } from "lucide-react";
import { MarketChart } from "@/components/charts/LazyMarketChart";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MoveButtons } from "@/components/ui/move-buttons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatSigned } from "@/lib/utils";
import { useSavedOrder } from "@/services/orderPrefs";
import { getCachedMarketsData, getMarketsData, type ApiMeta } from "@/services/backendApi";
import { useRefreshKey } from "@/services/liveRefresh";
import { Freshness } from "@/components/ui/freshness";
import { MarketStatus } from "@/components/ui/market-status";
import { WatchlistPanel } from "@/components/dashboard/WatchlistPanel";
import { MarketNews } from "@/components/news/MarketNews";
import { LoadingCards } from "@/components/ui/page-skeleton";
import { PriceTick } from "@/components/ui/price-tick";
import type { MarketAsset } from "@/types/intel";

const SECTION_IDS = ["watchlist", "indexes", "commodities", "news"];
type SectionId = "watchlist" | "indexes" | "commodities" | "news";
const SECTION_LABELS: Record<SectionId, string> = {
  watchlist: "Your watchlist",
  indexes: "Indices",
  commodities: "Commodities & currencies",
  news: "Market news",
};

function byOrder(assets: MarketAsset[], order: string[]) {
  return order.map((symbol) => assets.find((asset) => asset.symbol === symbol)).filter((asset): asset is MarketAsset => Boolean(asset));
}

export function MarketsPage() {
  const [initialState] = useState(() => getCachedMarketsState());
  const [assets, setAssets] = useState<MarketAsset[]>(initialState.assets);
  const [meta, setMeta] = useState<ApiMeta | null>(initialState.meta);
  const [loading, setLoading] = useState(true);
  const indexes = assets.filter((asset) => asset.category === "Index");
  const commodities = assets.filter((asset) => asset.category === "Commodity" || asset.category === "FX");
  const [arranging, setArranging] = useState(false);
  const [sections, moveSection] = useSavedOrder("markets:sections", SECTION_IDS) as [SectionId[], (id: string, delta: -1 | 1) => void];
  const [indexOrder, moveIndex] = useSavedOrder("markets:indexes", indexes.map((asset) => asset.symbol));
  const [commodityOrder, moveCommodity] = useSavedOrder("markets:commodities", commodities.map((asset) => asset.symbol));
  const orderedIndexes = byOrder(indexes, indexOrder);
  const orderedCommodities = byOrder(commodities, commodityOrder);

  const refreshKey = useRefreshKey("markets");
  useEffect(() => {
    let active = true;

    getMarketsData()
      .then((response) => {
        if (!active) return;
        setAssets(response.data.assets);
        setMeta(response.meta);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const reduceMotion = useReducedMotion();
  const glide = { layout: reduceMotion ? false : ("position" as const), transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] as const } };

  const renderSection = (id: SectionId) => {
    if (id === "watchlist") return <WatchlistPanel arranging={arranging} />;
    if (id === "news") return <MarketNews className="mt-0" />;
    if (id === "indexes") {
      if (!indexes.length) return null;
      return (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-display text-sm font-semibold text-muted-foreground">Market Structure</p>
                <CardTitle className="mt-1">Index Leadership</CardTitle>
              </div>
              <AreaChart className="size-5 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="grid gap-5 lg:grid-cols-2">
            {orderedIndexes.map((asset, index) => (
              <motion.div key={asset.symbol} {...glide} className={cn("min-w-0 rounded-[2px] border bg-[#0d1117]/75 p-4", arranging ? "border-primary/40" : "border-nexus-line")}>
                {arranging ? (
                  <MoveButtons
                    label={asset.name}
                    index={index}
                    count={orderedIndexes.length}
                    onMove={(delta) => moveIndex(asset.symbol, delta)}
                    className="mb-3 justify-end border-b border-nexus-line pb-3"
                  />
                ) : null}
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{asset.name}</p>
                    <p className="mt-1 font-display text-3xl font-bold italic text-white tabular"><PriceTick asset={asset} /></p>
                    <MarketStatus asset={asset} className="mt-1" />
                  </div>
                  <Badge variant={asset.change >= 0 ? "success" : "danger"}>{formatSigned(asset.change)}</Badge>
                </div>
                <MarketChart data={asset.series} />
                <p className="text-sm leading-6 text-muted-foreground">{asset.note}</p>
              </motion.div>
            ))}
          </CardContent>
        </Card>
      );
    }
    if (!commodities.length) return null;
    return (
      <div className="grid gap-5 lg:grid-cols-3">
        {orderedCommodities.map((asset, index) => (
          <motion.div key={asset.symbol} {...glide} className="min-w-0">
            <Card className={cn("h-full", arranging && "border-primary/40")}>
              <CardHeader>
                {arranging ? (
                  <MoveButtons
                    label={asset.name}
                    index={index}
                    count={orderedCommodities.length}
                    onMove={(delta) => moveCommodity(asset.symbol, delta)}
                    className="mb-3 justify-end border-b border-nexus-line pb-3"
                  />
                ) : null}
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{asset.name}</CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">{asset.symbol}</p>
                  </div>
                  <Badge variant={asset.change >= 0 ? "success" : "danger"}>{formatSigned(asset.change)}</Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="font-display text-3xl font-bold italic text-white tabular"><PriceTick asset={asset} /></p>
                <MarketStatus asset={asset} className="mt-1" />
                <MarketChart data={asset.series} className="mt-3" />
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{asset.note}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
    );
  };

  return (
    <>
      <PageHeader
        eyebrow="Markets"
        title="Cross-Asset Market Console"
        description="Live index, commodity and currency prices with their recent trend."
        descriptionDesktopOnly
        icon={ChartCandlestick}
        badge={
          <span className="flex items-center gap-2">
            <Freshness feeds={["markets"]} refreshable />
            <button
              type="button"
              onClick={() => setArranging(true)}
              aria-label="Arrange: put the markets you care about first"
              title="Arrange"
              className="flex size-8 shrink-0 items-center justify-center border border-nexus-line text-muted-foreground transition-colors hover:border-primary/60 hover:text-white"
            >
              <ArrowUpDown className="size-4" />
            </button>
          </span>
        }
      />
      {meta?.error ? <p className="mb-4 text-xs text-nexus-ember">{getMarketErrorMessage(meta)}</p> : null}

      {/* While arranging: a bar pinned under the header, so Done is always in reach. */}
      {arranging ? (
        <div className="sticky top-[calc(var(--mobile-header-h)+var(--safe-top)+0.5rem)] z-20 mb-5 flex min-w-0 items-center justify-between gap-3 border border-primary/50 bg-[#090c11]/95 p-3 backdrop-blur lg:top-4">
          <p className="min-w-0 text-sm text-foreground">Use the arrows to put what matters to you first.</p>
          <Button type="button" size="sm" aria-pressed onClick={() => setArranging(false)} className="shrink-0">
            <Check />
            Done
          </Button>
        </div>
      ) : null}

      {arranging ? (
        <Card className="mb-6 border-primary/40">
          <CardHeader>
            <CardTitle>Section order</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-2">
              {sections.map((id, index) => (
                <motion.li key={id} {...glide} className="flex min-w-0 items-center justify-between gap-3 border border-nexus-line bg-[#0d1117]/75 px-3 py-2">
                  <span className="min-w-0 truncate font-display text-base font-semibold text-white">{SECTION_LABELS[id]}</span>
                  <MoveButtons label={SECTION_LABELS[id]} index={index} count={sections.length} onMove={(delta) => moveSection(id, delta)} layout="list" />
                </motion.li>
              ))}
            </ol>
          </CardContent>
        </Card>
      ) : null}

      {loading && !assets.length ? <LoadingCards className="mb-5" /> : null}
      <div className="grid min-w-0 gap-6">
        {sections.map((id) => {
          const content = renderSection(id);
          return content ? (
            <motion.div key={id} {...glide} className="min-w-0">
              {content}
            </motion.div>
          ) : null;
        })}
      </div>
    </>
  );
}

function getCachedMarketsState() {
  const cached = getCachedMarketsData();

  return {
    assets: cached?.data.assets ?? [],
    meta: cached?.meta ?? null,
  };
}


function getMarketErrorMessage(meta: ApiMeta) {
  if (meta.error?.startsWith("Backend request failed") || meta.error?.includes("Failed to fetch")) {
    return "Prices couldn't load. Showing the last saved data until they are back.";
  }

  return "Prices couldn't load. Showing the last saved data until they are back.";
}
