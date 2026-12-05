import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProviderUsage, UsageForecast, UsageRange, UsageWindow } from "@wrapt/contracts";
import { useMemo, useRef, useState, useEffect } from "react";
import { ActivityIcon, ClockIcon, CoinsIcon, DatabaseIcon, EyeOffIcon, NutzungIcon, PlusIcon, RefreshIcon, WarningIcon } from "../components/icons";
import { QueryBoundary } from "../components/QueryBoundary";
import { apiClient } from "../lib/apiClient";
import { formatUsageReset } from "../lib/usage";
import { wraptQueries } from "../lib/queryOptions";
import { TabBar } from "../components/TabBar";
import { useRouteActivity } from "../lib/routeActivity";
import { useHashTab } from "../lib/hashTabs";
import { useUsagePreferences } from "../stores/usagePreferences";
import { formatUsageCost, usageCurrency } from "../lib/usageMoney";
import { UsageOverview } from "../components/usage/UsageOverview";
import { UsageAccountsTab } from "../components/usage/UsageAccountsTab";
import { UsageHistoryChart } from "../components/usage/UsageHistoryChart";
import { UsageBreakdownPanels } from "../components/usage/UsageBreakdownPanels";
import "./usage-range-summary.css";

type Tab = "overview" | "history" | "breakdown" | "accounts";
const tabs: Array<{ id: Tab; label: string }> = [
  { id: "overview", label: "Übersicht" },
  { id: "history", label: "Verlauf" },
  { id: "breakdown", label: "Projekte & Modelle" },
  { id: "accounts", label: "Accounts" },
];
const TAB_HASH_PREFIX = "nutzung:";
const ranges: UsageRange[] = ["7d", "30d", "90d", "365d", "all"];
const rangeLabel: Record<UsageRange, string> = { "7d": "7 T", "30d": "30 T", "90d": "90 T", "365d": "365 T", all: "Gesamt" };
const number = new Intl.NumberFormat("de-DE", { notation: "compact", maximumFractionDigits: 1 });

function providerName(provider: "codex" | "claude" | "opencode"): string {
  return provider === "codex" ? "Codex" : provider === "claude" ? "Claude Code" : "OpenCode Go";
}

function windowLabel(window: UsageWindow): string {
  return window.windowMinutes === 43_200 ? "Monatslimit" : window.label;
}

function WindowCard({ window }: { window: UsageWindow }) {
  return (
    <article className="usage-window">
      <div className="usage-window-heading">
        <div>
          <p className="usage-window-label">{windowLabel(window)}</p>
          <div className="usage-window-reset"><ClockIcon className="h-3.5 w-3.5" /><span>{formatUsageReset(window.resetsAt)}</span></div>
        </div>
        <div className="usage-window-value"><strong>{window.remainingPercent}%</strong><span>verbleibend</span></div>
      </div>
      <div className="usage-meter" role="progressbar" aria-valuenow={window.usedPercent} aria-valuemin={0} aria-valuemax={100}>
        <span className="usage-meter-fill" style={{ width: `${window.usedPercent}%` }} />
      </div>
      <p className="usage-window-used">{window.usedPercent}% verbraucht</p>
    </article>
  );
}

