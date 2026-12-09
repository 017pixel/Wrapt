# [5.1.0] - 2026-12-07

### Erstellt
- Das Dashboard trennt CPU-Last und I/O-Wartezeit und zeigt Swap, tmpfs sowie blockierte Prozesse.
- Der Messverlauf enthält I/O-Wartezeit, Last pro Kern, blockierte Prozesse und Speicherdruck.

### Verändert
- Der Systemstatus benennt den Engpass (Speicher, I/O, CPU oder Laufwerk), statt pauschal hohe CPU-Last zu melden.
- Die Systemlast steht immer im Bezug zu den Kernen; Top-Prozesse zeigen Zustand und Werkzeuggruppe.

### Behoben
- Ein I/O- oder Speicherstau erscheint nicht mehr als CPU-Auslastung von fast 100 Prozent.
