import { ArrowDownRight, ArrowUpDown, ArrowUpRight, Plus, Star, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { MarketChart } from "@/components/charts/LazyMarketChart";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MoveButtons } from "@/components/ui/move-buttons";
import { MarketStatus } from "@/components/ui/market-status";
import { cn, formatSigned } from "@/lib/utils";
import { getWatchlistData } from "@/services/backendApi";
import { useRefreshKey } from "@/services/liveRefresh";
import {
  WATCHLIST_LIMIT,
  WATCHLIST_SUGGESTIONS,
  addToWatchlist,
  isValidSymbol,
  moveInWatchlist,
  normalizeSymbol,
  removeFromWatchlist,
  useWatchlist,
} from "@/services/watchlistService";
import { rememberWatchlistPrices } from "@/services/awayService";
import { PriceTick } from "@/components/ui/price-tick";
import type { MarketAsset } from "@/types/intel";

/** Symbols NEXUS already follows from dedicated feeds (on Yahoo, "BTC" etc. are funds, not the coins). */
const TRACKED_ELSEWHERE: Record<string, string> = {
  BTC: "Bitcoin is already tracked live on the Crypto page and in alerts.",
  ETH: "Ethereum is already tracked live on the Crypto page and in alerts.",
  SOL: "Solana is already tracked live on the Crypto page and in alerts.",
  SPX: "The S&P 500 is already tracked in your market snapshot.",
  NDX: "The Nasdaq 100 is already tracked in your market snapshot.",
  XAU: "Gold is already tracked in your market snapshot.",
  WTI: "Oil is already tracked in your market snapshot.",
  USDINR: "USD/INR is already tracked in your market snapshot.",
};

type WatchlistPanelProps = {
  /** Compact: smaller cards for the dashboard tab. */
  compact?: boolean;
  /** Arrange mode: each card shows buttons to move it earlier or later. */
  arranging?: boolean;
  /** Shows an Arrange button beside the heading (the Markets page uses it to reorder the whole page). */
  onArrange?: () => void;
};

