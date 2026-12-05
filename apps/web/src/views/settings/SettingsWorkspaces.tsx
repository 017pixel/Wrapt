import { Card } from "../../components/Card";
import { WorkspaceRegistryView } from "../../components/workspaces/WorkspaceRegistryView";

export function SettingsWorkspaces() {
  return (
    <div id="settings-workspaces">
      <Card title="Workspaces">
        <WorkspaceRegistryView />
      </Card>
    </div>
  );
}
