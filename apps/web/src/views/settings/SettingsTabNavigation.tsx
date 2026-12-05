import { TabBar } from "../../components/TabBar";
import { settingsTabGroups, settingsTabs, type VisibleSettingsTabId } from "./settingsTabs";

interface SettingsTabNavigationProps {
  readonly activeId: VisibleSettingsTabId;
  readonly onSelect: (id: VisibleSettingsTabId) => void;
}

export function SettingsTabNavigation({ activeId, onSelect }: SettingsTabNavigationProps) {
  return (
    <nav aria-label="Einstellungsbereiche">
      <label className="settings-mobile-navigation">Bereich
        <select className="quiet-button" value={activeId} onChange={(event) => onSelect(event.target.value as VisibleSettingsTabId)}>
          {settingsTabGroups.map((group) => <optgroup key={group.id} label={group.label}>
            {settingsTabs.filter((tab) => tab.group === group.label).map((tab) => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
          </optgroup>)}
        </select>
      </label>
      <div className="settings-tab-navigation">
      {settingsTabGroups.map((group) => {
        const items = settingsTabs
          .filter((tab) => tab.group === group.label)
          .map(({ id, label }) => ({ id, label }));

        return (
          <section key={group.id} className="settings-tab-group">
            <TabBar
              label={`${group.label} Einstellungen`}
              items={items}
              activeId={activeId}
              onSelect={onSelect}
            />
          </section>
        );
      })}
      </div>
    </nav>
  );
}