export function WatchlistPanel({ compact = false, arranging = false, onArrange }: WatchlistPanelProps) {
  const symbols = useWatchlist();
  const reduceMotion = useReducedMotion();
  const refreshKey = useRefreshKey("markets");
  const [assets, setAssets] = useState<Record<string, MarketAsset>>({});
  const [unknown, setUnknown] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");
  const symbolsKey = symbols.join(",");

  useEffect(() => {
    if (!symbols.length) return;
    let active = true;
    getWatchlistData(symbols)
      .then((response) => {
        if (!active) return;
        setAssets((previous) => {
          const next = { ...previous };
          response.data.assets.forEach((asset) => {
            next[asset.symbol] = asset;
          });
          return next;
        });
        setUnknown(response.data.unknown);
        rememberWatchlistPrices(response.data.assets);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
    // symbolsKey stands in for the array; refreshKey re-fetches on the price clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolsKey, refreshKey]);

  // A symbol the server did not recognise is removed, with a note saying why.
  useEffect(() => {
    if (!unknown.length) return;
    unknown.forEach((symbol) => removeFromWatchlist(symbol));
    setMessage(
      `Couldn't find ${unknown.join(", ")}. Use the Yahoo Finance symbol, for example RELIANCE.NS for NSE or ^NSEI for Nifty 50.`,
    );
  }, [unknown]);

  const add = (raw: string) => {
    const symbol = normalizeSymbol(raw);
    if (!symbol) return;
    if (!isValidSymbol(symbol)) {
      setMessage("That doesn't look like a ticker symbol. Try something like NVDA, ^NSEI or RELIANCE.NS.");
      return;
    }
    if (TRACKED_ELSEWHERE[symbol]) {
      setMessage(TRACKED_ELSEWHERE[symbol]);
      return;
    }
    if (symbols.includes(symbol)) {
      setMessage(`${symbol} is already on your watchlist.`);
      return;
    }
    if (symbols.length >= WATCHLIST_LIMIT) {
      setMessage(`Your watchlist holds up to ${WATCHLIST_LIMIT} symbols. Remove one to add another.`);
      return;
    }
    addToWatchlist(symbol);
    setDraft("");
    setMessage("");
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    add(draft);
  };

  const suggestions = useMemo(() => WATCHLIST_SUGGESTIONS.filter((item) => !symbols.includes(item.symbol)), [symbols]);

  return (
    <section aria-labelledby="watchlist-title" className="min-w-0">
      <div className="mb-3 flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="flex w-full min-w-0 items-start justify-between gap-3 sm:w-auto">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
              <Star className="size-4" />
              Your watchlist
            </p>
            <h2 id="watchlist-title" className="mt-1 font-display text-xl font-semibold text-foreground">
              {symbols.length ? `${symbols.length} of ${WATCHLIST_LIMIT} followed` : "Follow what matters to you"}
            </h2>
          </div>
          {onArrange ? (
            <button
              type="button"
              onClick={onArrange}
              aria-label="Arrange: put the markets you care about first"
              className="flex h-8 shrink-0 items-center gap-1.5 border border-nexus-line px-2.5 font-display text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/60 hover:text-white"
            >
              <ArrowUpDown className="size-3.5" />
              Arrange
            </button>
          ) : null}
        </div>
        <form onSubmit={onSubmit} className="flex w-full min-w-0 gap-2 sm:w-auto">
          <label htmlFor={compact ? "watchlist-add-compact" : "watchlist-add"} className="sr-only">
            Add a symbol
          </label>
          <Input
            id={compact ? "watchlist-add-compact" : "watchlist-add"}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Add symbol, e.g. NVDA"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="h-10 min-w-0 flex-1 sm:w-56"
          />
          <Button type="submit" variant="secondary" disabled={!draft.trim()}>
            <Plus />
            Add
          </Button>
        </form>
      </div>

      {message ? <p className="mb-3 text-sm text-nexus-ember">{message}</p> : null}
      {failed && symbols.length ? (
        <p className="mb-3 text-sm text-nexus-ember">Watchlist prices couldn't load. NEXUS will try again on the next refresh.</p>
      ) : null}

      {!symbols.length ? (
        // Empty: one row of quick picks instead of a large card.
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-xs font-semibold text-muted-foreground">Quick add</span>
          {suggestions.map((item) => (
            <button
              key={item.symbol}
              type="button"
              onClick={() => add(item.symbol)}
              className="flex items-center gap-1 border border-nexus-line px-2.5 py-1 font-display text-xs font-semibold text-foreground transition-colors hover:border-primary/60"
            >
              <Plus className="size-3 text-muted-foreground" />
              {item.label}
            </button>
          ))}
        </div>
      ) : (
        <>
          {symbols.length < 4 && suggestions.length ? (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="font-display text-xs font-semibold text-muted-foreground">Quick add</span>
              {suggestions.map((item) => (
                <button
                  key={item.symbol}
                  type="button"
                  onClick={() => add(item.symbol)}
                  className="flex items-center gap-1 border border-nexus-line px-2.5 py-1 font-display text-xs font-semibold text-foreground transition-colors hover:border-primary/60"
                >
                  <Plus className="size-3 text-muted-foreground" />
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
          <div className={cn("grid min-w-0 gap-4 sm:grid-cols-2", compact ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
            {symbols.map((symbol, index) => (
              // layout="position": a moved card glides to its new place instead of jumping.
              <motion.div key={symbol} layout={reduceMotion ? false : "position"} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="min-w-0">
                <WatchlistCard
                  symbol={symbol}
                  asset={assets[symbol]}
                  compact={compact}
                  move={arranging && symbols.length > 1 ? { index, count: symbols.length } : undefined}
                />
              </motion.div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

type WatchlistCardProps = {
  symbol: string;
  asset?: MarketAsset;
  compact: boolean;
  move?: { index: number; count: number };
};

function WatchlistCard({ symbol, asset, compact, move }: WatchlistCardProps) {
  const positive = (asset?.change ?? 0) >= 0;

  return (
    <Card className={cn("h-full min-w-0", move && "border-primary/40")}>
      <CardContent className="pt-4 sm:pt-5">
        {move ? (
          <MoveButtons
            label={symbol}
            index={move.index}
            count={move.count}
            onMove={(delta) => moveInWatchlist(symbol, delta)}
            className="mb-3 justify-end border-b border-nexus-line pb-3"
          />
        ) : null}
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-white">{symbol}</p>
            <p className="truncate text-xs text-muted-foreground">{asset?.name ?? "Loading…"}</p>
          </div>
          <button
            type="button"
            onClick={() => removeFromWatchlist(symbol)}
            aria-label={`Remove ${symbol} from watchlist`}
            title="Remove"
            className="-mr-1 -mt-1 flex size-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {asset ? (
          <>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
              <p className="font-display text-2xl font-bold italic text-white tabular"><PriceTick asset={asset} /></p>
              <span
                className={cn(
                  "flex items-center gap-1 px-2 py-1 text-sm font-semibold",
                  positive ? "bg-nexus-good/10 text-nexus-good" : "bg-nexus-danger/10 text-nexus-danger",
                )}
              >
                {positive ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
                {formatSigned(asset.change)}
              </span>
            </div>
            <MarketStatus asset={asset} className="mt-1" />
            <MarketChart data={asset.series} className="mt-3" height={compact ? 80 : 96} />
            {!compact ? <p className="mt-2 text-xs leading-5 text-muted-foreground">{asset.note}</p> : null}
          </>
        ) : (
          <div className="mt-3 h-[124px] nexus-shimmer" aria-hidden />
        )}
      </CardContent>
    </Card>
  );
}
