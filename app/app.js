// Face B — FIP, Spotify et notre journal d'écoute.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDoc, getDocs, getDocsFromCache, setDoc, deleteDoc, onSnapshot, writeBatch, serverTimestamp, query, where, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { FIREBASE_CONFIG, ADMIN_EMAIL, SPOTIFY_CLIENT_ID, REDIRECT_URI } from "./config.js";
import { lireExport, parMois, fusionner, indexer, chercher, resumeMorceau, statistiques, retrouvailles, retirerRemplacees, filtrerNouvelles, encoder, decoder, lireRecentes, norm, moisDe } from "./historique.js";
import { creerPages } from "./pages.js";

const fb = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(fb); auth.languageCode = "fr";
const db = (() => { try { return initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); } catch { return getFirestore(fb); } })();

// ---------- état ----------
const S = {
  user: null, moi: null, membres: [], reglages: {}, coeurs: new Map(), recus: new Map(), envoyes: new Map(), notes: new Map(), mois: new Map(), ix: { morceaux: new Map(), ecoutes: [] },
  unsub: [], fip: { station: lsGet("fb-station") || "FIP", jour: 0, heure: "" }, q: "", an: String(new Date().getFullYear()), carnet: "tous", genres: null
};
const $app = document.getElementById("app");
const $nav = document.getElementById("nav");

// ---------- outils ----------
function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const virg = (n, d = 0) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d });
const dateFr = (sec) => sec ? new Date(sec * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
const heureFr = (sec) => new Date(sec * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const ilYa = (sec) => { const j = Math.floor((Date.now() / 1000 - sec) / 86400); if (j < 1) return "aujourd'hui"; if (j < 2) return "hier"; if (j < 14) return `il y a ${j} jours`; if (j < 60) return `il y a ${Math.round(j / 7)} semaines`; if (j < 730) return `il y a ${Math.round(j / 30)} mois`; return `il y a ${Math.floor(j / 365)} ans`; };
const COULEURS = ["#c8553d", "#5b7f95", "#d9a441", "#3f5e4b", "#8a5a83", "#b5733b", "#4a4f7a", "#7a8a3f", "#a04a5a", "#3f6f7a"];
const couleur = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COULEURS[h % COULEURS.length]; };
const cleMorceau = (titre, artiste) => norm(artiste + " " + titre).replace(/ /g, "_").slice(0, 120);
const nomDe = (uid) => (S.membres.find((m) => m.uid === uid) || {}).nom || "?";
const autres = () => S.membres.filter((m) => m.uid !== S.user.uid);
function toast(t, ms = 3500) { const z = document.getElementById("toast"); z.textContent = t; z.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { z.hidden = true; }, ms); }
const ICO = {
  radio: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l9-5"/><circle cx="15" cy="14" r="3"/>',
  loupe: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  stats: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  coeur: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  retour: '<path d="M15 6l-6 6 6 6"/>', lecture: '<path d="M8 5v14l11-7z"/>', reglages: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'
};
const svg = (k, t = 22, plein = false) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="${plein ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`;
const disque = (t = 30) => `<svg width="${t}" height="${t}" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="14" fill="#0b0907" stroke="#3a3128"/><circle cx="15" cy="15" r="9" fill="none" stroke="#2a231c"/><circle cx="15" cy="15" r="5" fill="#e0582b"/><circle cx="15" cy="15" r="1.3" fill="#17130f"/></svg>`;
const pochette = (img, cle, lien) => img ? `<a class="pochette" href="${lien}" aria-label="Voir la fiche"><img src="${esc(img)}" alt="" width="48" height="48" class="pochette" loading="lazy"></a>` : `<a class="pochette" href="${lien}" aria-label="Voir la fiche" style="background:${couleur(cle)}"><span></span></a>`;

function nav(actif) {
  $nav.hidden = false;
  $nav.innerHTML = [["", "radio", "FIP"], ["journal", "loupe", "Journal"], ["stats", "stats", "Stats"], ["carnet", "coeur", "Carnet"]]
    .map(([r, i, l]) => `<a href="#/${r}" class="${actif === r ? "on" : ""}" ${actif === r ? 'aria-current="page"' : ""}>${svg(i)}${l}${r === "carnet" && P.nonLus() ? '<b class="badge" role="img" aria-label="nouveau morceau reçu"></b>' : ""}</a>`).join("");
}
const entete = (titre, droite = "") => `<div class="ligne ecart"><div class="marque">${disque()}<span>Face B</span></div>${droite}</div>${titre ? `<h1>${titre}</h1>` : ""}`;
const boutonReglages = () => `<a class="btn" href="#/reglages" aria-label="Réglages" style="padding:0 12px">${svg("reglages", 18)}</a>`;

// ================= SPOTIFY (connexion PKCE, sans secret) =================
const SP_SCOPES = "user-read-recently-played playlist-read-private playlist-modify-private playlist-modify-public";
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function spConnecter() {
  const a = new Uint8Array(48); crypto.getRandomValues(a); const verif = b64url(a);
  const defi = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verif)));
  const etat = b64url(crypto.getRandomValues(new Uint8Array(12)));
  sessionStorage.setItem("fb-pkce", JSON.stringify({ verif, etat }));
  const u = new URL("https://accounts.spotify.com/authorize");
  for (const [k, v] of Object.entries({ client_id: SPOTIFY_CLIENT_ID, response_type: "code", redirect_uri: REDIRECT_URI, code_challenge_method: "S256", code_challenge: defi, scope: SP_SCOPES, state: etat })) u.searchParams.set(k, v);
  location.href = u.toString();
}
async function spJetonPost(params) {
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, ...params }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.error || "Spotify " + r.status);
  const ancien = lsGet("fb-sp") || {};
  const o = { access: j.access_token, refresh: j.refresh_token || ancien.refresh, exp: Date.now() + (j.expires_in - 60) * 1000 };
  lsSet("fb-sp", o); if (S.moi) await spSauverJeton(); return o;
}
// Le jeton est commun à tous les appareils et à la synchronisation automatique : Firestore garde la version à jour.
const spRef = () => doc(db, "fb_users", S.user.uid, "prive", "spotify");
async function spAdopter() {
  const d = (await getDoc(spRef())).data() || {}; S.sync = d;
  if (lsGet("fb-sp-neuf")) { localStorage.removeItem("fb-sp-neuf"); await spSauverJeton(); return false; }
  const l = lsGet("fb-sp");
  if (d.refresh && !d.erreur) { if (d.refresh === l?.refresh && (l.exp || 0) >= (d.exp || 0)) return false; lsSet("fb-sp", { access: d.access || null, refresh: d.refresh, exp: d.access ? d.exp || 0 : 0 }); return d.refresh !== l?.refresh; }
  if (d.erreur || d.refresh === null) { localStorage.removeItem("fb-sp"); return false; }
  if (l?.refresh) await spSauverJeton();
  return false;
}
// retour de Spotify après l'autorisation (?code=…)
async function spRetour() {
  const p = new URLSearchParams(location.search);
  if (!p.has("code") && !p.has("error")) return;
  const pk = JSON.parse(sessionStorage.getItem("fb-pkce") || "null");
  history.replaceState(null, "", REDIRECT_URI + "#/reglages");
  if (p.has("error")) { toast("Connexion à Spotify annulée."); return; }
  if (!pk || pk.etat !== p.get("state")) { toast("Connexion à Spotify refusée (réponse inattendue). Réessayez."); return; }
  try { lsSet("fb-sp-neuf", 1); await spJetonPost({ grant_type: "authorization_code", code: p.get("code"), redirect_uri: REDIRECT_URI, code_verifier: pk.verif }); toast("Spotify est connecté."); if (S.moi) { localStorage.removeItem("fb-sp-neuf"); rendre(); synchroRecentes().catch(() => { }); } }
  catch (e) { localStorage.removeItem("fb-sp-neuf"); toast("Connexion à Spotify impossible : " + e.message, 7000); }
  sessionStorage.removeItem("fb-pkce");
}
const spConnecte = () => !!(lsGet("fb-sp") || {}).refresh;
async function spJeton() {
  const o = lsGet("fb-sp"); if (!o?.refresh) throw new Error("Spotify n'est pas connecté.");
  if (o.access && Date.now() < o.exp) return o.access;
  // un seul renouvellement à la fois : Spotify change le jeton à chaque fois
  return (spJeton.p ||= (async () => {
    try { return (await spJetonPost({ grant_type: "refresh_token", refresh_token: o.refresh })).access; }
    catch (e) {
      if (S.moi && await spAdopter()) { const n = lsGet("fb-sp"); return n.access && Date.now() < n.exp ? n.access : (await spJetonPost({ grant_type: "refresh_token", refresh_token: n.refresh })).access; }
      if (/revoked|invalid|expired/i.test(e.message)) throw new Error("Spotify demande de vous reconnecter (Réglages).");
      throw e;
    }
  })().finally(() => { spJeton.p = null; }));
}
async function sp(chemin, opts = {}, essai = 0) {
  const r = await fetch("https://api.spotify.com/v1" + chemin, { ...opts, headers: { Authorization: "Bearer " + await spJeton(), ...(opts.body ? { "Content-Type": "application/json" } : {}) } });
  if (r.status === 401 && essai < 1) { const o = lsGet("fb-sp"); if (o) { o.exp = 0; lsSet("fb-sp", o); } return sp(chemin, opts, essai + 1); }
  if (r.status === 429 && (+r.headers.get("Retry-After") || 2) > 20) throw new Error("Spotify limite les demandes pour l'instant. Réessayez plus tard.");
  if (r.status === 429 && essai < 3) { await new Promise((ok) => setTimeout(ok, (+r.headers.get("Retry-After") || 2) * 1000)); return sp(chemin, opts, essai + 1); }
  if (r.status === 403) throw new Error("Spotify refuse l'accès (compte non autorisé dans l'appli développeur ?)");
  if (!r.ok) throw new Error("Spotify " + r.status);
  return r.status === 204 ? null : r.json().catch(() => null);
}
// cherche le morceau sur Spotify (titre + artiste)
async function spTrouver(titre, artiste) {
  const essais = [`track:${titre} artist:${artiste}`, `${titre} ${artiste}`];
  for (const q of essais) {
    const r = await sp(`/search?type=track&limit=5&q=${encodeURIComponent(q)}`);
    const l = r?.tracks?.items || [];
    if (l.length) { const nt = norm(titre); return l.find((t) => norm(t.name).startsWith(nt.slice(0, 12))) || l[0]; }
  }
  return null;
}
// playlist personnelle « Entendu sur FIP » (créée au premier coup de cœur)
async function spPlaylist() {
  const ref = doc(db, "fb_users", S.user.uid, "prive", "spotify");
  const d = (await getDoc(ref)).data() || {};
  if (d.playlist) return d.playlist;
  const p = await sp("/me/playlists", { method: "POST", body: JSON.stringify({ name: "Entendu sur FIP", public: false, description: "Les morceaux aimés sur FIP, ajoutés par Face B." }) });
  await setDoc(ref, { playlist: p.id }, { merge: true });
  return p.id;
}
// enregistre le jeton à jour pour les autres appareils et la synchronisation automatique
async function spSauverJeton() {
  const o = lsGet("fb-sp"); if (!o?.refresh || !S.user) return;
  try { await setDoc(doc(db, "fb_users", S.user.uid, "prive", "spotify"), { refresh: o.refresh, access: o.access || null, exp: o.exp || 0, erreur: null, majLe: serverTimestamp() }, { merge: true }); } catch { }
}

