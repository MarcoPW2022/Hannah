# Hannah – Englisch sprechen üben

Hannah ist deine persönliche Gesprächspartnerin für Englisch. Du sprichst mit ihr wie mit einer Freundin über Alltag, Urlaub und Pläne. Sie verbessert dich nebenbei, ohne dich zu unterbrechen, und erklärt dir Fehler auf Deutsch.

Die App läuft im Browser, am besten in Safari auf dem iPhone.

## Was Version 1 kann

- **Sprechen**: Mikrofon antippen, auf Englisch sprechen, nochmal antippen. Hannah antwortet mit Stimme.
- **Sanfte Korrekturen**: Hannah wiederholt deinen Satz richtig und redet weiter. Unter deiner Antwort steht, wie es besser geht, mit einer kurzen Erklärung auf Deutsch.
- **Deutsch als Notlösung**: Fehlt dir ein Wort, sag es einfach auf Deutsch. Mit der Taste **DE** kannst du auch ganz auf Deutsch fragen, zum Beispiel „Wie sagt man Regenschirm?“.
- **Auf Deutsch**: Hast du Hannah nicht verstanden, zeigt dir „Auf Deutsch“ die Übersetzung.
- **Schreiben**: Mit der Tastatur-Taste kannst du auch tippen.
- **Rückblick**: Nach dem Gespräch siehst du deine Verbesserungen und neuen Wörter.

## Einrichtung (einmalig)

### 1. API-Schlüssel bei Anthropic holen

Hannahs „Gehirn“ ist Claude von Anthropic. Dafür brauchst du einen eigenen Schlüssel:

1. Öffne [platform.claude.com](https://platform.claude.com) und registriere dich (das ist ein eigenes Konto, getrennt von claude.ai).
2. Unter **Billing** eine Zahlungsart hinterlegen und Guthaben kaufen, zum Beispiel 5 $.
3. Unter **Limits** ein monatliches Ausgabenlimit setzen, zum Beispiel 20 $. Dann kann nie mehr abgebucht werden.
4. Unter **API Keys** auf **Create Key** tippen, als Namen „Hannah“ eingeben und den Schlüssel kopieren. Er beginnt mit `sk-ant-`.

Den Schlüssel gibst du nur in der App ein, sonst nirgends. Er wird nur auf deinem Handy gespeichert.

### 2. App öffnen und auf den Home-Bildschirm legen

1. Öffne die Adresse der App in **Safari**.
2. Gib deinen Vornamen und den Schlüssel ein.
3. Tippe in Safari auf **Teilen** › **Zum Home-Bildschirm**. Jetzt hast du Hannah wie eine App auf dem Handy. Das schützt auch deine gespeicherten Daten: Safari löscht Daten von Webseiten, die man länger nicht besucht, aber nicht von Apps auf dem Home-Bildschirm.

### 3. Mikrofon erlauben

Beim ersten Sprechen fragt das iPhone nach dem Mikrofon. Tippe auf **Erlauben**. Fragt es jedes Mal neu, stell es unter **Einstellungen › Apps › Safari › Mikrofon** auf **Erlauben**.

### 4. Schönere Stimme (empfohlen)

Die Standardstimme klingt etwas künstlich. Viel natürlicher sind die Premium-Stimmen von Apple, kostenlos:

**Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen › Englisch** › zum Beispiel **Ava (Premium)** oder **Zoe (Premium)** herunterladen. Danach in Hannahs Einstellungen die Stimme auswählen.

## Kosten

Jede Antwort von Hannah kostet ein paar Cent bei Anthropic. Die App zeigt dir in den Einstellungen, wie viel du diesen Monat ungefähr ausgegeben hast. Mit dem Standardmodell (Opus 5.5) kostet ein 15-Minuten-Gespräch grob 10 bis 30 Cent. In den Einstellungen kannst du auf ein günstigeres Modell wechseln. Das Ausgabenlimit aus Schritt 1 schützt dich in jedem Fall.

Spracherkennung und Stimme kommen vom iPhone selbst und kosten nichts.

## Datenschutz

- Deine Gespräche werden nur auf deinem Handy gespeichert.
- Was du sagst, geht zur Verarbeitung an Anthropic. Anthropic verwendet Daten aus der API standardmäßig nicht zum Training.
- Die Spracherkennung läuft über Apple, wie die Diktierfunktion auf dem iPhone.
- Dieses Repository enthält keine persönlichen Daten und keinen Schlüssel.

## Wie es weitergeht

- **Stufe 2**: Auswertung nach jedem Gespräch, Hannah erinnert sich an frühere Gespräche
- **Stufe 3**: Vokabelliste zum Wiederholen, Statistik über deinen Fortschritt
- **Stufe 4**: Hinweise zur Aussprache

## Für Entwickler

```bash
npm install
npm run build   # erzeugt app.js aus src/
```

`index.html`, `app.js`, das Manifest und die Icons sind die fertige Seite, die GitHub Pages ausliefert.
