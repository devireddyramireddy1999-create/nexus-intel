import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { MarketAsset } from "@/types/intel";

function numeric(asset: Pick<MarketAsset, "price" | "value">) {
  if (typeof asset.price === "number" && Number.isFinite(asset.price)) return asset.price;
  const parsed = Number(String(asset.value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/**
 * A price that flashes like a timing screen when it updates: green when it ticks up, red when it
 * ticks down, fading back over about a second. Nothing flashes on first load.
 */
export function PriceTick({ asset, className }: { asset: Pick<MarketAsset, "price" | "value">; className?: string }) {
  const value = numeric(asset);
  const previous = useRef(value);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = value;
    if (!Number.isFinite(before) || !Number.isFinite(value) || before === value) return;
    setFlash(value > before ? "up" : "down");
    const id = window.setTimeout(() => setFlash(null), 1100);
    return () => window.clearTimeout(id);
  }, [value]);

  return (
    <span
      className={cn(
        "-mx-1 inline-block px-1 transition-[background-color,color] duration-700 ease-out motion-reduce:transition-none",
        flash === "up" && "bg-nexus-good/20 text-nexus-good duration-100",
        flash === "down" && "bg-nexus-danger/20 text-nexus-danger duration-100",
        className,
      )}
    >
      {asset.value}
    </span>
  );
}