// ================= RADIO FRANCE =================
async function rf(requete) {
  const cle = (S.reglages.rf || "").trim(); if (!cle) throw new Error("Clé Radio France manquante (Réglages).");
  const r = await fetch("https://openapi.radiofrance.fr/v1/graphql", { method: "POST", headers: { "Content-Type": "application/json", "x-token": cle }, body: JSON.stringify({ query: requete }) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Error("Radio France refuse la clé (projet pas encore validé ?)");
  if (r.status === 429) throw new Error("Quota Radio France atteint pour aujourd'hui (1 000 requêtes).");
  if (!r.ok || j.errors?.length) throw new Error(j.errors?.[0]?.message || "Radio France " + r.status);
  return j.data;
}
async function stations() {
  const c = lsGet("fb-stations"); if (c && Date.now() - c.t < 7 * 864e5) return c.l;
  const d = await rf('{ __type(name: "StationsEnum") { enumValues { name } } }');
  const l = d.__type.enumValues.map((v) => v.name).filter((n) => /^FIP/.test(n));
  lsSet("fb-stations", { t: Date.now(), l }); return l;
}
const nomStation = (n) => n === "FIP" ? "FIP" : "FIP " + n.replace(/^FIP_/, "").split("_").map((w) => w[0] + w.slice(1).toLowerCase()).join(" ").replace("Hip Hop", "Hip-hop").replace("Nouveautes", "Nouveautés").replace("Electro", "Électro").replace("World", "Monde");
let avecHoraires = true;
async function grille(station, debut, fin) {
  const cle = `fb-g-${station}-${debut}-${fin}`; const passe = fin < Date.now() / 1000 - 300;
  if (passe) { const c = lsGet(cle); if (c) return c; }
  const champs = "track { title albumTitle mainArtists productionDate }";
  let d;
  try { d = await rf(`{ grid(start: ${debut}, end: ${fin}, station: ${station}) { ... on TrackStep { ${avecHoraires ? "start end " : ""}${champs} } } }`); }
  catch (e) { if (avecHoraires && /start|end/i.test(e.message)) { avecHoraires = false; return grille(station, debut, fin); } throw e; }
  const l = (d.grid || []).filter((x) => x && x.track).map((x) => ({ debut: x.start || null, titre: x.track.title || "", artiste: (x.track.mainArtists || []).join(", "), album: x.track.albumTitle || "", annee: x.track.productionDate || "" }));
  l.sort((a, b) => (b.debut || 0) - (a.debut || 0));
  if (passe) { try { lsSet(cle, l); } catch { } }
  return l;
}

// ================= HISTORIQUE (stockage par mois) =================
const plusRecent = (docs) => { let m = 0; for (const d of docs) { const t = d.data().majLe?.toMillis?.() || 0; if (t > m) m = t; } return m; };
async function chargerHistorique() {
  const ref = collection(db, "fb_users", S.user.uid, "mois");
  const marque = lsGet("fb-sync-mois"); let docs;
  try {
    const c = marque && Date.now() - marque < 7 * 864e5 ? await getDocsFromCache(ref) : null;
    if (c && !c.empty) { const neufs = await getDocs(query(ref, where("majLe", ">", Timestamp.fromMillis(plusRecent(c.docs))))); const m = new Map(c.docs.map((d) => [d.id, d])); neufs.docs.forEach((d) => m.set(d.id, d)); docs = [...m.values()]; }
    else { docs = (await getDocs(ref)).docs; lsSet("fb-sync-mois", Date.now()); }
  } catch { docs = (await getDocs(ref)).docs; }
  S.mois = new Map(docs.map((d) => [d.id, decoder(d.data())]));
  S.ix = indexer([...S.mois.values()]);
}
async function enregistrerEcoutes(toutes, progres, plages = []) {
  // relit d'abord ce que la synchronisation automatique ou un autre appareil a pu ajouter entre-temps
  await chargerHistorique();
  const groupes = parMois(filtrerNouvelles(toutes, S.ix.ecoutes)); let ajouts = 0, remplacees = 0;
  const nettoyes = new Map();
  if (plages.length) for (const [k, o] of S.mois) { const r = retirerRemplacees(o, plages); if (r.retires) { nettoyes.set(k, r); remplacees += r.retires; } }
  const cles = [...new Set([...groupes.keys(), ...nettoyes.keys()])].sort();
  for (let i = 0; i < cles.length; i += 8) {
    const lot = writeBatch(db);
    for (const k of cles.slice(i, i + 8)) {
      const f = fusionner(nettoyes.get(k) || S.mois.get(k), groupes.get(k) || { p: [], d: {} }); ajouts += f.ajouts;
      if (!f.ajouts && !nettoyes.has(k)) continue;
      S.mois.set(k, { p: f.p, d: f.d });
      lot.set(doc(db, "fb_users", S.user.uid, "mois", k), { ...encoder(f), n: f.p.length, majLe: serverTimestamp() });
    }
    await lot.commit(); progres?.(Math.min(i + 8, cles.length), cles.length);
  }
  S.ix = indexer([...S.mois.values()]);
  // fin de la période couverte par les exports, pour que la synchronisation automatique ne crée pas de doublons
  if (plages.length) { const f = S.ix.ecoutes.filter((x) => x[3] === "e").at(-1); if (f) await setDoc(spRef(), { finExport: { ts: f[0], id: f[1] } }, { merge: true }); }
  return { ajouts, remplacees };
}
// dernières écoutes (Spotify n'en donne que 50 : à ouvrir au moins une fois par jour, ou voir la synchro automatique)
// Spotify publie parfois une écoute en retard, avec une heure plus ancienne que la dernière reçue :
// on relit donc toujours les 50 dernières, les doublons étant écartés à l'enregistrement.
async function synchroRecentes() {
  if (!spConnecte()) return 0;
  synchroRecentes.t = Date.now();
  const items = (await sp("/me/player/recently-played?limit=50"))?.items || [];
  const jour = new Date().toDateString(); const dates = items.map((x) => Date.parse(x.played_at));
  S.releve = { auj: dates.filter((d) => new Date(d).toDateString() === jour).length, total: items.length, derniere: dates.length ? Math.max(...dates) : null };
  if (!items.length) { await chargerHistorique(); return 0; }
  const { ajouts: n } = await enregistrerEcoutes(lireRecentes(items));
  lsSet("fb-sp-apres", S.releve.derniere);
  return n;
}
// relève les écoutes et rafraîchit la page affichée, y compris avec celles ajoutées par la synchronisation automatique
async function relever() {
  const avant = S.ix.ecoutes.length; const n = await synchroRecentes();
  if (n) toast(`${n} nouvelle${n > 1 ? "s" : ""} écoute${n > 1 ? "s" : ""} ajoutée${n > 1 ? "s" : ""} au journal.`);
  if (S.ix.ecoutes.length !== avant && ["journal", "stats", "jour", "bilan", "habitudes"].includes(route().v) && !(["INPUT", "SELECT"].includes(document.activeElement?.tagName) && document.activeElement.value)) rendre();
}
// l'appli installée reste souvent ouverte en arrière-plan : on relève aussi quand on y revient
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.moi && spConnecte() && Date.now() - (synchroRecentes.t || 0) > 3 * 60000) relever().catch((e) => console.warn(e.message)); });

