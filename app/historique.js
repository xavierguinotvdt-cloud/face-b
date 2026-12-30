// Historique d'écoute Spotify : lecture des fichiers d'export, rangement par mois, recherche et statistiques.
// Une écoute compte à partir de 30 secondes jouées (même seuil que Spotify pour ses propres chiffres).
export const SEUIL_MS = 30000;

export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const moisDe = (tsSec) => new Date(tsSec * 1000).toISOString().slice(0, 7);
const idDe = (uri) => (String(uri || "").match(/^spotify:track:([A-Za-z0-9]{22})$/) || [])[1] || null;

// Fichiers « Streaming_History_Audio_*.json » de l'historique étendu (ou « StreamingHistory_music_*.json » de l'export simple)
export function lireExport(textes) {
  const sortie = []; let ignores = 0; const plages = [];
  for (const t of textes) {
    let a; try { a = JSON.parse(t); } catch { continue; }
    if (!Array.isArray(a)) continue;
    const debut = sortie.length;
    for (const e of a) {
      if (e.spotify_track_uri !== undefined || e.master_metadata_track_name !== undefined) {
        const id = idDe(e.spotify_track_uri);
        if (!id || !e.master_metadata_track_name || (e.ms_played || 0) < SEUIL_MS) { ignores++; continue; }
        const ts = Math.floor(Date.parse(e.ts) / 1000); if (!ts) { ignores++; continue; }
        sortie.push({ ts, id, ms: e.ms_played, t: e.master_metadata_track_name, a: e.master_metadata_album_artist_name || "", al: e.master_metadata_album_album_name || "" });
      } else if (e.trackName !== undefined && e.endTime) {
        // export simple : pas d'identifiant Spotify, on en fabrique un stable à partir du titre et de l'artiste
        if ((e.msPlayed || 0) < SEUIL_MS) { ignores++; continue; }
        const ts = Math.floor(Date.parse(e.endTime.replace(" ", "T") + ":00Z") / 1000); if (!ts) { ignores++; continue; }
        sortie.push({ ts, id: "x" + norm(e.artistName + " " + e.trackName).replace(/ /g, "_").slice(0, 60), ms: e.msPlayed, t: e.trackName, a: e.artistName || "", al: "" });
      }
    }
    // période couverte par ce fichier : l'export y fait foi (voir retirerRemplacees)
    const lues = sortie.slice(debut); if (!lues.length) continue;
    let min = lues[0], max = lues[0]; for (const e of lues) { e.src = "e"; if (e.ts < min.ts) min = e; if (e.ts > max.ts) max = e; }
    plages.push({ min: min.ts, max: max.ts, dernier: max.id, complet: !/^x/.test(max.id) });
  }
  return { ecoutes: sortie, ignores, plages };
}

// regroupe des écoutes par mois : { "2024-03": { p: [[ts, id, ms, "e" si l'écoute vient d'un export]...], d: { id: [titre, artiste, album] } } }
export function parMois(ecoutes) {
  const m = new Map();
  for (const e of ecoutes) {
    const k = moisDe(e.ts);
    if (!m.has(k)) m.set(k, { p: [], d: {} });
    const o = m.get(k); o.p.push(e.src ? [e.ts, e.id, e.ms, e.src] : [e.ts, e.id, e.ms]); if (!o.d[e.id]) o.d[e.id] = [e.t, e.a, e.al];
  }
  return m;
}

// Spotify n'horodate pas de la même façon ses « dernières écoutes » et ses exports : on ne peut pas les rapprocher à la seconde.
// Règle : sur la période couverte par un export, l'export remplace les écoutes ajoutées au fil de l'eau.
// Un export complet remplace aussi l'export simple (identifiants « x… »).
export const MARGE = 600;
export function retirerRemplacees(o, plages) {
  const p = o.p.filter(([ts, id, , src]) => !plages.some((g) => {
    if (src === "e" && !(g.complet && /^x/.test(id))) return false;
    return (ts >= g.min && ts <= g.max) || (id === g.dernier && ts > g.max && ts - g.max <= MARGE);
  }));
  const ids = new Set(p.map((x) => x[1]));
  return { p, d: Object.fromEntries(Object.entries(o.d).filter(([id]) => ids.has(id))), retires: o.p.length - p.length };
}
// écoutes à ajouter réellement : on écarte celles que les exports déjà importés couvrent
export function filtrerNouvelles(ecoutes, journal) {
  let fin = null, min = Infinity, max = -Infinity;
  for (const x of journal) if (x[3] === "e") { if (!fin || x[0] > fin[0]) fin = x; if (!/^x/.test(x[1])) { if (x[0] < min) min = x[0]; if (x[0] > max) max = x[0]; } }
  return ecoutes.filter((e) => {
    if (e.src === "e") return !(/^x/.test(e.id) && e.ts >= min && e.ts <= max);
    return !fin || (e.ts > fin[0] && !(e.id === fin[1] && e.ts - fin[0] <= MARGE));
  });
}

// ajoute des écoutes à un mois déjà enregistré sans créer de doublon (même seconde, même morceau)
export function fusionner(ancien, neuf) {
  const vus = new Set((ancien?.p || []).map((x) => x[0] + "|" + x[1]));
  const p = [...(ancien?.p || [])]; const d = { ...(ancien?.d || {}) }; let ajouts = 0;
  for (const x of neuf.p) { const k = x[0] + "|" + x[1]; if (vus.has(k)) continue; vus.add(k); p.push(x); ajouts++; }
  for (const [id, v] of Object.entries(neuf.d)) if (!d[id]) d[id] = v;
  p.sort((a, b) => a[0] - b[0]);
  return { p, d, ajouts };
}

