import { useEffect, useState } from "react";
import { Coins, Newspaper } from "lucide-react";
import { MarketChart } from "@/components/charts/LazyMarketChart";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatSigned } from "@/lib/utils";
import { getCachedCryptoData, getCachedNewsData, getCryptoData, getNewsData, type ApiMeta } from "@/services/backendApi";
import { useRefreshKey } from "@/services/liveRefresh";
import { Freshness } from "@/components/ui/freshness";
import { MarketStatus } from "@/components/ui/market-status";
import { LeadStory, StoryTile } from "@/components/news/StoryCards";
import { LoadingCards } from "@/components/ui/page-skeleton";
import { PriceTick } from "@/components/ui/price-tick";
import type { IntelligenceStory, MarketAsset } from "@/types/intel";

export function CryptoPage() {
  const [initialState] = useState(() => getCachedCryptoState());
  const [cryptoAssets, setCryptoAssets] = useState<MarketAsset[]>(initialState.assets);
  const [meta, setMeta] = useState<ApiMeta | null>(initialState.meta);
  const [loading, setLoading] = useState(true);

  const refreshKey = useRefreshKey("crypto");
  useEffect(() => {
    let active = true;

    getCryptoData()
      .then((response) => {
        if (!active) return;
        setCryptoAssets(response.data.assets);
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
    <>
      <PageHeader
        eyebrow="Crypto"
        title="Crypto Radar"
        description="Live Bitcoin, Ethereum and Solana prices, and the stories moving them."
        icon={Coins}
        badge={<Freshness feeds={["crypto"]} refreshable />}
      />
      {meta?.error ? <p className="mb-4 text-xs text-nexus-ember">{getCryptoErrorMessage(meta)}</p> : null}
      {loading && !cryptoAssets.length ? <LoadingCards className="mb-5" /> : null}
      <div className="grid gap-5 lg:grid-cols-3">
        {cryptoAssets.map((asset) => (
          <Card key={asset.symbol}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>{asset.name}</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">{asset.symbol}</p>
                </div>
                <Badge variant={asset.changeAvailable === false ? "secondary" : asset.change >= 0 ? "success" : "danger"}>
                  {asset.changeAvailable === false ? "24h n/a" : formatSigned(asset.change)}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <p className="font-display text-3xl font-bold italic text-white tabular"><PriceTick asset={asset} /></p>
              <MarketStatus asset={asset} className="mt-1" />
              <MarketChart data={asset.series} className="mt-3" />
              <p className="text-sm leading-6 text-muted-foreground">{asset.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <CryptoNews />
    </>
  );
}

/** Crypto headlines with photos from CoinDesk, Decrypt and The Block, under the live prices. */
function CryptoNews() {
  const refreshKey = useRefreshKey("news");
  const [stories, setStories] = useState<IntelligenceStory[]>(() => getCachedNewsData()?.data.stories ?? []);

  useEffect(() => {
    let active = true;
    getNewsData().then((response) => {
      if (active) setStories(response.data.stories);
    });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const crypto = stories
    .filter((story) => story.section === "Crypto")
    .sort((a, b) => b.confidence - a.confidence || Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""));
  if (!crypto.length) return null;

  return (
    <section aria-labelledby="crypto-news-title" className="mt-8 min-w-0">
      <div className="mb-3">
        <p className="flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
          <Newspaper className="size-4" />
          Crypto news
        </p>
        <h2 id="crypto-news-title" className="mt-1 font-display text-xl font-semibold text-foreground">
          What's moving crypto
        </h2>
      </div>
      <LeadStory story={crypto[0]} />
      {crypto.length > 1 ? (
        <div className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {crypto.slice(1, 7).map((story) => (
            <StoryTile key={story.id} story={story} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function getCachedCryptoState() {
  const cached = getCachedCryptoData();

  return {
    assets: cached?.data.assets ?? [],
    meta: cached?.meta ?? null,
  };
}



function getCryptoErrorMessage(meta: ApiMeta) {
  if (meta.error?.startsWith("Backend request failed") || meta.error?.includes("Failed to fetch")) {
    return "Crypto prices couldn't load. Showing the last saved data until they are back.";
  }

  return "Crypto prices couldn't load. Showing the last saved data until they are back.";
}