// ================= CONNEXION =================
function vueConnexion(mode = "connexion") {
  $nav.hidden = true;
  $app.innerHTML = `<div class="contenu" style="padding-top:40px;max-width:420px">
    <div class="marque">${disque(36)}<span>Face B</span></div>
    <p class="doux" style="margin:0">FIP, Spotify et notre journal d'écoute.</p>
    <form id="f">
      <label class="champ">Adresse e-mail<input class="saisie" name="e" type="email" autocomplete="email" required></label>
      <label class="champ">Mot de passe<input class="saisie" name="p" type="password" autocomplete="${mode === "creation" ? "new-password" : "current-password"}" minlength="6" required></label>
      <button class="btn plein" type="submit">${mode === "creation" ? "Créer mon compte" : "Se connecter"}</button>
      <div id="err"></div>
    </form>
    <div class="ligne" style="flex-wrap:wrap"><button class="btn" id="bascule">${mode === "creation" ? "J'ai déjà un compte" : "Créer mon compte"}</button><button class="btn" id="oubli">Mot de passe oublié</button></div>
    <p class="mini pale">Le compte est réservé à la famille : Xavier ajoute les adresses autorisées dans ses réglages.</p></div>`;
  const f = document.getElementById("f");
  f.onsubmit = async (e) => {
    e.preventDefault(); const em = f.e.value.trim(), pw = f.p.value;
    try { if (mode === "creation") await createUserWithEmailAndPassword(auth, em, pw); else await signInWithEmailAndPassword(auth, em, pw); }
    catch (er) { document.getElementById("err").innerHTML = `<div class="erreur">${esc({ "auth/invalid-credential": "Adresse ou mot de passe incorrect.", "auth/email-already-in-use": "Un compte existe déjà avec cette adresse : connectez-vous.", "auth/weak-password": "Mot de passe trop court (6 caractères minimum)." }[er.code] || er.message)}</div>`; }
  };
  document.getElementById("bascule").onclick = () => vueConnexion(mode === "creation" ? "connexion" : "creation");
  document.getElementById("oubli").onclick = async () => { const em = f.e.value.trim(); if (!em) return toast("Saisissez d'abord votre adresse e-mail."); try { await sendPasswordResetEmail(auth, em); toast("E-mail de réinitialisation envoyé."); } catch { toast("Envoi impossible pour cette adresse."); } };
}

// l'adresse doit être confirmée par un lien reçu par e-mail avant tout accès (exigé aussi par les règles Firestore)
async function vueConfirmation(u) {
  $nav.hidden = true;
  $app.innerHTML = `<div class="contenu" style="padding-top:40px;max-width:420px"><div class="marque">${disque(36)}<span>Face B</span></div>
    <div class="cadre"><b>Confirmez votre adresse e-mail</b><p class="petit doux" style="margin:0">Ouvrez le lien envoyé à ${esc(u.email)} (regardez aussi dans les indésirables), puis revenez ici.</p></div>
    <button class="btn plein" id="ok">J'ai confirmé mon adresse</button><button class="btn" id="renvoi">Renvoyer le lien</button><button class="btn" id="dec">Se déconnecter</button></div>`;
  const envoyer = async () => { try { await sendEmailVerification(u); sessionStorage.setItem("fb-lien", u.uid); toast("Lien envoyé à " + u.email + "."); } catch (e) { toast(e.code === "auth/too-many-requests" ? "Trop de demandes : réessayez dans quelques minutes." : "Envoi du lien impossible.", 5000); } };
  document.getElementById("ok").onclick = async () => { try { await u.reload(); } catch { return toast("Vérification impossible (pas de réseau ?)."); } if (u.emailVerified) { await u.getIdToken(true); entrer(u); } else toast("Adresse pas encore confirmée : ouvrez d'abord le lien reçu par e-mail.", 5000); };
  document.getElementById("renvoi").onclick = envoyer;
  document.getElementById("dec").onclick = () => signOut(auth);
  if (sessionStorage.getItem("fb-lien") !== u.uid) await envoyer();
}

onAuthStateChanged(auth, entrer);
async function entrer(u) {
  S.unsub.forEach((f) => f()); S.unsub = []; S.user = u; S.moi = null;
  if (!u) { vueConnexion(); return; }
  try {
    if (!u.emailVerified) { await u.reload().catch(() => { }); if (u.emailVerified) await u.getIdToken(true); }
    if (!u.emailVerified) { await vueConfirmation(u); return; }
    const email = (u.email || "").toLowerCase();
    let m = await getDoc(doc(db, "fb_membres", u.uid));
    if (!m.exists()) {
      let nom = null;
      if (email === ADMIN_EMAIL) nom = "Xavier";
      else { try { const inv = (await getDoc(doc(db, "fb_config", "invites"))).data() || {}; if ((inv.liste || []).includes(email)) nom = (inv.noms || {})[email.replace(/\./g, ",")] || email.split("@")[0]; } catch { } }
      if (nom) { await setDoc(doc(db, "fb_membres", u.uid), { nom, email, ajouteLe: serverTimestamp() }); m = await getDoc(doc(db, "fb_membres", u.uid)); }
    }
    if (!m.exists()) {
      $nav.hidden = true;
      $app.innerHTML = `<div class="contenu" style="padding-top:40px"><div class="marque">${disque()}<span>Face B</span></div><div class="erreur">Ce compte (${esc(email)}) n'a pas encore accès à Face B. Xavier peut ajouter votre adresse dans ses réglages, puis vous vous reconnectez.</div><button class="btn" id="dec">Se déconnecter</button></div>`;
      document.getElementById("dec").onclick = () => signOut(auth); return;
    }
    S.moi = { uid: u.uid, ...m.data() };
    await demarrer();
  } catch (e) {
    console.error(e);
    $app.innerHTML = `<div class="contenu" style="padding-top:40px"><div class="erreur">Impossible de charger vos données (${esc(e.code || e.message)}).</div><button class="btn" onclick="location.reload()">Réessayer</button></div>`;
  }
}

