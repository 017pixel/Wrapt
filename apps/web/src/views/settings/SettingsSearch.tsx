import type { SettingsSearchResult } from "../../lib/settingsSearch";

interface SettingsSearchProps {
  readonly value: string;
  readonly results: readonly SettingsSearchResult[];
  readonly onChange: (value: string) => void;
  readonly onSelect: (result: SettingsSearchResult) => void;
}

export function SettingsSearch({ value, results, onChange, onSelect }: SettingsSearchProps) {
  const hasQuery = value.trim().length > 0;
  return (
    <div className="settings-search" data-testid="settings-search">
      <div className="settings-search-field">
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onChange("");
            if (event.key === "Enter" && results[0]) onSelect(results[0]);
          }}
          placeholder="Einstellungen durchsuchen"
          aria-label="Einstellungen durchsuchen"
          aria-controls={hasQuery ? "settings-search-results" : undefined}
        />
        {hasQuery ? (
          <button type="button" className="settings-search-clear" onClick={() => onChange("")} aria-label="Suche leeren">
            Leeren
          </button>
        ) : (
          <kbd>/</kbd>
        )}
      </div>
      {hasQuery ? (
        <div id="settings-search-results" className="settings-search-results" aria-live="polite">
          {results.length > 0 ? (
            results.slice(0, 8).map((result) => (
              <button
                key={result.entry.id}
                type="button"
                className="settings-search-result"
                onClick={() => onSelect(result)}
              >
                <strong>{result.entry.title}</strong>
                <small>{result.entry.category}</small>
              </button>
            ))
          ) : (
            <p className="settings-search-empty">Keine Treffer.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
