// Siedler-Treff: kleiner Server ohne Zusatzpakete (Node 18+)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const SUPA_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/(rest\/v1)?\/?$/, '');
const SUPA_KEY = (process.env.SUPABASE_KEY || '').trim();
const GRUSS = process.env.GRUSS || 'Frohe Weihnachten, Papa! Das ist unser eigener Siedler-Treff. Auf viele gemeinsame Runden!';
const SECRET = process.env.SESSION_SECRET || SUPA_KEY || 'nur-zum-testen';
const DATEI = path.join(__dirname, 'daten.json');

if (process.env.RENDER && !(SUPA_URL && SUPA_KEY)) {
  console.error('SUPABASE_URL und SUPABASE_KEY fehlen. Ohne sie gingen alle Daten verloren.');
  process.exit(1);
}

let db = { users: [], rounds: [] };

// ---------- Speichern ----------
function supaHeaders(extra) {
  const h = { apikey: SUPA_KEY, 'Content-Type': 'application/json', ...extra };
  if (SUPA_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SUPA_KEY;
  return h;
}
async function laden() {
  if (SUPA_URL) {
    const r = await fetch(SUPA_URL + '/rest/v1/app_state?id=eq.1&select=data', { headers: supaHeaders() });
    if (!r.ok) throw new Error('Supabase laden: ' + r.status + ' ' + await r.text());
    const rows = await r.json();
    if (rows[0] && rows[0].data.users) db = rows[0].data;
  } else if (fs.existsSync(DATEI)) {
    db = JSON.parse(fs.readFileSync(DATEI, 'utf8'));
  }
}
async function schreiben() {
  if (SUPA_URL) {
    const r = await fetch(SUPA_URL + '/rest/v1/app_state', {
      method: 'POST',
      headers: supaHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ id: 1, data: db })
    });
    if (!r.ok) throw new Error('Supabase speichern: ' + r.status + ' ' + await r.text());
  } else {
    fs.writeFileSync(DATEI, JSON.stringify(db));
  }
}
let kette = Promise.resolve();
function speichern() {
  const p = kette.then(schreiben);
  kette = p.catch(() => {});
  return p;
}

// ---------- Anmeldung ----------
const id = () => crypto.randomBytes(8).toString('hex');
const hash = (pw, salt) => new Promise((ok, no) =>
  crypto.scrypt(pw, salt, 32, (e, k) => e ? no(e) : ok(k.toString('hex'))));
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
const token = uid => uid + '.' + sign(uid);
function wer(req) {
  const [uid, sig] = String(req.headers.authorization || '').replace('Bearer ', '').split('.');
  if (!uid || !sig) return null;
  const soll = sign(uid);
  if (sig.length !== soll.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(soll))) return null;
  return db.users.find(u => u.id === uid) || null;
}
const fehlversuche = new Map();

// ---------- Hilfen ----------
class Fehler extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const person = uid => {
  const u = db.users.find(x => x.id === uid);
  return u ? { id: u.id, name: u.name, bild: u.bild } : { id: uid, name: 'Unbekannt', bild: '' };
};
const meineRunden = u => db.rounds.filter(r => r.mitglieder.includes(u.id));
function benutzername(v, ausser) {
  const n = text(v, 20);
  if (!/^[A-Za-zÄÖÜäöüß0-9_.-]{3,20}$/.test(n)) throw new Fehler('Benutzername: 3 bis 20 Zeichen, ohne Leerzeichen.');
  if (db.users.some(u => u !== ausser && u.login.toLowerCase() === n.toLowerCase())) throw new Fehler('Diesen Benutzernamen gibt es schon.');
  return n;
}
function runde(u, rid) {
  const r = meineRunden(u).find(x => x.id === rid);
  if (!r) throw new Fehler('Runde nicht gefunden.', 404);
  return r;
}
const profil = u => ({ id: u.id, login: u.login, name: u.name, bild: u.bild });