async function demarrer() {
  const [mem, reg] = await Promise.all([getDocs(collection(db, "fb_membres")), getDoc(doc(db, "fb_config", "reglages"))]);
  S.membres = mem.docs.map((d) => ({ uid: d.id, ...d.data() })).sort((a, b) => (a.uid === S.user.uid ? -1 : b.uid === S.user.uid ? 1 : a.nom.localeCompare(b.nom)));
  S.reglages = reg.exists() ? reg.data() : {};
  S.unsub.push(onSnapshot(collection(db, "fb_coeurs"), (s) => { S.coeurs = new Map(s.docs.map((d) => [d.id, { id: d.id, ...d.data() }])); if (["", "carnet", "f", "deux"].includes(route().v)) rendre(); P.majDeux(); }));
  S.unsub.push(onSnapshot(collection(db, "fb_notes"), (s) => { S.notes = new Map(s.docs.map((d) => [d.id, d.data()])); if (["f", "carnet", "album"].includes(route().v)) rendre(); }));
  try { await chargerHistorique(); } catch (e) { console.error(e); }
  try { await spAdopter(); } catch (e) { console.warn(e.message); }
  const envois = (champ, cible) => S.unsub.push(onSnapshot(query(collection(db, "fb_envois"), where(champ, "==", S.user.uid)), (s) => { S[cible] = new Map(s.docs.map((d) => [d.id, { id: d.id, ...d.data() }])); if (["", "carnet", "deux", "pourtoi"].includes(route().v)) rendre(); }, () => { }));
  envois("a", "recus"); envois("de", "envoyes");
  P.majDeux(); P.majGouts();
  rendre();
  relever().catch((e) => console.warn(e.message));
}

const P = creerPages({ S, $app, db, sp, spConnecte, esc, virg, dateFr, heureFr, ilYa, svg, couleur, entete, boutonReglages, nav, toast, lsGet, lsSet, cleMorceau, nomDe, autres, rendre: () => rendre() });

// ================= ROUTES =================
function route() { const h = location.hash.replace(/^#\/?/, ""); const [chemin, qs] = h.split("?"); const [v, ...reste] = chemin.split("/"); return { v: v || "", id: decodeURIComponent(reste.join("/")), p: new URLSearchParams(qs || "") }; }
function rendre() {
  if (!S.moi) return;
  const r = route();
  const vues = { "": vueFip, f: vueFiche, journal: vueJournal, stats: vueStats, carnet: vueCarnet, reglages: vueReglages, ...P.vues };
  (vues[r.v] || vueFip)(r);
}
window.addEventListener("hashchange", () => { rendre(); window.scrollTo(0, 0); });

// ================= FIP =================
const jourDebut = (decal) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - decal); return Math.floor(d.getTime() / 1000); };
const nomJour = (decal, court) => { if (decal === 0) return court ? "Auj." : "Aujourd'hui"; if (decal === 1) return "Hier"; const d = new Date(jourDebut(decal) * 1000); return d.toLocaleDateString("fr-FR", court ? { weekday: "short", day: "numeric" } : { weekday: "long", day: "numeric", month: "long" }).replace(".", ""); };
const monCoeur = (cle) => S.coeurs.get(S.user.uid + "_" + cle);
const coeursDe = (cle) => [...S.coeurs.values()].filter((c) => c.cle === cle);

