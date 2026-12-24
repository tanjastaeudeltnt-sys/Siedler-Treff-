# Siedler-Treff online stellen

## 1. Supabase (speichert die Daten)
1. Auf supabase.com kostenlos anmelden und ein neues Projekt erstellen (Region Frankfurt).
2. Links "SQL Editor" öffnen, den Inhalt von `supabase.sql` einfügen, "Run" tippen.
3. Die "Project URL" notieren (https://....supabase.co).
4. In den Einstellungen unter "API Keys" den **Secret key** kopieren (beginnt mit `sb_secret_`).
   Diesen Schlüssel niemals auf GitHub hochladen oder weitergeben.

## 2. GitHub
1. Neues Repository erstellen, am besten "Private".
2. "Add file" > "Upload files": server.js, index.html, package.json, manifest.json, icon.png.
3. "Commit changes".

## 3. Render
1. Auf render.com: "New" > "Web Service" und das Repository verbinden.
2. Language: Node. Build Command: `npm install`. Start Command: `npm start`. Instance Type: Free.
3. Unter "Environment Variables":
   - `SUPABASE_URL` = deine Project URL
   - `SUPABASE_KEY` = dein Secret key
   - `GRUSS` = dein persönlicher Text an Papa
4. "Deploy Web Service". Nach ein paar Minuten bekommst du den Link.

## 4. Auf den Home-Bildschirm (Android)
Link in Chrome öffnen > Menü (drei Punkte) > "Zum Startbildschirm hinzufügen".

## Gut zu wissen
- Nach 15 Minuten ohne Besuch schläft der Server. Das erste Öffnen dauert dann etwa eine Minute.
- Ein kostenloses Supabase-Projekt wird nach etwa einer Woche ohne Nutzung pausiert.
  Dann im Supabase-Dashboard auf "Restore" tippen.
- Der Weihnachtsgruß erscheint beim Registrieren eines neuen Kontos.
- Passwort vergessen? Das lässt sich nicht zurücksetzen, also gut merken.