function ForecastCard({ forecast }: { forecast: UsageForecast }) {
  const provider = providerName(forecast.providerId);
  const projection = forecast.reachesLimitAt
    ? `Limit voraussichtlich ${new Date(forecast.reachesLimitAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}`
    : `${Math.round(Math.min(100, forecast.predictedUsedPercentAtReset))}% Verbrauch zum Reset`;
  return (
    <article>
      <ClockIcon />
      <div>
        <strong>{provider} · {forecast.accountLabel} · {forecast.windowLabel}</strong>
        <p>{forecast.message}</p>
        <small>{projection} · Reset {new Date(forecast.resetsAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · {forecast.sampleCount} Messpunkte · Konfidenz {forecast.confidence}</small>
      </div>
    </article>
  );
}

function ProviderCards({ providers }: { providers: ProviderUsage[] }) {
  return (
    <div className="usage-providers">
      {providers.map((provider) => (
        <section className="usage-provider" key={provider.providerId}>
          <header className="usage-provider-heading">
            <div><h2 className="usage-provider-title">{provider.providerName}</h2></div>
          </header>
          {provider.error ? (
            provider.status === "disabled"
              ? <p className="usage-disabled-note"><EyeOffIcon className="h-4 w-4" />{provider.error.message}</p>
              : <div className="usage-alert"><WarningIcon className="h-4 w-4" />{provider.error.message}</div>
          ) : null}
          <div className="usage-accounts">
            {provider.accounts.map((account) => (
              <section className="usage-account" key={account.id}>
                <header className="usage-account-heading">
                  <p className="usage-account-name">{account.email ?? account.label}</p>
                  {account.plan ? <span className="usage-account-plan">{account.plan}</span> : null}
                </header>
                <div className="usage-windows">
                  {account.windows.map((window) => <WindowCard key={window.id} window={window} />)}
                </div>
              </section>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// Die Provider-Karten zeigen zusätzlich die einzelnen Limitfenster je Account.

function Kpis({ data, activeDays, currency }: { data: { totals: { todayTokens: number; totalTokens: number; totalCost: number } }; activeDays: number; currency: ReturnType<typeof usageCurrency> }) {
  return (
    <section className="usage-kpis">
      <article><ActivityIcon /><span>Tokens heute</span><strong>{number.format(data.totals.todayTokens)}</strong></article>
      <article><DatabaseIcon /><span>Tokens im Zeitraum</span><strong>{number.format(data.totals.totalTokens)}</strong></article>
      <article><CoinsIcon /><span>Kosten im Zeitraum</span><strong>{formatUsageCost(data.totals.totalCost, currency)}</strong></article>
      <article><NutzungIcon /><span>Aktive Tage</span><strong>{activeDays}</strong></article>
    </section>
  );
}

export function Usage() {
  const routeActive = useRouteActivity();
  const [tab, setTab] = useHashTab(tabs.map((item) => item.id) as Tab[], TAB_HASH_PREFIX, "overview");
  const [range, setRange] = useState<UsageRange>("30d");
  const [pendingRange, setPendingRange] = useState<UsageRange | null>(null);
  const [accountAddOpen, setAccountAddOpen] = useState(false);
  const client = useQueryClient();
  const query = useQuery({ ...wraptQueries.usageDashboard(range), enabled: routeActive });
  const currency = usageCurrency(query.data?.currency);

  // Zeitraumwechsel erst anzeigen, wenn die neue Auswertung im Cache liegt.
  // So bleibt der alte, noch gültige Chart stehen, statt kurz einen Skeleton
  // oder die Zahlen des vorherigen Zeitraums unter dem neuen Label zu zeigen.
  const changeRange = async (next: UsageRange) => {
    if (next === range || pendingRange !== null) return;
    setPendingRange(next);
    try {
      await client.fetchQuery({ ...wraptQueries.usageDashboard(next), staleTime: 0 });
    } catch {
      // Der eigentliche Query zeigt den Fehler nach dem Wechsel verständlich an.
    }
    setRange(next);
    setPendingRange(null);
  };
  // Der Sync läuft auf dem Server im Hintergrund: Die Mutation antwortet sofort
  // mit dem aktuellsten Stand, danach lädt die Seite nach. Die Limitdaten sind
  // meist deutlich früher fertig als die Auswertung und werden deshalb getrennt
  // nachgeladen, sobald `liveRunning` endet.
  const [backgroundSyncing, setBackgroundSyncing] = useState(false);
  const [limitsSyncing, setLimitsSyncing] = useState(false);
  const liveRefreshApplied = useRef(false);
  const sync = useMutation({
    mutationFn: () => apiClient.syncUsage(),
    onSuccess: () => { liveRefreshApplied.current = false; void client.invalidateQueries({ queryKey: ["usage"], exact: true }); setLimitsSyncing(true); setBackgroundSyncing(true); },
  });
  const { mutate: syncUsage } = sync;
  useEffect(() => {
    if (!backgroundSyncing) return;
    let active = true;
    const poll = async () => {
      try {
        const status = await apiClient.usageSyncStatus();
        if (!active) return;
        if (!status.liveRunning && !liveRefreshApplied.current) {
          liveRefreshApplied.current = true;
          setLimitsSyncing(false);
          void client.invalidateQueries({ queryKey: ["usage"] });
        }
        if (!status.running) {
          setLimitsSyncing(false);
          setBackgroundSyncing(false);
          void client.invalidateQueries({ queryKey: ["usage"] });
        }
      } catch { /* beim nächsten Poll erneut versuchen */ }
    };
    void poll();
    const timer = setInterval(() => void poll(), 1500);
    return () => { active = false; clearInterval(timer); };
  }, [backgroundSyncing, client]);
  const timelineQuery = useQuery({ ...wraptQueries.usageTimeline(), enabled: routeActive && tab === "overview" });
  const codexResetHistoryQuery = useQuery({ ...wraptQueries.codexResetHistory(), enabled: routeActive && tab === "overview" });
  const autoSynced = useRef(false);
  const syncingRef = useRef(false);
  syncingRef.current = sync.isPending || backgroundSyncing;
  useEffect(() => {
    if (!routeActive) { autoSynced.current = false; return; }
    if (autoSynced.current || syncingRef.current) return;
    autoSynced.current = true;
    syncUsage();
  }, [routeActive, syncUsage]);
  const prefs = useUsagePreferences();
  const activeDays = useMemo(() => query.data?.daily.filter((day) => day.totalTokens > 0).length ?? 0, [query.data]);
  const syncing = sync.isPending || backgroundSyncing || limitsSyncing;

  return (
    <div className="page-scroll usage-scroll">
      <div className="page-frame usage-page">
        <header className="usage-hero"><h1>Nutzung und Limits</h1></header>
        <div className="usage-tab-row">
          <TabBar label="Nutzungsbereiche" items={tabs} activeId={tab} onSelect={setTab} />
          <div className={tab === "accounts" ? "account-tab-actions is-accounts" : "account-tab-actions"}>
            <button
              type="button"
              className="icon-button usage-sync-button"
              disabled={syncing}
              aria-busy={syncing}
              aria-label="Synchronisieren"
              title="Synchronisieren"
              onClick={() => {
                syncUsage();
                if (tab === "accounts") void client.invalidateQueries({ queryKey: ["accounts"] });
              }}
            >
              <RefreshIcon className={syncing ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            </button>
            {tab === "accounts" ? (
              <button type="button" className="quiet-button-primary" onClick={() => setAccountAddOpen(true)}><PlusIcon className="h-4 w-4" />Account hinzufügen</button>
            ) : null}
          </div>
        </div>

        <div className="usage-tab-panel">
          {tab !== "accounts" ? (
            <QueryBoundary {...query} loadingLabel="Statistiken werden geladen…">
              {(data) => (
                <>
                  {(tab === "history" || tab === "breakdown") ? (
                    <div className="usage-range-row">
                      <div className="usage-range">
                        {ranges.map((item) => (
                          <button
                            className={range === item ? "is-active" : ""}
                            key={item}
                            disabled={pendingRange !== null}
                            aria-busy={pendingRange === item}
                            onClick={() => void changeRange(item)}
                          >
                            {rangeLabel[item]}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {tab === "overview" ? (
                    <>
                      {prefs.showUsageKpis ? <Kpis data={data} activeDays={activeDays} currency={currency} /> : null}
                      <QueryBoundary {...timelineQuery} loadingLabel="Limits werden geladen…">
                        {(timeline) => (
                          <UsageOverview
                            timeline={timeline}
                            codexResetHistory={{ data: codexResetHistoryQuery.data, isPending: codexResetHistoryQuery.isPending, isError: codexResetHistoryQuery.isError }}
                          />
                        )}
                      </QueryBoundary>
                      {prefs.showDetailedProviderCards ? <ProviderCards providers={data.live.providers.filter((provider) => provider.status !== "disabled")} /> : null}
                      {prefs.showForecasts ? (
                        <section className="usage-forecast">
                          <div className="usage-section-heading"><div><p className="usage-provider-kicker">Vorausschau</p><h2>Limitprognosen</h2></div></div>
                          {data.forecasts.length
                            ? data.forecasts.map((forecast) => <ForecastCard key={`${forecast.providerId}-${forecast.accountId}-${forecast.windowId}`} forecast={forecast} />)
                            : <p className="usage-empty">Mindestens drei Messpunkte desselben aktuellen Limitfensters werden für eine Prognose benötigt.</p>}
                        </section>
                      ) : null}
                    </>
                  ) : null}

                  {tab === "history" ? (
                    <section className="usage-chart-card">
                      <div className="usage-section-heading"><div><p className="usage-provider-kicker">Zeitreihe</p><h2>Tokens nach Tag</h2></div></div>
                      <UsageHistoryChart data={data.daily} range={range} currency={currency} />
                      <div className="usage-projection">
                        <span>30-Tage-Hochrechnung</span>
                        <strong>{number.format(data.totals.projected30DayTokens)} Tokens · {formatUsageCost(data.totals.projected30DayCost, currency)}</strong>
                      </div>
                    </section>
                  ) : null}

                  {tab === "breakdown" ? (
                    <>
                      <section className="usage-range-total" aria-label="Gesamtkosten im ausgewählten Zeitraum">
                        <div>
                          <strong>Gesamt über alle Projekte und Modelle</strong>
                          <span>{range === "all" ? "Gesamt" : `Letzte ${range.replace("d", " Tage")}`} · Codex, Claude Code und OpenCode</span>
                        </div>
                        <div><strong>{formatUsageCost(data.totals.totalCost, currency)}</strong><span>{number.format(data.totals.totalTokens)} Tokens</span></div>
                      </section>
                      <UsageBreakdownPanels range={range} projectRange={data.projectRange} projects={data.projects} models={data.models} currency={currency} />
                    </>
                  ) : null}
                </>
              )}
            </QueryBoundary>
          ) : <UsageAccountsTab addOpen={accountAddOpen} onAddOpen={setAccountAddOpen} />}
        </div>
      </div>
    </div>
  );
}
