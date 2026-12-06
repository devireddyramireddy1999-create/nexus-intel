import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Activity, BarChart3, BrainCircuit, Briefcase, ChartCandlestick, Globe2, Home, Landmark, Settings } from "lucide-react";
import { AccessGate } from "@/components/auth/AccessGate";
import { AppShell } from "@/components/layout/AppShell";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { DashboardPage } from "@/pages/DashboardPage";
import type { NavItem, PageKey } from "@/types/intel";

// The dashboard ships in the first download; every other page is its own small file, fetched on
// first visit and prefetched once the app is idle, so switching pages still feels instant.
const pageLoaders = {
  markets: () => import("@/pages/MarketsPage").then((m) => ({ default: m.MarketsPage })),
  business: () => import("@/pages/BusinessPage").then((m) => ({ default: m.BusinessPage })),
  geopolitics: () => import("@/pages/GeopoliticsPage").then((m) => ({ default: m.GeopoliticsPage })),
  crypto: () => import("@/pages/CryptoPage").then((m) => ({ default: m.CryptoPage })),
  "ai-tech": () => import("@/pages/AITechPage").then((m) => ({ default: m.AITechPage })),
  reports: () => import("@/pages/ReportsPage").then((m) => ({ default: m.ReportsPage })),
  settings: () => import("@/pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
};
const MarketsPage = lazy(pageLoaders.markets);
const BusinessPage = lazy(pageLoaders.business);
const GeopoliticsPage = lazy(pageLoaders.geopolitics);
const CryptoPage = lazy(pageLoaders.crypto);
const AITechPage = lazy(pageLoaders["ai-tech"]);
const ReportsPage = lazy(pageLoaders.reports);
const SettingsPage = lazy(pageLoaders.settings);

// The first five are the phone's bottom bar; the rest live in the menu.
const navItems: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: Home },
  { key: "markets", label: "Markets", icon: ChartCandlestick },
  { key: "business", label: "Business", icon: Briefcase },
  { key: "crypto", label: "Crypto", icon: Activity },
  { key: "geopolitics", label: "Geopolitics", icon: Globe2 },
  { key: "ai-tech", label: "AI & Tech", icon: BrainCircuit },
  { key: "reports", label: "Reports", icon: BarChart3 },
  { key: "settings", label: "Settings", icon: Settings },
];

function App() {
  const [activePage, setActivePage] = useState<PageKey>("dashboard");

  // Prefetch the other pages after the first screen has settled.
  useEffect(() => {
    const prefetch = () => Object.values(pageLoaders).forEach((load) => void load());
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
    const id = idle ? idle(prefetch, { timeout: 4000 }) : window.setTimeout(prefetch, 2500);
    return () => {
      if (!idle) window.clearTimeout(id);
    };
  }, []);

  const page = useMemo(() => {
    switch (activePage) {
      case "markets":
        return <MarketsPage />;
      case "business":
        return <BusinessPage />;
      case "geopolitics":
        return <GeopoliticsPage />;
      case "crypto":
        return <CryptoPage />;
      case "ai-tech":
        return <AITechPage />;
      case "reports":
        return <ReportsPage />;
      case "settings":
        return <SettingsPage />;
      case "dashboard":
      default:
        return <DashboardPage />;
    }
  }, [activePage]);

  return (
    <AccessGate>
      <AppShell
        activePage={activePage}
        navItems={navItems}
        onNavigate={setActivePage}
        statusIcon={Landmark}
      >
        <Suspense fallback={<PageSkeleton />}>{page}</Suspense>
      </AppShell>
    </AccessGate>
  );
}

export default App;