async function vueFip() {
  nav("");
  const F = S.fip;
  if (!S.reglages.rf) {
    $app.innerHTML = `<div class="contenu">${entete("C'était quoi, ce&nbsp;morceau&nbsp;?", boutonReglages())}<div class="cadre"><b>Il manque la clé Radio France</b><p class="petit doux" style="margin:0">Dès que Radio France aura validé votre projet, collez la clé dans les réglages : la liste des morceaux de FIP s'affichera ici.</p><a class="btn plein" href="#/reglages">Ouvrir les réglages</a></div></div>`; return;
  }
  const heures = [["", "Maintenant"], ...Array.from({ length: 24 }, (_, i) => [String(23 - i), `Vers ${23 - i} h`])];
  $app.innerHTML = `<div class="contenu">${entete("C'était quoi, ce&nbsp;morceau&nbsp;?", boutonReglages())}
    <div class="deux"><label class="champ">Antenne<select id="st"><option value="${esc(F.station)}">${esc(nomStation(F.station))}</option></select></label>
      <label class="champ" style="flex:1 1 110px">Heure<select id="hr">${heures.map(([v, l]) => `<option value="${v}" ${F.heure === v ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>
    <div class="pastilles" role="group" aria-label="Jour">${Array.from({ length: 7 }, (_, i) => `<button class="pastille ${F.jour === i ? "on" : ""}" data-j="${i}" aria-pressed="${F.jour === i}">${esc(nomJour(i, true))}</button>`).join("")}</div>
    <div class="surtitre" id="titreListe">${esc(nomJour(F.jour))} · ${esc(nomStation(F.station))}</div>
    <div id="liste">${Array.from({ length: 6 }, () => '<div class="sq" style="height:56px;margin:6px 0"></div>').join("")}</div></div>`;
  stations().then((l) => { const s = document.getElementById("st"); if (s) s.innerHTML = l.map((n) => `<option value="${n}" ${n === F.station ? "selected" : ""}>${esc(nomStation(n))}</option>`).join(""); }).catch(() => { });
  document.getElementById("st").onchange = (e) => { F.station = e.target.value; lsSet("fb-station", F.station); vueFip(); };
  document.getElementById("hr").onchange = (e) => { F.heure = e.target.value; if (F.heure === "" ) F.jour = 0; vueFip(); };
  $app.querySelectorAll("[data-j]").forEach((b) => b.onclick = () => { F.jour = +b.dataset.j; if (F.jour > 0 && F.heure === "") F.heure = "20"; vueFip(); });
  const maintenant = Math.floor(Date.now() / 1000);
  let debut, fin;
  if (F.heure === "" && F.jour === 0) { fin = maintenant; debut = maintenant - 2 * 3600; }
  else { debut = jourDebut(F.jour) + (+F.heure || 0) * 3600 - 3600; fin = Math.min(debut + 3 * 3600, maintenant); }
  const z = document.getElementById("liste");
  try {
    const l = await grille(F.station, debut, fin);
    if (!z.isConnected) return;
    S.liste = l; lsSet("fb-liste", l);
    if (!l.length) { z.innerHTML = `<p class="doux">Aucun morceau trouvé sur ce créneau${fin < maintenant - 6 * 86400 ? " : Radio France ne remonte peut-être pas aussi loin" : ""}.</p>`; return; }
    z.innerHTML = l.map((m, i) => {
      const cle = cleMorceau(m.titre, m.artiste); const c = monCoeur(cle); const aussi = coeursDe(cle).filter((x) => x.uid !== S.user.uid).map((x) => nomDe(x.uid));
      return `<div class="morceau"><div class="h">${m.debut ? heureFr(m.debut) : ""}</div>${pochette(c?.image || coeursDe(cle)[0]?.image, cle, "#/f/" + encodeURIComponent(cle))}
        <div class="txt"><span class="t">${esc(m.titre)}</span><span class="a">${esc(m.artiste)}</span>${aussi.length ? `<span class="mini" style="color:var(--or)">${esc(aussi.join(", "))} l'a aimé aussi</span>` : ""}</div>
        <button class="coeur ${c ? "on" : ""}" data-i="${i}" aria-pressed="${!!c}" aria-label="${c ? "Retirer de mes coups de cœur" : "Ajouter à mes coups de cœur"}">${svg("coeur", 20, !!c)}</button></div>`;
    }).join("");
    z.querySelectorAll("[data-i]").forEach((b) => b.onclick = () => basculerCoeur(l[+b.dataset.i], b));
  } catch (e) { if (z.isConnected) z.innerHTML = `<div class="erreur">${esc(e.message)}</div>`; }
}

async function basculerCoeur(m, bouton) {
  const cle = cleMorceau(m.titre, m.artiste); const id = S.user.uid + "_" + cle; const c = S.coeurs.get(id);
  if (c) { await deleteDoc(doc(db, "fb_coeurs", id)); toast("Retiré de vos coups de cœur. Il reste dans votre playlist Spotify, à enlever là-bas si besoin."); return; }
  if (!spConnecte()) { toast("Connectez d'abord Spotify dans les réglages.", 5000); location.hash = "#/reglages"; return; }
  bouton.disabled = true;
  try {
    const t = await spTrouver(m.titre, m.artiste);
    const o = { uid: S.user.uid, cle, titre: m.titre, artiste: m.artiste, album: m.album, annee: m.annee || "", antenne: S.fip.station, diffuseLe: m.debut || null, ajouteLe: serverTimestamp(), spotifyId: t?.id || null, image: t?.album?.images?.slice(-2)[0]?.url || null };
    if (t) { const pl = await spPlaylist(); await sp(`/playlists/${pl}/items`, { method: "POST", body: JSON.stringify({ uris: [t.uri] }) }); }
    await setDoc(doc(db, "fb_coeurs", id), o);
    toast(t ? `${m.titre} — ajouté à votre playlist « Entendu sur FIP ».` : `Introuvable sur Spotify : gardé dans votre carnet seulement.`, 5000);
  } catch (e) { toast("Ajout impossible : " + e.message, 6000); bouton.disabled = false; }
}

// ================= FICHE =================
async function vueFiche(r) {
  nav("");
  const cle = r.id; let info = null;
  const c = [...S.coeurs.values()].filter((x) => x.cle === cle || x.spotifyId === cle);
  if (c.length) { const x = c[0]; info = { titre: x.titre, artiste: x.artiste, album: x.album, annee: x.annee, spotifyId: x.spotifyId, image: x.image }; }
  else if (S.ix.morceaux.has(cle)) { const m = S.ix.morceaux.get(cle); info = { titre: m.t, artiste: m.a, album: m.al, spotifyId: /^x/.test(cle) ? null : cle }; }
  // morceau de la liste FIP que personne n'a encore aimé, ou morceau seulement noté
  if (!info) { const x = (S.liste || lsGet("fb-liste") || []).find((m) => cleMorceau(m.titre, m.artiste) === cle); if (x) info = { titre: x.titre, artiste: x.artiste, album: x.album, annee: x.annee, spotifyId: null }; }
  if (!info) { const x = S.notes.get(cle) || S.notes.get("k_" + cle); if (x) info = { titre: x.titre, artiste: x.artiste, album: x.album, spotifyId: x.spotifyId || null }; }
  if (!info) { $app.innerHTML = `<div class="contenu"><a class="btn" href="#/">${svg("retour", 18)}Retour</a><p class="doux">Morceau introuvable.</p></div>`; return; }
  const noteCle = "k_" + cleMorceau(info.titre, info.artiste); const noteId = info.spotifyId || noteCle;
  // une note posée avant le coup de cœur (sans identifiant Spotify) suit le morceau
  const notes = { ...(S.notes.get(noteCle)?.notes || {}), ...(S.notes.get(noteId)?.notes || {}) }; const ma = notes[S.user.uid] || 0;
  // écoutes dans mon journal : par identifiant Spotify, sinon par titre et artiste
  let ids = info.spotifyId && S.ix.morceaux.has(info.spotifyId) ? [info.spotifyId] : [];
  if (!ids.length) { const k = cleMorceau(info.titre, info.artiste); ids = [...S.ix.morceaux.values()].filter((m) => cleMorceau(m.t, m.a) === k).map((m) => m.id); }
  let n = 0, premier = null, dernier = null; for (const id of ids) { const s = resumeMorceau(S.ix, id); n += s.n; if (s.premier && (!premier || s.premier < premier)) premier = s.premier; if (s.dernier && s.dernier > (dernier || 0)) dernier = s.dernier; }
  const quiAime = c.map((x) => nomDe(x.uid));
  const lien = info.spotifyId ? `https://open.spotify.com/track/${info.spotifyId}` : `https://open.spotify.com/search/${encodeURIComponent(info.titre + " " + info.artiste)}`;
  $app.innerHTML = `<div class="contenu">
    <div class="ligne ecart"><a class="btn" href="javascript:history.back()" style="padding:0 12px">${svg("retour", 18)}Retour</a>${c[0]?.diffuseLe ? `<span class="mini pale">Entendu sur ${esc(nomStation(c[0].antenne || "FIP"))} · ${esc(dateFr(c[0].diffuseLe))}</span>` : ""}</div>
    <div style="position:relative;height:230px">
      <div style="position:absolute;left:44%;top:12px;width:206px;height:206px;border-radius:50%;background:#0b0907;border:1px solid #3a3128;display:flex;align-items:center;justify-content:center"><div style="width:64px;height:64px;border-radius:50%;background:var(--label);display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 36px #120f0c,0 0 0 37px #241e18"><div style="width:8px;height:8px;border-radius:50%;background:#17130f"></div></div></div>
      <div id="poch" style="position:absolute;left:4%;top:0;width:220px;height:220px;border-radius:6px;background:${couleur(cle)};overflow:hidden;display:flex;align-items:flex-end;padding:14px">${info.image ? `<img src="${esc(info.image)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : `<span style="font-family:'Bricolage Grotesque',sans-serif;font-weight:700;font-size:22px;color:#17130f;line-height:1">${esc(info.album || info.titre)}</span>`}</div>
    </div>
    <div><h1>${esc(info.titre)}</h1><div class="doux"><a href="${P.lienArtiste(S.ix.morceaux.get(info.spotifyId)?.a || info.artiste.split(", ")[0])}">${esc(info.artiste)}</a>${info.album ? ` · ${info.spotifyId ? `<a href="#/albumde/${info.spotifyId}"><i>${esc(info.album)}</i></a>` : `<i>${esc(info.album)}</i>`}` : ""}${info.annee ? " · " + esc(String(info.annee).slice(0, 4)) : ""}</div>${quiAime.length ? `<div class="petit pale">Aimé par ${esc(quiAime.join(" et "))}</div>` : ""}</div>
    <a class="btn plein" href="${lien}" target="_blank" rel="noopener">${svg("lecture", 18, true)}Écouter sur Spotify</a>
    ${autres().length && info.spotifyId ? `<button class="btn" id="envoyer">Envoyer${autres().length === 1 ? " à " + esc(autres()[0].nom) : ""}</button>` : ""}
    <div class="carte"><div class="ligne ecart"><b>Ma note</b><span class="petit" style="color:var(--or)">${ma ? ma + "/10" : "Pas encore noté"}</span></div>
      <div class="notes">${Array.from({ length: 10 }, (_, i) => `<button data-n="${i + 1}" class="${i + 1 <= ma ? "on" : ""}" aria-label="Note ${i + 1} sur 10" aria-pressed="${i + 1 === ma}">${i + 1}</button>`).join("")}</div>
      ${autres().length ? `<div class="petit doux">${autres().map((m) => `${esc(m.nom)} : ${notes[m.uid] ? notes[m.uid] + "/10" : "pas encore noté"}`).join(" · ")}</div>` : ""}</div>
    <div class="cadre"><b>Dans mon journal</b><div class="petit" style="line-height:1.5">${n ? `${virg(n)} écoute${n > 1 ? "s" : ""} · la première le ${esc(dateFr(premier))} · la dernière ${esc(ilYa(dernier))}.` : "Pas encore dans votre journal d'écoute."}</div><a class="petit" href="#/journal?q=${encodeURIComponent(info.artiste)}">Tout ${esc(info.artiste)} dans mon journal</a></div>
    ${c.some((x) => x.uid === S.user.uid) ? `<button class="btn" id="retirer">Retirer de mes coups de cœur</button>` : ""}</div>`;
  $app.querySelectorAll("[data-n]").forEach((b) => b.onclick = async () => {
    const v = +b.dataset.n; const nv = v === ma ? 0 : v;
    try { await setDoc(doc(db, "fb_notes", noteId), { titre: info.titre, artiste: info.artiste, album: info.album || "", spotifyId: info.spotifyId || null, notes: { ...notes, [S.user.uid]: nv }, majLe: serverTimestamp() }, { merge: true }); if (noteId !== noteCle && S.notes.has(noteCle)) await deleteDoc(doc(db, "fb_notes", noteCle)); } catch { toast("Note non enregistrée."); }
  });
  const ev = document.getElementById("envoyer"); if (ev) ev.onclick = () => { S.aEnvoyer = { spotifyId: info.spotifyId, titre: info.titre, artiste: info.artiste, album: info.album || "", image: info.image || null }; location.hash = "#/envoyer"; };
  const rt = document.getElementById("retirer"); if (rt) rt.onclick = async () => { await deleteDoc(doc(db, "fb_coeurs", S.user.uid + "_" + c.find((x) => x.uid === S.user.uid).cle)); toast("Retiré de vos coups de cœur."); history.back(); };
  // pochette depuis Spotify si elle manque
  if (!info.image && info.spotifyId && spConnecte()) sp(`/tracks/${info.spotifyId}`).then((t) => { const u = t?.album?.images?.[1]?.url || t?.album?.images?.[0]?.url; const p = document.getElementById("poch"); if (u && p) p.innerHTML = `<img src="${esc(u)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`; }).catch(() => { });
}

// ================= JOURNAL =================
function vueJournal(r) {
  nav("journal");
  if (r.p.get("q") !== null) { S.q = r.p.get("q"); history.replaceState(null, "", "#/journal"); }
  const ix = S.ix; const total = ix.ecoutes.length;
  if (!total) {
    $app.innerHTML = `<div class="contenu">${entete("Mon journal", boutonReglages())}<div class="cadre"><b>Votre journal est vide</b><p class="petit doux" style="margin:0">Importez l'historique complet envoyé par Spotify (fichier ZIP ou fichiers « Streaming_History_Audio »), et connectez Spotify pour ajouter vos nouvelles écoutes.</p><a class="btn plein" href="#/reglages">Importer mon historique</a></div></div>`; return;
  }
  $app.innerHTML = `<div class="contenu">${entete("", boutonReglages())}${P.ongletsJournal("journal")}
    <div class="surtitre">Mon journal · ${virg(total)} écoutes depuis ${new Date(ix.ecoutes[0][0] * 1000).getFullYear()}</div>
    <label class="champ" style="flex:none">Déjà écouté ?<span class="recherche">${svg("loupe", 18)}<input id="q" type="search" value="${esc(S.q)}" placeholder="Artiste, album ou morceau" aria-label="Artiste, album ou morceau" autocomplete="off"></span></label>
    <div id="res"></div></div>`;
  const z = document.getElementById("res"); const inp = document.getElementById("q");
  const montrer = () => {
    S.q = inp.value; const res = chercher(ix, S.q);
    if (!res) { const dern = ix.ecoutes.slice(-12).reverse(); z.innerHTML = `<div class="surtitre" style="margin-top:6px">Dernières écoutes</div>${dern.map(([ts, id]) => { const m = ix.morceaux.get(id) || {}; return `<a class="rang" href="#/f/${encodeURIComponent(id)}"><span class="x">${esc(m.t)} <span class="doux">· ${esc(m.a)}</span></span><span class="mini pale">${esc(ilYa(ts))}</span></a>`; }).join("")}`; return; }
    if (!res.length) { z.innerHTML = `<h1 style="font-size:32px;margin-top:6px">Pas encore.</h1><p class="doux">Rien ne répond à « ${esc(S.q)} » dans votre journal.</p>`; return; }
    const r0 = res[0];
    const titre = r0.n >= 20 ? "Oui, souvent." : r0.n >= 3 ? "Oui." : "Oui, un peu.";
    const desc = r0.type === "album" ? `Album <i>${esc(r0.nom)}</i> de ${esc(r0.artiste)}` : r0.type === "artiste" ? `Artiste ${esc(r0.nom)}` : `Morceau <i>${esc(r0.nom)}</i> de ${esc(r0.artiste)}`;
    z.innerHTML = `<div style="margin-top:6px"><h1 style="font-size:34px">${titre}</h1><div class="petit doux">${desc}</div></div>
      <div class="chiffres" style="margin-top:12px"><div><b>${virg(r0.n)}</b><span>écoute${r0.n > 1 ? "s" : ""}</span></div><div><b>${new Date(r0.premier * 1000).getFullYear()}</b><span>la première</span></div><div><b style="font-size:17px">${esc(ilYa(r0.dernier))}</b><span>la dernière</span></div></div>
      ${r0.type === "artiste" ? `<a class="btn" style="margin-top:12px" href="${P.lienArtiste(r0.nom)}">Voir la page de l'artiste</a>` : r0.type === "album" && !/^x/.test(r0.top[0].id) ? `<a class="btn" style="margin-top:12px" href="#/albumde/${r0.top[0].id}">Voir la page de l'album</a>` : ""}
      ${r0.type !== "morceau" ? `<div class="surtitre" style="margin-top:14px">Morceaux les plus écoutés</div>${r0.top.map((m, i) => `<a class="rang" href="#/f/${encodeURIComponent(m.id)}"><span class="n">${i + 1}</span><span class="x">${esc(m.t)}</span><span class="mini doux">${virg(m.n)} écoute${m.n > 1 ? "s" : ""}</span></a>`).join("")}` : `<a class="btn" style="margin-top:12px" href="#/f/${encodeURIComponent(r0.id)}">Voir la fiche et noter</a>`}
      ${res.length > 1 ? `<div class="surtitre" style="margin-top:14px">Autres réponses</div>${res.slice(1).map((x) => `<div class="rang"><span class="x">${x.type === "artiste" ? esc(x.nom) : `<i>${esc(x.nom)}</i> <span class="doux">· ${esc(x.artiste)}</span>`} <span class="mini pale">(${x.type})</span></span><span class="mini doux">${virg(x.n)}</span></div>`).join("")}` : ""}`;
  };
  let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(montrer, 250); };
  montrer(); if (!S.q) inp.focus();
}