// ---------- Schnittstellen ----------
async function api(req, url, body) {
  const route = req.method + ' ' + url.pathname;

  if (route === 'POST /api/register') {
    if (db.users.length >= 50) throw new Fehler('Keine neuen Konten mehr möglich.');
    const login = benutzername(body.login);
    const pw = String(body.passwort || '');
    if (pw.length < 4 || pw.length > 100) throw new Fehler('Passwort: mindestens 4 Zeichen.');
    const salt = id();
    const h = await hash(pw, salt);
    benutzername(login); // nochmal prüfen, falls gleichzeitig registriert
    const u = { id: id(), login, name: login, bild: '', salt, hash: h };
    db.users.push(u);
    await speichern();
    return { token: token(u.id), ich: profil(u), gruss: GRUSS };
  }

  if (route === 'POST /api/login') {
    const login = text(body.login, 20).toLowerCase();
    const f = fehlversuche.get(login);
    if (f && f.n >= 10 && Date.now() - f.seit < 600000) throw new Fehler('Zu viele Versuche. Bitte 10 Minuten warten.', 429);
    const u = db.users.find(x => x.login.toLowerCase() === login);
    if (!u || await hash(String(body.passwort || '').slice(0, 100), u.salt) !== u.hash) {
      fehlversuche.set(login, f && Date.now() - f.seit < 600000 ? { n: f.n + 1, seit: f.seit } : { n: 1, seit: Date.now() });
      throw new Fehler('Benutzername oder Passwort stimmt nicht.');
    }
    fehlversuche.delete(login);
    return { token: token(u.id), ich: profil(u) };
  }

  const ich = wer(req);
  if (!ich) throw new Fehler('Bitte neu anmelden.', 401);

  if (route === 'GET /api/ich') return { ich: profil(ich) };

  if (route === 'POST /api/profil') {
    const login = benutzername(body.login, ich);
    const name = text(body.name, 30);
    if (!name) throw new Fehler('Bitte einen Namen eingeben.');
    if (body.bild !== undefined) {
      const b = String(body.bild);
      if (b && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b) || b.length > 40000)) throw new Fehler('Das Bild ist ungültig oder zu groß.');
      ich.bild = b;
    }
    ich.login = login; ich.name = name;
    await speichern();
    return { ich: profil(ich) };
  }

  if (route === 'GET /api/runden') {
    return { runden: meineRunden(ich).map(r => ({ id: r.id, name: r.name, code: r.code, anzahl: r.mitglieder.length })).reverse() };
  }

  if (route === 'POST /api/runden') {
    const name = text(body.name, 40);
    if (!name) throw new Fehler('Bitte gib der Runde einen Namen.');
    if (db.rounds.length >= 200) throw new Fehler('Zu viele Runden.');
    let code;
    do { code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join(''); }
    while (db.rounds.some(r => r.code === code));
    const r = { id: id(), name, code, mitglieder: [ich.id], chat: [], siege: [] };
    db.rounds.push(r);
    await speichern();
    return { id: r.id };
  }

  if (route === 'POST /api/beitreten') {
    const code = text(body.code, 10).toUpperCase();
    const r = db.rounds.find(x => x.code === code);
    if (!r) throw new Fehler('Diesen Code gibt es nicht.');
    if (!r.mitglieder.includes(ich.id)) { r.mitglieder.push(ich.id); await speichern(); }
    return { id: r.id };
  }

  if (route === 'GET /api/runde') {
    const r = runde(ich, url.searchParams.get('id'));
    return {
      id: r.id, name: r.name, code: r.code,
      mitglieder: r.mitglieder.map(person),
      chat: r.chat.map(m => ({ von: person(m.von), text: m.text, zeit: m.zeit })),
    };
  }

  if (route === 'POST /api/chat') {
    const r = runde(ich, body.id);
    const t = text(body.text, 500);
    if (!t) throw new Fehler('Leere Nachricht.');
    r.chat.push({ von: ich.id, text: t, zeit: Date.now() });
    r.chat = r.chat.slice(-200);
    await speichern();
    return {};
  }

  if (route === 'POST /api/sieg') {
    const r = runde(ich, body.id);
    const sieger = r.mitglieder.find(m => m === body.sieger);
    if (!sieger) throw new Fehler('Bitte einen Sieger auswählen.');
    const punkte = Number(body.punkte);
    if (!Number.isInteger(punkte) || punkte < 2 || punkte > 20) throw new Fehler('Punkte: 2 bis 20.');
    r.siege.push({ id: id(), sieger, punkte, zeit: Date.now() });
    r.chat.push({ von: ich.id, text: '🏆 ' + person(sieger).name + ' gewinnt mit ' + punkte + ' Punkten!', zeit: Date.now() });
    await speichern();
    return {};
  }

  if (route === 'POST /api/sieg-loeschen') {
    const r = meineRunden(ich).find(x => x.siege.some(s => s.id === body.siegId));
    if (!r) throw new Fehler('Eintrag nicht gefunden.', 404);
    r.siege = r.siege.filter(s => s.id !== body.siegId);
    await speichern();
    return {};
  }

  if (route === 'GET /api/halle') {
    const siege = meineRunden(ich)
      .flatMap(r => r.siege.map(s => ({ id: s.id, sieger: person(s.sieger), punkte: s.punkte, zeit: s.zeit, runde: r.name, foto: s.foto })))
      .sort((a, b) => b.zeit - a.zeit);
    return { siege, reise: (ich.reise || []).slice().reverse() };
  }

  if (route === 'POST /api/sieg-foto') {
    const s = meineRunden(ich).flatMap(r => r.siege).find(x => x.id === body.siegId);
    if (!s) throw new Fehler('Eintrag nicht gefunden.', 404);
    const f = String(body.foto || '');
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f) || f.length > 90000) throw new Fehler('Das Foto ist ungültig oder zu groß.');
    if (!s.foto && db.rounds.flatMap(r => r.siege).filter(x => x.foto).length >= 60) throw new Fehler('Das Fotoalbum ist voll (60 Fotos).');
    s.foto = f;
    await speichern();
    return {};
  }

  if (route === 'POST /api/reise') {
    const name = text(body.name, 14);
    const punkte = Number(body.punkte);
    if (!name || !Number.isInteger(punkte) || punkte < 6 || punkte > 20) throw new Fehler('Ungültiger Eintrag.');
    ich.reise = [...(ich.reise || []), { name, punkte, zeit: Date.now() }].slice(-30);
    await speichern();
    return {};
  }

  throw new Fehler('Nicht gefunden.', 404);
}

