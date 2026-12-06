import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { MarketChart } from "@/components/charts/LazyMarketChart";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatSigned } from "@/lib/utils";
import {
  getCachedCryptoData,
  getCachedMarketsData,
  getCachedNewsData,
  getCryptoData,
  getMarketsData,
  getNewsData,
  type ApiMeta,
} from "@/services/backendApi";
import { useRefreshKey } from "@/services/liveRefresh";
import { Freshness } from "@/components/ui/freshness";
import { MarketStatus } from "@/components/ui/market-status";
import { LoadingCards } from "@/components/ui/page-skeleton";
import { PriceTick } from "@/components/ui/price-tick";
import type { MarketAsset } from "@/types/intel";

type SnapshotState = {
  assets: MarketAsset[];
  cryptoMeta: ApiMeta | null;
  marketMeta: ApiMeta | null;
  newsMeta: ApiMeta | null;
};

export function MarketSnapshot() {
  const [snapshot, setSnapshot] = useState<SnapshotState>(() => getCachedSnapshotState());
  const [loading, setLoading] = useState(true);
  const { assets, cryptoMeta, marketMeta, newsMeta } = snapshot;
  const hasSnapshot = assets.length > 0;

  const refreshKey = useRefreshKey("markets", "crypto", "news");
  useEffect(() => {
    let active = true;

    Promise.all([getMarketsData(), getCryptoData(), getNewsData()])
      .then(([marketResponse, cryptoResponse, newsResponse]) => {
        if (!active) return;
        setSnapshot({
          assets: mergeLiveCryptoAssets(marketResponse.data.assets, cryptoResponse.data.assets),
          cryptoMeta: cryptoResponse.meta,
          marketMeta: marketResponse.meta,
          newsMeta: newsResponse.meta,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold text-muted-foreground">Market Snapshot</p>
          <h2 className="mt-1 break-words text-xl font-semibold text-foreground">Cross-Asset Pulse</h2>
        </div>
        <Freshness feeds={["markets", "crypto"]} refreshable />
      </div>
      {marketMeta?.error ? <p className="mb-3 text-xs text-nexus-ember">{getMarketErrorMessage(marketMeta)}</p> : null}
      {cryptoMeta?.error ? <p className="mb-3 text-xs text-nexus-ember">{getCryptoErrorMessage(cryptoMeta)}</p> : null}
      {newsMeta?.error ? <p className="mb-3 text-xs text-nexus-ember">{getNewsErrorMessage(newsMeta)}</p> : null}
      {loading && !hasSnapshot ? (
        <LoadingCards count={8} height="h-52" className="xl:grid-cols-4" />
      ) : null}
      {hasSnapshot ? (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {assets.map((asset, index) => {
          const hasChange = asset.changeAvailable !== false;
          const positive = asset.change >= 0;
          return (
            <motion.div
              key={asset.symbol}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.035, duration: 0.3 }}
            >
              <Card className="h-full min-w-0">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle className="text-base">{asset.symbol}</CardTitle>
                      <p className="mt-1 break-words text-xs text-muted-foreground">{asset.name}</p>
                    </div>
                    <Badge variant={asset.category === "Crypto" ? "default" : "secondary"}>{asset.category}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <p className="break-words font-display text-2xl font-bold italic text-white tabular"><PriceTick asset={asset} /></p>
                    <div
                      className={cn(
                        "flex items-center gap-1 rounded-[2px] px-2 py-1 text-sm font-semibold",
                        !hasChange
                          ? "bg-white/10 text-muted-foreground"
                          : positive
                            ? "bg-nexus-good/10 text-nexus-good"
                            : "bg-nexus-danger/10 text-nexus-danger",
                      )}
                    >
                      {hasChange ? positive ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" /> : null}
                      {hasChange ? formatSigned(asset.change) : "24h n/a"}
                    </div>
                  </div>
                  <MarketStatus asset={asset} className="mt-2" />
                  <MarketChart data={asset.series} className="mt-3" />
                  <p className="mt-3 min-h-10 text-xs leading-5 text-muted-foreground">{asset.note}</p>
                </CardContent>
              </Card>
            </motion.div>
          );
          })}
        </div>
      ) : null}
    </section>
  );
}

function getCachedSnapshotState(): SnapshotState {
  const marketResponse = getCachedMarketsData();
  const cryptoResponse = getCachedCryptoData();
  const newsResponse = getCachedNewsData();

  return {
    assets: marketResponse ? mergeLiveCryptoAssets(marketResponse.data.assets, cryptoResponse?.data.assets ?? []) : [],
    cryptoMeta: cryptoResponse?.meta ?? null,
    marketMeta: marketResponse?.meta ?? null,
    newsMeta: newsResponse?.meta ?? null,
  };
}

/**
 * Grid order: indices, then live crypto, then everything else. Crypto only ever comes from the crypto
 * feed; any crypto rows in the markets feed (older server, or local sample data) are dropped so a
 * sample price can never stand in for a live one.
 */
function mergeLiveCryptoAssets(marketAssetsSnapshot: MarketAsset[], cryptoAssets: MarketAsset[]) {
  const nonCrypto = marketAssetsSnapshot.filter((asset) => asset.category !== "Crypto");
  const liveCrypto = cryptoAssets.filter((asset) => asset.fallback !== true && asset.source !== "mock");
  const indices = nonCrypto.filter((asset) => asset.category === "Index");
  const rest = nonCrypto.filter((asset) => asset.category !== "Index");
  return [...indices, ...liveCrypto, ...rest];
}








function getMarketErrorMessage(meta: ApiMeta) {
  if (meta.error?.startsWith("Backend request failed") || meta.error?.includes("Failed to fetch")) {
    return "Prices couldn't load. Showing the last saved data until they are back.";
  }

  return "Prices couldn't load. Showing the last saved data until they are back.";
}

function getCryptoErrorMessage(meta: ApiMeta) {
  if (meta.error?.startsWith("Backend request failed") || meta.error?.includes("Failed to fetch")) {
    return "Crypto prices couldn't load. Showing the last saved data until they are back.";
  }

  return "Crypto prices couldn't load. Showing the last saved data until they are back.";
}

function getNewsErrorMessage(meta: ApiMeta) {
  if (meta.error?.startsWith("Backend request failed") || meta.error?.includes("Failed to fetch")) {
    return "News couldn't load. Showing the last saved data until it is back.";
  }

  return "News couldn't load. Showing the last saved data until it is back.";
}