// ================= STATISTIQUES =================
async function vueStats() {
  nav("stats");
  const ix = S.ix;
  if (!ix.ecoutes.length) { $app.innerHTML = `<div class="contenu">${entete("Mes statistiques", boutonReglages())}<p class="doux">Les statistiques apparaîtront après l'import de votre historique Spotify.</p><a class="btn plein" href="#/reglages">Importer mon historique</a></div>`; return; }
  const ans = [...new Set(ix.ecoutes.map(([ts]) => new Date(ts * 1000).getFullYear()))].sort((a, b) => b - a);
  if (S.an !== "tout" && !ans.includes(+S.an)) S.an = String(ans[0]);
  const st = statistiques(ix, S.an); const rt = retrouvailles(ix, Math.floor(Date.now() / 1000));
  const serie = S.an === "tout" ? st.annees.map(([a, h]) => [String(a).slice(2), h]) : st.mois.map((h, i) => ["JFMAMJJASOND"[i], h]);
  const max = Math.max(...serie.map((x) => x[1]), 0.01);
  $app.innerHTML = `<div class="contenu">${entete("", `<span class="mini doux">Personnel</span>`)}
    ${P.ongletsStats("stats")}<h1>${S.an === "tout" ? "Depuis le début" : "Mon année " + S.an}</h1>
    <div class="pastilles">${ans.map((a) => `<button class="pastille ${S.an === String(a) ? "on" : ""}" data-an="${a}">${a}</button>`).join("")}<button class="pastille ${S.an === "tout" ? "on" : ""}" data-an="tout">Depuis le début</button></div>
    <div class="carte"><div class="ligne ecart petit"><b>Heures d'écoute par ${S.an === "tout" ? "année" : "mois"}</b><span class="doux">${virg(st.heures)} h · ${virg(st.n)} écoutes</span></div>
      <div class="barres" role="img" aria-label="Heures d'écoute : ${serie.map(([l, h]) => l + " " + virg(h) + " h").join(", ")}">${serie.map(([l, h]) => `<div><i class="${h === max ? "max" : ""}" style="height:${Math.max(2, Math.round(h / max * 78))}px"></i><span>${l}</span></div>`).join("")}</div></div>
    <div><div class="surtitre">Artistes les plus écoutés</div>${st.artistes.map((a, i) => `<a class="rang" href="${P.lienArtiste(a.nom)}"><span class="n">${i + 1}</span><span class="x">${esc(a.nom)}</span><span class="mini doux">${virg(a.ms / 3.6e6, a.ms < 3.6e7 ? 1 : 0)} h</span></a>`).join("")}</div>
    <div><div class="surtitre">Morceaux les plus écoutés</div>${st.morceaux.map((m, i) => `<a class="rang" href="#/f/${encodeURIComponent(m.id)}"><span class="n">${i + 1}</span><span class="x">${esc(m.t)} <span class="doux">· ${esc(m.a)}</span></span><span class="mini doux">${virg(m.n)}</span></a>`).join("")}</div>
    <div class="cadre" id="genres"><div class="ligne ecart"><b>Genres</b><button class="btn" id="vgenres" ${spConnecte() ? "" : "disabled"}>Calculer</button></div><p class="mini pale" style="margin:0">${spConnecte() ? "D'après les genres que Spotify donne aux 10 artistes les plus écoutés." : "Connectez Spotify dans les réglages pour voir les genres."}</p></div>
    <div class="surtitre">Retrouvailles</div>
    <div class="retro">
      <div style="background:#2b1a12;border:1px solid #5a2e1c"><span class="mini" style="color:var(--or);font-weight:600">Il y a un an, à quelques jours près</span><span class="petit">${rt.ilYaUnAn ? `Vous écoutiez surtout <b>${esc(rt.ilYaUnAn.nom)}</b> (${rt.ilYaUnAn.n} écoute${rt.ilYaUnAn.n > 1 ? "s" : ""})` : "Rien dans le journal à cette date."}</span>${rt.ilYaUnAn ? `<a class="petit" href="${P.lienArtiste(rt.ilYaUnAn.nom)}">Réécouter</a>` : ""}</div>
      <div style="background:var(--fond2);border:1px solid var(--trait2)"><span class="mini" style="color:var(--moutarde);font-weight:600">Perdu de vue</span><span class="petit">${rt.perdu ? `<b>${esc(rt.perdu.nom)}</b> : ${virg(rt.perdu.n)} écoutes, plus rien depuis ${esc(dateFr(rt.perdu.dernier))}` : "Aucun artiste très écouté n'a été délaissé."}</span>${rt.perdu ? `<a class="petit" href="${P.lienArtiste(rt.perdu.nom)}">Y revenir</a>` : ""}</div>
    </div><a class="btn" href="#/retrouvailles">Tous mes morceaux perdus de vue</a></div>`;
  $app.querySelectorAll("[data-an]").forEach((b) => b.onclick = () => { S.an = b.dataset.an; S.genres = null; vueStats(); });
  const g = document.getElementById("vgenres");
  if (S.genres?.an === S.an) afficherGenres(S.genres.l);
  if (g) g.onclick = async () => {
    g.disabled = true; g.textContent = "Calcul…";
    try {
      const cache = lsGet("fb-genres") || {}; const compte = new Map();
      for (const a of st.artistes) {
        if (!cache[a.nom]) { const r = await sp(`/search?type=artist&limit=1&q=${encodeURIComponent(a.nom)}`); cache[a.nom] = r?.artists?.items?.[0]?.genres || []; }
        for (const gn of cache[a.nom]) compte.set(gn, (compte.get(gn) || 0) + a.ms);
      }
      lsSet("fb-genres", cache);
      S.genres = { an: S.an, l: [...compte.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8) }; afficherGenres(S.genres.l);
    } catch (e) { toast(e.message); g.disabled = false; g.textContent = "Calculer"; }
  };
}
function afficherGenres(l) {
  const z = document.getElementById("genres"); if (!z) return;
  z.innerHTML = `<b>Genres</b>${l.length ? `<div class="pastilles" style="flex-wrap:wrap">${l.map(([gn]) => `<span class="pastille" style="display:inline-flex;align-items:center;min-height:36px;cursor:default">${esc(gn)}</span>`).join("")}</div>` : `<p class="mini pale" style="margin:0">Spotify ne donne pas de genre pour ces artistes.</p>`}<p class="mini pale" style="margin:0">Genres attribués par Spotify aux 10 artistes les plus écoutés, du plus au moins présent.</p>`;
}