// index en mémoire à partir des documents « mois »
export function indexer(mois) {
  const morceaux = new Map(); const ecoutes = [];
  for (const o of mois) {
    for (const [id, v] of Object.entries(o.d || {})) if (!morceaux.has(id)) morceaux.set(id, { id, t: v[0], a: v[1], al: v[2] });
    for (const x of o.p || []) ecoutes.push(x);
  }
  ecoutes.sort((a, b) => a[0] - b[0]);
  return { morceaux, ecoutes };
}

// « Déjà écouté ? » : artistes, albums et morceaux qui répondent à la recherche
export function chercher(ix, q, max = 8) {
  const mots = norm(q).split(" ").filter(Boolean); if (!mots.length) return null;
  const ok = (h) => { const n = norm(h); return mots.every((w) => n.includes(w)); };
  const stat = new Map(); // clé -> {type, nom, artiste, n, premier, dernier, ids:Set}
  const ajoute = (cle, base, ts, id) => { let s = stat.get(cle); if (!s) { s = { ...base, n: 0, premier: ts, dernier: ts, ids: new Map() }; stat.set(cle, s); } s.n++; if (ts < s.premier) s.premier = ts; if (ts > s.dernier) s.dernier = ts; s.ids.set(id, (s.ids.get(id) || 0) + 1); };
  for (const [ts, id] of ix.ecoutes) {
    const m = ix.morceaux.get(id); if (!m) continue;
    if (ok(m.a)) ajoute("ar:" + norm(m.a), { type: "artiste", nom: m.a }, ts, id);
    if (m.al && ok(m.al + " " + m.a)) ajoute("al:" + norm(m.a + " " + m.al), { type: "album", nom: m.al, artiste: m.a }, ts, id);
    if (ok(m.t + " " + m.a)) ajoute("mo:" + id, { type: "morceau", nom: m.t, artiste: m.a, album: m.al, id }, ts, id);
  }
  const ordre = { album: 0, artiste: 1, morceau: 2 };
  const res = [...stat.values()].sort((a, b) => b.n - a.n || ordre[a.type] - ordre[b.type]).slice(0, max);
  for (const r of res) r.top = [...r.ids.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ ...ix.morceaux.get(id), n }));
  return res;
}

// écoutes d'un morceau
export function resumeMorceau(ix, id) {
  let n = 0, premier = null, dernier = null;
  for (const [ts, i] of ix.ecoutes) if (i === id) { n++; if (premier === null) premier = ts; dernier = ts; }
  return { n, premier, dernier };
}

// statistiques d'une année (an = "tout" pour toute la période)
export function statistiques(ix, an) {
  const sel = an === "tout" ? ix.ecoutes : ix.ecoutes.filter(([ts]) => new Date(ts * 1000).getUTCFullYear() === +an);
  const parMoisMs = new Array(12).fill(0); const parAnMs = new Map();
  const art = new Map(); const mor = new Map(); let total = 0;
  for (const [ts, id, ms] of sel) {
    const d = new Date(ts * 1000); total += ms;
    parMoisMs[d.getUTCMonth()] += ms; parAnMs.set(d.getUTCFullYear(), (parAnMs.get(d.getUTCFullYear()) || 0) + ms);
    const m = ix.morceaux.get(id); if (!m) continue;
    const a = art.get(m.a) || { nom: m.a, ms: 0, n: 0 }; a.ms += ms; a.n++; art.set(m.a, a);
    const o = mor.get(id) || { ...m, n: 0 }; o.n++; mor.set(id, o);
  }
  return {
    n: sel.length, heures: total / 3.6e6,
    mois: parMoisMs.map((ms) => ms / 3.6e6),
    annees: [...parAnMs.entries()].sort((a, b) => a[0] - b[0]).map(([a, ms]) => [a, ms / 3.6e6]),
    artistes: [...art.values()].sort((a, b) => b.ms - a.ms).slice(0, 10),
    morceaux: [...mor.values()].sort((a, b) => b.n - a.n).slice(0, 10)
  };
}

// retrouvailles : ce que vous écoutiez il y a un an (à 3 jours près), et un artiste aimé mais plus écouté depuis plus d'un an
export function retrouvailles(ix, maintenantSec) {
  const an = 365 * 86400, j3 = 3 * 86400;
  const autour = new Map();
  for (const [ts, id] of ix.ecoutes) {
    if (Math.abs(ts - (maintenantSec - an)) > j3) continue;
    const m = ix.morceaux.get(id); if (!m) continue;
    const a = autour.get(m.a) || { nom: m.a, n: 0, id }; a.n++; autour.set(m.a, a);
  }
  const ilYaUnAn = [...autour.values()].sort((a, b) => b.n - a.n)[0] || null;
  const art = new Map();
  for (const [ts, id] of ix.ecoutes) { const m = ix.morceaux.get(id); if (!m) continue; const a = art.get(m.a) || { nom: m.a, n: 0, dernier: 0, id }; a.n++; if (ts > a.dernier) { a.dernier = ts; a.id = id; } art.set(m.a, a); }
  const perdus = [...art.values()].filter((a) => a.n >= 30 && maintenantSec - a.dernier > an).sort((a, b) => b.n - a.n);
  return { ilYaUnAn, perdu: perdus[0] || null };
}
