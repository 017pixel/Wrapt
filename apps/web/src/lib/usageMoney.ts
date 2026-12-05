import type { UsageCurrency } from "@wrapt/contracts";

/**
 * Kosten aus den Usage-Quellen sind US-Dollar. Angezeigt wird Euro mit dem
 * serverseitig konfigurierten Kurs (`usage.eurPerUsd`), damit alle Flächen
 * denselben Wert zeigen und die Umrechnung an einer Stelle dokumentiert ist.
 */
export const fallbackUsageCurrency: UsageCurrency = { code: "EUR", eurPerUsd: 0.92584 };

const euroFormatter = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 2,
});

export function usageCurrency(currency?: UsageCurrency | null): UsageCurrency {
  return currency ?? fallbackUsageCurrency;
}

export function formatUsageCost(usd: number, currency: UsageCurrency): string {
  return euroFormatter.format(usd * currency.eurPerUsd);
}