// ================= CARNET =================
function vueCarnet() {
  nav("carnet");
  const filtre = S.carnet;
  const l = [...S.coeurs.values()].filter((c) => filtre === "tous" || c.uid === filtre).sort((a, b) => (b.ajouteLe?.toMillis?.() || Date.now()) - (a.ajouteLe?.toMillis?.() || Date.now()));
  const notes = [...S.notes.entries()].filter(([, n]) => (n.notes || {})[S.user.uid]).sort((a, b) => b[1].notes[S.user.uid] - a[1].notes[S.user.uid]);
  $app.innerHTML = `<div class="contenu">${entete("Le carnet", boutonReglages())}${P.ongletsCarnet("carnet")}
    <div class="pastilles"><button class="pastille ${filtre === "tous" ? "on" : ""}" data-c="tous">Nous deux</button>${S.membres.map((m) => `<button class="pastille ${filtre === m.uid ? "on" : ""}" data-c="${m.uid}">${esc(m.nom)}</button>`).join("")}</div>
    <div class="surtitre">Coups de cœur FIP · ${l.length}</div>
    <div>${l.map((c) => `<div class="morceau">${pochette(c.image, c.cle, "#/f/" + encodeURIComponent(c.cle))}<div class="txt"><span class="t">${esc(c.titre)}</span><span class="a">${esc(c.artiste)}</span><span class="mini pale">${esc(nomDe(c.uid))}${c.diffuseLe ? " · " + esc(dateFr(c.diffuseLe)) : ""} · ${esc(nomStation(c.antenne || "FIP"))}</span></div></div>`).join("") || `<p class="doux">Aucun coup de cœur pour l'instant : touchez le cœur d'un morceau dans l'onglet FIP.</p>`}</div>
    ${notes.length ? `<div class="surtitre">Mes notes</div><div>${notes.slice(0, 50).map(([id, n]) => `<a class="rang" href="#/${n.type === "album" ? "album" : "f"}/${encodeURIComponent(n.spotifyId || id.replace(/^k_/, ""))}"><span class="x">${n.type === "album" ? `<i>${esc(n.titre)}</i> <span class="mini pale">(album)</span>` : esc(n.titre)} <span class="doux">· ${esc(n.artiste)}</span></span><span class="mini" style="color:var(--or)">${n.notes[S.user.uid]}/10</span></a>`).join("")}</div>` : ""}</div>`;
  $app.querySelectorAll("[data-c]").forEach((b) => b.onclick = () => { S.carnet = b.dataset.c; vueCarnet(); });
}

// ================= RÉGLAGES =================
const bascule = (id, titre, texte, on) => `<label class="bascule"><span><b class="petit" style="display:block">${titre}</b><span class="petit doux">${texte}</span></span><input type="checkbox" id="${id}" ${on ? "checked" : ""}></label>`;
function autoSync() {
  const d = S.sync || {}; const l = d.synchros || [];
  return `${bascule("bauto", "Synchronisation automatique", "Vos écoutes rejoignent le journal plusieurs fois par jour, même appli fermée.", d.auto !== false)}
    ${l.length ? `<div class="petit">${l.slice(0, 4).map((x) => `<div class="ligne ecart"><span>${esc(new Date(x.t).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}</span><span class="doux">${x.n ? `+ ${x.n} écoute${x.n > 1 ? "s" : ""}` : "rien de nouveau"}</span></div>`).join("")}</div>` : `<p class="mini pale" style="margin:0">Pas encore de passage automatique. En attendant, ouvrez Face B au moins une fois par jour : Spotify ne garde que les 50 dernières écoutes.</p>`}`;
}
async function vueReglages() {
  nav("");
  const admin = (S.user.email || "").toLowerCase() === ADMIN_EMAIL;
  const sync = lsGet("fb-sp-apres");
  $app.innerHTML = `<div class="contenu">${entete("Réglages", `<a class="btn" href="#/" style="padding:0 12px">${svg("retour", 18)}</a>`)}
    <div class="carte"><b>Spotify</b>${S.sync?.erreur && !spConnecte() ? `<div class="erreur">Spotify demande de vous reconnecter pour reprendre la synchronisation.</div>` : ""}${spConnecte() ? `<p class="petit doux" style="margin:0">Connecté. Vos nouvelles écoutes s'ajoutent au journal à chaque ouverture de l'appli${sync ? ` (dernière : ${esc(new Date(sync).toLocaleString("fr-FR"))})` : ""}. </p>${autoSync()}<div class="ligne" style="flex-wrap:wrap"><button class="btn" id="spsync">Ajouter mes dernières écoutes</button><button class="btn" id="spdec">Déconnecter Spotify</button></div>${S.releve ? `<p class="mini doux" style="margin:0">Dernier relevé : Spotify annonce ${S.releve.auj} écoute${S.releve.auj > 1 ? "s" : ""} aujourd'hui${S.releve.derniere ? `, la plus récente le ${esc(new Date(S.releve.derniere).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}` : ""}. Un morceau passé avant la fin peut manquer.</p>` : ""}` : `<p class="petit doux" style="margin:0">Pour ajouter les morceaux de FIP à votre playlist et suivre vos écoutes.</p><button class="btn plein" id="spcon">Connecter mon compte Spotify</button>`}</div>
    <div class="carte"><b>Importer mon historique Spotify</b><p class="petit doux" style="margin:0">Le fichier ZIP de l'« historique de streaming étendu », ou les fichiers « Streaming_History_Audio_….json » qu'il contient. Vous pouvez réimporter sans créer de doublons.</p>
      <label class="btn plein" style="cursor:pointer">Choisir le fichier<input id="fic" type="file" accept=".zip,.json,application/json,application/zip" multiple hidden></label><div id="imp" class="petit"></div>
      <p class="mini pale" style="margin:0">Journal : ${virg(S.ix.ecoutes.length)} écoutes enregistrées${S.ix.ecoutes.length ? `, du ${esc(dateFr(S.ix.ecoutes[0][0]))} au ${esc(dateFr(S.ix.ecoutes.at(-1)[0]))}` : ""}. Il reste personnel : seuls vous et vos statistiques le voyez.</p></div>
    <div class="carte"><b>Partage</b>${bascule("bgouts", "Goûts croisés", "Partage vos 50 artistes les plus écoutés des 12 derniers mois et leurs heures.", S.partage)}${bascule("bdeux", "Aimés à deux", "Ajoute les coups de cœur communs à votre playlist Spotify.", S.sync?.deuxActif !== false)}</div>
    <div class="carte"><b>Clé Radio France</b><p class="petit doux" style="margin:0">Partagée par la famille. Elle permet 1 000 requêtes par jour.</p>
      <div class="ligne"><input class="saisie" id="rf" type="password" autocomplete="off" placeholder="${S.reglages.rf ? "Clé enregistrée — collez-en une autre pour la changer" : "Collez la clé ici"}" aria-label="Clé Radio France"><button class="btn" id="okrf">Enregistrer</button></div>
      ${S.reglages.rf ? `<button class="btn" id="testrf">Tester la clé et la profondeur de la liste</button>` : ""}<div id="resrf" class="petit"></div></div>
    ${admin ? `<div class="carte"><b>Membres</b><div class="petit doux">${S.membres.map((m) => esc(m.nom) + " (" + esc(m.email) + ")").join("<br>")}</div>
      <form id="finv"><div class="deux"><label class="champ">Prénom<input class="saisie" name="n" required></label><label class="champ">Adresse e-mail<input class="saisie" name="e" type="email" required></label></div><button class="btn" type="submit">Autoriser cette adresse</button></form>
      <p class="mini pale" style="margin:0">La personne crée ensuite son compte avec cette adresse sur la page d'accueil de Face B.</p></div>` : ""}
    <div class="carte"><span class="petit doux">Connecté en tant que ${esc(S.moi.nom)} (${esc(S.user.email)})</span><button class="btn" id="dec">Se déconnecter</button></div>
    <p class="mini pale">Données des morceaux : Radio France (API ouverte) et Spotify.</p></div>`;
  const $ = (id) => document.getElementById(id);
  $("dec").onclick = () => signOut(auth);
  const regler = (id, fn) => { const c = $(id); if (c) c.onchange = async () => { try { await fn(c.checked); toast("Réglage enregistré."); } catch { c.checked = !c.checked; toast("Réglage non enregistré."); } }; };
  regler("bauto", async (v) => { await setDoc(spRef(), { auto: v }, { merge: true }); S.sync = { ...S.sync, auto: v }; });
  regler("bdeux", async (v) => { await setDoc(spRef(), { deuxActif: v }, { merge: true }); S.sync = { ...S.sync, deuxActif: v }; if (v) P.majDeux(); });
  regler("bgouts", async (v) => { if (v) await P.partagerGouts(); else await deleteDoc(P.refGouts(S.user.uid)); S.partage = v; });
  if ($("spcon")) $("spcon").onclick = () => spConnecter();
  if ($("spdec")) $("spdec").onclick = async () => { localStorage.removeItem("fb-sp"); try { await setDoc(spRef(), { refresh: null, access: null, exp: 0 }, { merge: true }); } catch { } vueReglages(); };
  if ($("spsync")) $("spsync").onclick = async (e) => { e.target.disabled = true; try { const n = await synchroRecentes(); toast(n ? `${n} écoute${n > 1 ? "s" : ""} ajoutée${n > 1 ? "s" : ""}.` : "Rien de nouveau."); } catch (er) { toast(er.message); } vueReglages(); };
  $("okrf").onclick = async () => { const v = $("rf").value.trim(); if (!v) return; await setDoc(doc(db, "fb_config", "reglages"), { rf: v }, { merge: true }); S.reglages.rf = v; localStorage.removeItem("fb-stations"); toast("Clé enregistrée."); vueReglages(); };
  if ($("testrf")) $("testrf").onclick = async (e) => {
    const z = $("resrf"); e.target.disabled = true; z.textContent = "Test en cours…";
    try {
      const l = await stations(); const out = [`Clé valide. Antennes FIP disponibles : ${l.map(nomStation).join(", ")}.`];
      for (const j of [1, 3, 7, 14, 30]) { const d = jourDebut(j) + 12 * 3600; const g = await grille("FIP", d, d + 3600); out.push(`Il y a ${j} jour${j > 1 ? "s" : ""} : ${g.length ? g.length + " morceaux trouvés" : "rien"}.`); if (!g.length) break; }
      z.innerHTML = out.map(esc).join("<br>");
    } catch (er) { z.innerHTML = `<div class="erreur">${esc(er.message)}</div>`; }
    e.target.disabled = false;
  };
  if ($("finv")) $("finv").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target; const em = f.e.value.trim().toLowerCase(); const nom = f.n.value.trim();
    const ref = doc(db, "fb_config", "invites"); const d = (await getDoc(ref)).data() || {};
    await setDoc(ref, { liste: [...new Set([...(d.liste || []), em])], noms: { ...(d.noms || {}), [em.replace(/\./g, ",")]: nom } });
    toast(`${nom} peut maintenant créer son compte avec ${em}.`, 5000); f.reset();
  };
  $("fic").onchange = async (e) => {
    const z = $("imp"); const fichiers = [...e.target.files]; if (!fichiers.length) return;
    try {
      z.textContent = "Lecture du fichier…";
      const textes = [];
      for (const f of fichiers) {
        if (/\.zip$/i.test(f.name)) {
          if (!window.JSZip) await new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"; s.onload = ok; s.onerror = () => ko(new Error("Lecture du ZIP impossible (pas de réseau ?)")); document.head.appendChild(s); });
          const zip = await window.JSZip.loadAsync(f);
          for (const nom of Object.keys(zip.files)) if (/Streaming_?History.*\.json$/i.test(nom) && !/Video/i.test(nom)) textes.push(await zip.files[nom].async("string"));
        } else textes.push(await f.text());
      }
      const { ecoutes, ignores, plages } = lireExport(textes);
      if (!ecoutes.length) { z.innerHTML = `<div class="erreur">Aucune écoute trouvée. Choisissez le ZIP envoyé par Spotify, ou les fichiers « Streaming_History_Audio ».</div>`; return; }
      z.textContent = `${virg(ecoutes.length)} écoutes lues, enregistrement…`;
      const { ajouts: n, remplacees } = await enregistrerEcoutes(ecoutes, (i, t) => { z.textContent = `Enregistrement : ${i} mois sur ${t}…`; }, plages);
      z.innerHTML = `<b>Import terminé.</b> ${virg(n)} écoutes ajoutées (${virg(ecoutes.length - n)} déjà présentes, ${virg(ignores)} ignorées : moins de 30 secondes, podcasts ou vidéos).${remplacees ? ` ${virg(remplacees)} écoutes notées au fil de l'eau ont été remplacées par celles de l'export, pour éviter les doublons.` : ""}`;
    } catch (er) { z.innerHTML = `<div class="erreur">Import interrompu : ${esc(er.message)}</div>`; }
  };
}

spRetour();
