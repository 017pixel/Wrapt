# Agent-Setup

Diese Anleitung ist umgezogen. Die vollständige Einrichtung für Coding-Agenten steht jetzt in
[SETUP.md](../SETUP.md) im Repository-Root. Der kopierbare Einstiegsprompt steht in der
[README](../README.md#mit-ki-agent-einrichten). Die manuelle Installation beschreibt die
[Installationsanleitung](installation.md).

## Serverdaten-Dienst

Der optionale Serverdaten-Dienst folgt denselben Sicherheitsregeln: Token nie ausgeben, keinen
Funnel einrichten und vor Units, `sudo` und Neustarts fragen. Kopierbarer Prompt:

```text
Richte den Wrapt-Serverdaten-Dienst in ~/Wrapt ein. Lies SETUP.md und docs/server-data.md.
Frage vor systemd-Units, sudo und Neustarts. Erzeuge den Token direkt in
config/server-data.env und gib ihn niemals aus. Binde den Dienst nur an 127.0.0.1 und
richte keinen Tailscale Funnel ein.
```

Details stehen in [SETUP.md](../SETUP.md) und [server-data.md](server-data.md).
