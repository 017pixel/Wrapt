import { useEffect, useRef, useState } from "react";
import type { TimelineLane } from "../../lib/quotaTimeline";
import { useUsagePreferences, type UsagePreferences } from "../../stores/usagePreferences";
import { CloseIcon, FilterIcon } from "../icons";

const providerName: Record<TimelineLane["providerId"], string> = {
  codex: "Codex",
  claude: "Claude Code",
  opencode: "OpenCode Go",
};

export interface UsageFiltersProps {
  /** Alle bekannten Lanes (vor dem Filtern), für Account-Optionen. */
  lanes: TimelineLane[];
  prefs: UsagePreferences;
}

const toggleOptions = [
  ["onlyActive", "Nur aktive Accounts", "Aktiv"],
  ["onlyProblematic", "Nur problematische Accounts", "Problematisch"],
  ["hideAccountsWithoutData", "Accounts ohne Daten ausblenden", "Ohne Daten"],
] as const;

export function UsageFilters({ lanes, prefs }: UsageFiltersProps) {
  const store = useUsagePreferences();
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [panelMaxHeight, setPanelMaxHeight] = useState<number | undefined>(undefined);
  const [hideOpen, setHideOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const hideTriggerRef = useRef<HTMLButtonElement>(null);
  const hideOpenRef = useRef(false);
  hideOpenRef.current = hideOpen;
  const activeCount = Number(prefs.providerFilter !== "all")
    + Number(prefs.onlyActive)
    + Number(prefs.onlyProblematic)
    + Number(prefs.hideAccountsWithoutData)
    + Number(prefs.hiddenAccountIds.length > 0);
  const hiddenCount = prefs.hiddenAccountIds.length;

  const reset = () => {
    store.set({ providerFilter: "all", onlyActive: false, onlyProblematic: false, hideAccountsWithoutData: false, hiddenAccountIds: [] });
    setHideOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("select, button")?.focus();
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (hideOpenRef.current) {
          setHideOpen(false);
          hideTriggerRef.current?.focus();
          return;
        }
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const toggleHidden = (accountId: string) => {
    const hidden = prefs.hiddenAccountIds.includes(accountId);
    store.set({
      hiddenAccountIds: hidden
        ? prefs.hiddenAccountIds.filter((id) => id !== accountId)
        : [...prefs.hiddenAccountIds, accountId],
    });
  };

  const sortedLanes = [...lanes].sort((a, b) => a.accountLabel.localeCompare(b.accountLabel, "de"));

  return (
    <div className="uf-shell" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="uf-trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          if (!open) {
            const rect = triggerRef.current?.getBoundingClientRect();
            if (rect) {
              const below = window.innerHeight - rect.bottom;
              const up = below < 520 && rect.top > below;
              setOpenUp(up);
              if (window.innerWidth > 640) {
                setPanelMaxHeight(Math.max(280, (up ? rect.top : below) - 24));
              } else {
                setPanelMaxHeight(undefined);
              }
            }
          }
          setOpen((value) => !value);
        }}
      >
        <FilterIcon className="h-4 w-4" />
        <span>Filter</span>
        {activeCount > 0 ? <span className="uf-trigger-count">{activeCount}</span> : null}
      </button>

      {open ? (
        <>
          <div className="uf-backdrop is-open" onPointerDown={() => setOpen(false)} />
          <div
            ref={panelRef}
            className={`uf-panel${openUp ? " is-up" : ""}`}
            style={panelMaxHeight ? { maxHeight: panelMaxHeight } : undefined}
            role="dialog"
            aria-modal="true"
            aria-label="Filter und Sortierung"
          >
            <header className="uf-panel-head">
              <strong>Filter</strong>
              <div className="uf-panel-head-actions">
                {activeCount > 0 ? <button type="button" className="uf-reset" onClick={reset}>Zurücksetzen</button> : null}
                <button type="button" className="icon-button" aria-label="Filter schließen" onClick={() => { setOpen(false); triggerRef.current?.focus(); }}>
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
            </header>

            <label className="uf-group">
              <span className="uf-group-label">Provider</span>
              <select
                value={prefs.providerFilter}
                onChange={(event) => store.set({ providerFilter: event.target.value as UsagePreferences["providerFilter"] })}
              >
                <option value="all">Alle Provider</option>
                {(["codex", "claude", "opencode"] as const).map((provider) => (
                  <option key={provider} value={provider}>{providerName[provider]}</option>
                ))}
              </select>
            </label>

            <label className="uf-group">
              <span className="uf-group-label">Sortierung</span>
              <select value={prefs.sortBy} onChange={(event) => store.set({ sortBy: event.target.value as UsagePreferences["sortBy"] })}>
                <option value="default">Aktiv zuerst, niedrigstes Limit</option>
                <option value="provider">Provider</option>
                <option value="name">Accountname</option>
                <option value="lowest">Niedrigstes Restlimit</option>
                <option value="nextReset">Nächster Reset</option>
                <option value="status">Status</option>
              </select>
            </label>

            <div className="uf-toggle-list">
              {toggleOptions.map(([key, ariaLabel, label]) => (
                <button
                  key={key}
                  type="button"
                  className="uf-toggle"
                  aria-label={ariaLabel}
                  aria-pressed={prefs[key]}
                  onClick={() => store.set({ [key]: !prefs[key] })}
                >
                  <span>{label}</span>
                  <span className={`uf-switch ${prefs[key] ? "is-on" : ""}`} aria-hidden="true"><span /></span>
                </button>
              ))}
            </div>

            {lanes.length > 1 ? (
              <div className="uf-hide-section">
                <button
                  type="button"
                  className="uf-hide-trigger"
                  ref={hideTriggerRef}
                  aria-expanded={hideOpen}
                  aria-label={`Accounts ausblenden${hiddenCount ? `, ${hiddenCount} ausgeblendet` : ""}`}
                  onClick={() => setHideOpen((value) => !value)}
                >
                  <span>Accounts ausblenden</span>
                  {hiddenCount ? <span className="uf-hide-count">{hiddenCount}</span> : null}
                </button>
                {hideOpen ? (
                  <div className="uf-hide-list-wrap" role="group" aria-label="Accounts ausblenden">
                    <header className="uf-hide-head">
                      <strong>Sichtbarkeit</strong>
                      {hiddenCount ? <button type="button" onClick={() => store.set({ hiddenAccountIds: [] })}>Alle einblenden</button> : null}
                    </header>
                    <ul className="uf-hide-list">
                      {sortedLanes.map((lane) => {
                        const hidden = prefs.hiddenAccountIds.includes(lane.accountId);
                        return (
                          <li key={lane.accountId}>
                            <label>
                              <input type="checkbox" checked={!hidden} onChange={() => toggleHidden(lane.accountId)} />
                              <span className="uf-hide-label">{lane.accountLabel}</span>
                              <span className="uf-hide-provider">{providerName[lane.providerId]}</span>
                              <span className={hidden ? "uf-hide-state is-hidden" : "uf-hide-state"}>{hidden ? "aus" : "an"}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
