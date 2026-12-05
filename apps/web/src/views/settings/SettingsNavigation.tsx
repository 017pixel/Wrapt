import { SettingsShortcuts } from "./SettingsShortcuts";
import { useMemo } from "react";
import type { DashboardConfig } from "@wrapt/contracts";
import { Card } from "../../components/Card";
import { useNavigationRegistry } from "../../extensions/useNavigationRegistry";
import { useDashboardPreferences, useDashboardSections } from "../../stores/dashboardPreferences";
import { allPageRoutes, useSidebarPreferences } from "../../stores/sidebarPreferences";
import { useDashboardSectionDrag } from "./useDashboardSectionDrag";

export function SettingsNavigation({ config }: { config: DashboardConfig | undefined }) {
  return (
    <div id="settings-navigation">
      <SettingsShortcuts />
      <div id="settings-navigation-dashboard">
        <Card title="Dashboard">
          <DashboardSectionToggles config={config} />
        </Card>
      </div>
      <div id="settings-navigation-pages">
        <Card title="Seiten-Sichtbarkeit">
          <PageVisibilityToggles />
        </Card>
      </div>
    </div>
  );
}

function DashboardSectionToggles({ config }: { config: DashboardConfig | undefined }) {
  const toggleSection = useDashboardPreferences((state) => state.toggleSection);
  const moveSectionBefore = useDashboardPreferences((state) => state.moveSectionBefore);
  const hiddenSections = useDashboardPreferences((state) => state.hiddenSections);
  const sectionOrder = useDashboardPreferences((state) => state.sectionOrder);
  const sections = useDashboardSections();
  const knownSections = new Map(sections.map((entry) => [entry.section, entry]));
  const orderedSections = [
    ...sectionOrder.flatMap((section) => {
      const entry = knownSections.get(section);
      return entry ? [entry] : [];
    }),
    ...sections.filter((entry) => !sectionOrder.includes(entry.section)),
  ];
  const drag = useDashboardSectionDrag({
    sections: orderedSections.map((entry) => entry.section),
    moveBefore: moveSectionBefore,
  });

  return (
    <div className="dashboard-settings-toggle-list">
      <div className="dashboard-settings-rows" role="list" aria-label="Dashboard-Bereiche">
        {orderedSections.map(({ section, label }) => {
          const allowed = config?.sections[section] ?? true;
          const enabled = allowed && !hiddenSections.has(section);
          const dropPosition = drag.target?.section === section
            ? drag.target.after ? "after" : "before"
            : undefined;
          return (
            <div
              key={section}
              role="listitem"
              className="dashboard-settings-row"
              data-dashboard-section={section}
              data-dragging={drag.dragging === section ? "true" : undefined}
              data-drop-position={dropPosition}
            >
              <button
                type="button"
                className="dashboard-settings-drag"
                draggable={false}
                aria-label={`${label} ziehen, um die Reihenfolge zu ändern`}
                aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                title={`${label} ziehen oder Alt + ↑/↓`}
                onPointerDown={(event) => drag.onPointerDown(event, section)}
                onPointerMove={drag.onPointerMove}
                onPointerUp={drag.onPointerUp}
                onPointerCancel={drag.onPointerCancel}
                onLostPointerCapture={drag.onLostPointerCapture}
                onKeyDown={(event) => drag.onKeyDown(event, section)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <circle cx="9" cy="6" r="1.25" />
                  <circle cx="15" cy="6" r="1.25" />
                  <circle cx="9" cy="12" r="1.25" />
                  <circle cx="15" cy="12" r="1.25" />
                  <circle cx="9" cy="18" r="1.25" />
                  <circle cx="15" cy="18" r="1.25" />
                </svg>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label={label}
                className="settings-toggle-row dashboard-settings-toggle-row"
                disabled={!allowed}
                onClick={() => toggleSection(section)}
                title={!allowed ? "Dieser Bereich ist in der zentralen Config deaktiviert" : undefined}
              >
                <span className="dashboard-settings-toggle-copy">
                  <strong>{label}</strong>
                </span>
                <span
                  className={`settings-toggle-switch ${enabled ? "is-on" : ""} ${!allowed ? "is-locked" : ""}`}
                  aria-hidden="true"
                >
                  <span className="settings-toggle-thumb" />
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PageVisibilityToggles() {
  const togglePage = useSidebarPreferences((state) => state.togglePage);
  const hiddenPages = useSidebarPreferences((state) => state.hiddenPages);
  const navigation = useNavigationRegistry();
  const labels = useMemo(
    () => new Map(
      navigation.items.flatMap((item) => item.value.runtime.legacyVisibilityKey === undefined
        ? []
        : [[item.value.runtime.legacyVisibilityKey, item.value.contribution.label] as const]),
    ),
    [navigation],
  );

  return (
    <div className="space-y-1">
      {allPageRoutes.filter((page) => labels.has(page)).map((page) => {
        const isLocked = page === "settings";
        const isHidden = !isLocked && hiddenPages.has(page);
        const label = labels.get(page) ?? page;
        return (
          <button
            key={page}
            type="button"
            role="switch"
            aria-checked={!isHidden}
            aria-label={label}
            className="settings-toggle-row"
            disabled={isLocked}
            onClick={() => togglePage(page)}
            title={isLocked ? "Diese Seite bleibt immer sichtbar" : undefined}
          >
            <span className="text-[13px] text-text">{label}</span>
            <span
              className={`settings-toggle-switch ${isHidden ? "" : "is-on"} ${isLocked ? "is-locked" : ""}`}
              aria-hidden="true"
            >
              <span className="settings-toggle-thumb" />
            </span>
          </button>
        );
      })}
    </div>
  );
}
