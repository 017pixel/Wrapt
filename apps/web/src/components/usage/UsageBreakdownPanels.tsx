import type { UsageBreakdown, UsageCurrency } from "@wrapt/contracts";
import { formatUsageCost } from "../../lib/usageMoney";

const number = new Intl.NumberFormat("de-DE", { notation: "compact", maximumFractionDigits: 1 });

function Breakdown({ title, items, currency }: { title: string; items: UsageBreakdown[]; currency: UsageCurrency }) {
  const max = Math.max(1, ...items.map((item) => item.totalTokens));
  return (
    <section className="usage-breakdown">
      <h2>{title}</h2>
      {items.length ? items.slice(0, 12).map((item) => (
        <div className="usage-rank" key={item.id}>
          <div className="usage-rank-head"><span>{item.label}</span><strong>{number.format(item.totalTokens)}</strong></div>
          <div className="usage-rank-track"><span style={{ width: `${item.totalTokens / max * 100}%` }} /></div>
          <small>
            {formatUsageCost(item.totalCost, currency)}
            {item.quality !== "exact" ? ` · ${item.quality === "derived" ? "abgeleitet" : "nicht zugeordnet"}` : null}
          </small>
        </div>
      )) : <p className="usage-empty">Noch keine aufgeschlüsselten Daten verfügbar.</p>}
    </section>
  );
}

export function UsageBreakdownPanels({
  range,
  projectRange,
  projects,
  models,
  currency,
}: {
  range: string;
  projectRange: "365d" | "all";
  projects: UsageBreakdown[];
  models: UsageBreakdown[];
  currency: UsageCurrency;
}) {
  return (
    <div className="usage-breakdown-grid">
      <Breakdown
        title={projectRange === "all" ? "Projekte (alle Zeit)" : `Projekte (letzte ${projectRange.replace("d", " Tage")})`}
        items={projects}
        currency={currency}
      />
      <Breakdown
        title={range === "all" ? "Modelle (alle Zeit)" : "Modelle im gewählten Zeitraum"}
        items={models}
        currency={currency}
      />
    </div>
  );
}