// ---------- Server ----------
const DATEIEN = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/manifest.json': ['manifest.json', 'application/manifest+json'],
  '/icon.png': ['icon.png', 'image/png'],
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/apple-touch-icon.png': ['apple-touch-icon.png', 'image/png'],
  '/reise.js': ['reise.js', 'text/javascript; charset=utf-8'],
  '/assist.js': ['assist.js', 'text/javascript; charset=utf-8'],
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const json = (status, obj) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  };
  if (!url.pathname.startsWith('/api/')) {
    const d = DATEIEN[url.pathname];
    if (!d) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': d[1] });
    return fs.createReadStream(path.join(__dirname, d[0])).pipe(res);
  }
  try {
    let roh = '';
    for await (const teil of req) {
      roh += teil;
      if (roh.length > 100000) throw new Fehler('Zu groß.', 413);
    }
    let body = {};
    try { body = JSON.parse(roh || '{}') || {}; } catch { throw new Fehler('Ungültige Anfrage.'); }
    json(200, await api(req, url, body));
  } catch (e) {
    if (!e.status) console.error(e);
    json(e.status || 500, { fehler: e.status ? e.message : 'Speichern hat nicht geklappt. Bitte nochmal versuchen.' });
  }
});

laden().then(() => server.listen(PORT, () => console.log('Läuft auf Port ' + PORT)))
  .catch(e => { console.error(e); process.exit(1); });
