import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DiscoveredAccount, ManagedAccount, UsageProviderId } from "@wrapt/contracts";
import { CloseIcon, KeyIcon, PlusIcon, WarningIcon } from "../icons";
import { apiClient } from "../../lib/apiClient";
import { wraptQueries } from "../../lib/queryOptions";
import { useRouteActivity } from "../../lib/routeActivity";
import { ConfirmDialog, ModalFrame, PromptDialog } from "../ModalDialog";
import { WebTerminal } from "../terminal/WebTerminal";
import { AccountList, type ExternalAccountRow } from "./AccountList";

const accountGroupOrder: UsageProviderId[] = ["codex", "claude", "opencode"];

function providerName(provider: UsageProviderId): string {
  return provider === "codex" ? "Codex" : provider === "claude" ? "Claude Code" : "OpenCode Go";
}

function groupedAccounts(accounts: DiscoveredAccount[]): Array<[UsageProviderId, DiscoveredAccount[]]> {
  return accountGroupOrder
    .map((provider) => [provider, accounts.filter((item) => item.provider === provider)] as [UsageProviderId, DiscoveredAccount[]])
    .filter(([, items]) => items.length > 0);
}

export function UsageAccountsTab({ addOpen, onAddOpen }: { addOpen: boolean; onAddOpen: (open: boolean) => void }) {
  const routeActive = useRouteActivity();
  const client = useQueryClient();
  const accounts = useQuery({ ...wraptQueries.accounts(), enabled: routeActive });
  const discovered = useQuery({ ...wraptQueries.discoveredAccounts(), enabled: routeActive });
  const live = useQuery({ ...wraptQueries.usage(), enabled: routeActive });
  const [provider, setProvider] = useState<UsageProviderId>("codex");
  const [label, setLabel] = useState("");
  const [path, setPath] = useState("");
  const [login, setLogin] = useState<ManagedAccount | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [renameAccount, setRenameAccount] = useState<ManagedAccount | null>(null);
  const [removeAccount, setRemoveAccount] = useState<ManagedAccount | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const refresh = () => void Promise.all([
    client.invalidateQueries({ queryKey: ["accounts"] }),
    client.invalidateQueries({ queryKey: ["usage"] }),
  ]);
  const create = useMutation({
    mutationFn: () => apiClient.createAccount({ provider, label, profilePath: path || undefined, source: "local" }),
    onSuccess: () => { setLabel(""); setPath(""); onAddOpen(false); setNotice("Das lokale Profil wurde registriert."); refresh(); },
    onError: (error) => setNotice(error instanceof Error ? error.message : "Account konnte nicht hinzugefügt werden."),
  });
  const register = useMutation({
    mutationFn: (item: DiscoveredAccount) => apiClient.createAccount({ provider: item.provider, label: item.label, profilePath: item.profilePath, source: "local" }),
    onSuccess: () => { setNotice("Das gefundene Profil wurde registriert."); refresh(); },
    onError: (error) => setNotice(error instanceof Error ? error.message : "Profil konnte nicht registriert werden."),
  });
  const startLogin = useMutation({
    mutationFn: () => apiClient.startLogin({ provider, label }),
    onSuccess: (value) => { if (value?.account) setLogin(value.account); setNotice(null); refresh(); },
    onError: (error) => setNotice(error instanceof Error ? error.message : "Anmeldung konnte nicht gestartet werden."),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { label?: string; enabled?: boolean } }) => apiClient.updateAccount(id, body),
    onSuccess: () => { setNotice("Account wurde aktualisiert."); refresh(); },
    onError: (error) => setNotice(error instanceof Error ? error.message : "Account konnte nicht aktualisiert werden."),
  });
  const remove = useMutation({
    mutationFn: (account: ManagedAccount) => apiClient.deleteAccount(account.id),
    onSuccess: (_value, account) => {
      if (login?.id === account.id) setLogin(null);
      setRemoveError(null);
      setRemoveAccount(null);
      setNotice(`${account.label} wurde aus Wrapt und CodexBar entfernt. Das lokale Profil bleibt erhalten.`);
      refresh();
    },
    onError: (error) => setRemoveError(error instanceof Error ? error.message : "Account konnte nicht entfernt werden."),
  });
  const activate = useMutation({
    mutationFn: (account: ManagedAccount) => apiClient.activateAccount(account.id),
    onSuccess: (value, account) => {
      const name = value?.account.label ?? account.label;
      const tool = providerName(value?.account.provider ?? account.provider);
      const detail = value?.migratedTo
        ? ` Der Account hat dafür einen eigenen Anmeldespeicher unter ${value.migratedTo} bekommen.`
        : value?.adoptedInto
          ? ` Die zuvor direkt hinterlegten Zugangsdaten wurden nach ${value.adoptedInto} übernommen.`
          : value?.backupPath
            ? ` Die zuvor direkt hinterlegten Zugangsdaten liegen als Sicherung unter ${value.backupPath}.`
            : "";
      setNotice(`${name} ist jetzt der aktive ${tool}-Account. Alle neu gestarteten ${tool}-Prozesse nutzen ihn.${detail}`);
      refresh();
    },
    onError: (error) => setNotice(error instanceof Error ? error.message : "Der Account konnte nicht aktiviert werden."),
  });
  const closeLogin = () => { setLogin(null); void apiClient.syncUsage().catch(() => undefined).finally(refresh); };
  const accountById = new Map(accounts.data?.accounts.map((account) => [account.id, account]) ?? []);
  const groups = groupedAccounts(discovered.data?.accounts ?? []);

  // CodexBar kennt den laufenden OpenCode-Zugang, auch wenn dafür kein
  // verwaltetes Profil in Wrapt liegt. Diese Live-Verbindung wird im
  // Accounts-Tab sichtbar, aber ohne Aktionen, die sie nicht leisten kann.
  const externalAccounts = useMemo<ExternalAccountRow[]>(() => {
    const visible = new Set(groups.map(([group]) => group));
    return (live.data?.providers ?? [])
      .filter((item) => item.status !== "disabled" && !visible.has(item.providerId))
      .flatMap((item) => item.accounts.slice(0, 1).map((account) => ({
        provider: item.providerId,
        label: account.label === "Account" ? `${item.providerName} Account` : account.label,
        email: account.email,
        plan: account.plan,
      })));
  }, [groups, live.data]);

  return (
    <div className="account-manager">
      {notice ? <div className="usage-alert" role="status"><WarningIcon className="h-4 w-4" />{notice}</div> : null}
      <section className="account-discovery">
        <div className="usage-section-heading account-profile-heading"><h2>Profile</h2></div>
        <AccountList
          groups={groups}
          externalAccounts={externalAccounts}
          accountById={accountById}
          onActivate={(account) => activate.mutate(account)}
          activatePending={activate.isPending}
          onRename={setRenameAccount}
          onLogin={setLogin}
          onToggleWatch={(account) => update.mutate({ id: account.id, body: { enabled: !account.enabled } })}
          onRemove={setRemoveAccount}
          removePending={remove.isPending}
          onRegister={(item) => register.mutate(item)}
          registerPending={register.isPending}
        />
      </section>

      <ModalFrame open={addOpen} title="Account verbinden" description="Profil registrieren oder eine neue Anmeldung starten." className="account-add-dialog" onClose={() => onAddOpen(false)}>
        {(requestClose) => (
          <form className="account-form" onSubmit={(event) => { event.preventDefault(); if (label && path) create.mutate(); }}>
            <label>Werkzeug
              <select value={provider} onChange={(event) => setProvider(event.target.value as typeof provider)}>
                <option value="codex">Codex</option>
                <option value="opencode">OpenCode</option>
                <option value="claude">Claude Code</option>
              </select>
            </label>
            <label>Anzeigename<input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Privat, Arbeit …" autoFocus /></label>
            <label className="account-path">Vorhandener Profilpfad<input value={path} onChange={(event) => setPath(event.target.value)} placeholder="Optional für lokales Profil" /></label>
            <div className="account-form-actions">
              <button type="button" className="quiet-button" onClick={requestClose}>Abbrechen</button>
              <button type="submit" className="quiet-button" disabled={!label || !path || create.isPending}><PlusIcon className="h-4 w-4" />Profil registrieren</button>
              <button type="button" className="quiet-button-primary" disabled={!label || startLogin.isPending} onClick={() => { onAddOpen(false); startLogin.mutate(); }}>
                <KeyIcon className="h-4 w-4" />{provider === "codex" ? "Mit Gerätecode anmelden" : "Neu anmelden"}
              </button>
            </div>
          </form>
        )}
      </ModalFrame>

      {login ? (
        <div className="account-login-overlay" role="dialog" aria-modal="true" aria-label={`${login.label} anmelden`}>
          <div className="account-login-sheet">
            <header>
              <div><p className="usage-provider-kicker">Remote CLI-Anmeldung</p><h2>{login.label}</h2></div>
              <button className="icon-button" onClick={closeLogin} aria-label="Anmeldung schließen"><CloseIcon className="h-5 w-5" /></button>
            </header>
            <p>{login.provider === "codex" ? "Kopiere den einmaligen Code aus dem Terminal und öffne die dort genannte Adresse auf deinem eigenen Gerät. Die Anmeldung benötigt keinen localhost-Rückruf auf diesem Server." : "Folge den Anweisungen im Terminal. Nach dem Schließen werden Status und Limits neu geladen."}</p>
            <div className="account-login-terminal">
              <WebTerminal instanceId={`login-device-v1-${login.id}`} kind={login.provider} mode="login" accountId={login.id} active={routeActive} />
            </div>
          </div>
        </div>
      ) : null}

      <PromptDialog
        open={Boolean(renameAccount)}
        title="Account umbenennen"
        label="Anzeigename"
        initialValue={renameAccount?.label ?? ""}
        onConfirm={(value) => { if (renameAccount) update.mutate({ id: renameAccount.id, body: { label: value } }); }}
        onClose={() => setRenameAccount(null)}
      />
      <ConfirmDialog
        open={Boolean(removeAccount)}
        title="Account entfernen?"
        description={`${removeAccount?.label ?? "Dieser Account"} wird aus Wrapt und CodexBar entfernt. Das lokale Profil und seine Anmeldedaten bleiben erhalten.`}
        confirmLabel={remove.isPending ? "Wird entfernt …" : "Account entfernen"}
        danger
        confirmPending={remove.isPending}
        error={removeError}
        onConfirm={() => { if (removeAccount) remove.mutate(removeAccount); }}
        onClose={() => { setRemoveError(null); setRemoveAccount(null); }}
      />
    </div>
  );
}
