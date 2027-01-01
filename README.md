# Arschkarte – Digitale Web-App

Mobile Web-App (iOS Safari & Android Chrome, als PWA zum Home-Bildschirm hinzufügbar) für das Partyspiel **Arschkarte**.

## Funktionen

- **Mehrspieler per QR-Code / Raumcode**: Jeder Spieler nutzt sein eigenes Handy in Echtzeit.
- **Lokaler Einzelgerät-Modus**:
  - *Handy herumreichen* (verdeckte Eingabe mit Übergabe-Bildschirm)
  - *Spielleiter-Übersicht* (alle Eingaben auf einem Screen)
- **Beide offiziellen Spielvarianten**:
  - **Variante 1 (Blind setzen)**: Antwort & Arschkarte verdeckt abgeben; sich selbst zu wählen ist verboten.
  - **Variante 2 (Offen setzen)**: Erst alle Antworten aufdecken, dann Arschkarte legen; sich selbst zu wählen ist erlaubt.
- **Zwei Antwort-Modi**:
  - *Digital* (mit automatischer deutscher Zahlen-Auswertung inkl. `1.500`, `3,5`, `1,5 Mio`, `42%` und manuellem Fallback)
  - *Nur digitale Karte* (Antworten bleiben auf Papier/mündlich, Punkteverteilung läuft automatisch)
- **Automatische Punktevergabe**:
  - **+3 Punkte** für eine komplett richtige Antwort
  - **+2 Punkte** für die nächstgelegene Antwort (bei Gleichstand alle)
  - **+1 Punkt** für jeden Spieler, dessen Arschkarte auf der/den am weitesten entfernten Antwort(en) liegt
- **Live-Rangliste, Gleichstände & Siegerehrung** (inkl. Auszeichnungen & Rundenverlauf)

## Schnellstart im lokalen WLAN

```bash
npm install
npm run build
npm start
```

Die App läuft danach auf `http://localhost:3000`. Beim Start wird zusätzlich deine lokale WLAN-IP-Adresse (z. B. `http://192.168.1.42:3000`) ausgegeben, die automatisch im QR-Code verwendet wird.

Für die Entwicklung mit Hot-Reload:

```bash
npm run dev
```

## Tests & Typprüfung

```bash
npm run typecheck
npm test
```

## Online deployen (Docker / Render / Railway / Fly.io)

Die App enthält eine fertige `Dockerfile` und `render.yaml` und kann ohne Datenbank direkt als einzelner Node.js-Container betrieben werden.
