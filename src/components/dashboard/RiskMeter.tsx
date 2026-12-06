import { useEffect, useState } from "react";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { getCachedNewsData, getNewsData, type ApiMeta } from "@/services/backendApi";
import type { RiskSignal } from "@/types/intel";
import { useRefreshKey } from "@/services/liveRefresh";
import { LoadingCards } from "@/components/ui/page-skeleton";
import { riskTextClass } from "@/lib/signalColors";

export function RiskMeter() {
  const [signals, setSignals] = useState<RiskSignal[]>(() => getCachedNewsData()?.data.riskSignals ?? []);
  const [meta, setMeta] = useState<ApiMeta | null>(() => getCachedNewsData()?.meta ?? null);
  const [loading, setLoading] = useState(true);

  const refreshKey = useRefreshKey("news");
  useEffect(() => {
    let active = true;

    getNewsData()
      .then((response) => {
        if (!active) return;
        setSignals(response.data.riskSignals);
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
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-muted-foreground">Risk Meter</p>
            <CardTitle className="mt-1">Global Risk Stack</CardTitle>
          </div>
          <ShieldAlert className="size-5 shrink-0 text-nexus-ember" />
        </div>
      </CardHeader>
      {meta?.error ? <p className="px-5 pb-3 text-xs text-nexus-ember">Risk data couldn't load. Showing the last saved data until it is back.</p> : null}
      <CardContent className="space-y-4">
        {loading && !signals.length ? <LoadingCards count={2} height="h-16" /> : null}
        {loading && signals.length ? <p className="text-sm text-muted-foreground">Last live snapshot — refreshing...</p> : null}
        {signals.map((signal) => (
          <div key={signal.label}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className={cn("size-4", riskTextClass(signal.value))} />
                <p className="text-sm font-medium text-foreground">{signal.label}</p>
              </div>
              <p className="text-sm text-muted-foreground">{signal.value}/100</p>
            </div>
            <Progress value={signal.value} tone="risk" />
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{signal.description}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
