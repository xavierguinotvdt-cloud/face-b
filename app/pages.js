// Pages ajoutées à Face B : artiste, discographie, album, « Ce jour-là », carnet à deux, envois, bilan, habitudes, goûts croisés, retrouvailles.
import { doc, getDoc, getDocs, setDoc, updateDoc, collection, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { norm, statistiques, bilan, habitudes, jourDe, delaisses, ecoutesArtiste, topArtistes, base } from "./historique.js";

export function creerPages(o) {
  const { S, $app, db, sp, spConnecte, esc, virg, dateFr, heureFr, ilYa, svg, couleur, entete, boutonReglages, nav, toast, lsGet, lsSet, cleMorceau, nomDe, autres, rendre } = o;
  const vue = (html) => { $app.innerHTML = `<div class="contenu">${html}</div>`; };
  const retour = (href, texte = "Retour") => `<div><a class="btn" href="${href}" style="padding:0 14px 0 10px">${svg("retour", 18)}${esc(texte)}</a></div>`;
  const s_ = (n) => (n > 1 ? "s" : "");
  const pluriel = (n, mot) => `${virg(n)} ${mot}${s_(n)}`;
  const lienArtiste = (nom) => "#/artiste/" + encodeURIComponent(nom);
  const lienDisco = (nom) => "#/disco/" + encodeURIComponent(nom);
  const spLien = (type, id, texte) => id ? `https://open.spotify.com/${type}/${id}` : `https://open.spotify.com/search/${encodeURIComponent(texte)}`;
  const vrai = (id) => id && !/^x/.test(id);
  const ecouter = (href, nom) => `<a class="coeur" style="color:var(--or)" href="${esc(href)}" target="_blank" rel="noopener" aria-label="Écouter ${esc(nom)} sur Spotify">${svg("lecture", 18, true)}</a>`;
  const vignette = (img, cle) => img ? `<img class="pochette" src="${esc(img)}" alt="" width="48" height="48" loading="lazy">` : `<span class="pochette" style="background:${couleur(cle)}"><span></span></span>`;
  const onglets = (l, actif) => `<div class="pastilles">${l.map(([t, h]) => `<a class="pastille ${h === actif ? "on" : ""}" href="#/${h}" ${h === actif ? 'aria-current="page"' : ""}>${t}</a>`).join("")}</div>`;
  const ongletsJournal = (a) => onglets([["Recherche", "journal"], ["Ce jour-là", "jour"]], a);
  const ongletsStats = (a) => onglets([["Chiffres", "stats"], ["Bilan", "bilan"], ["Habitudes", "habitudes"], ["Goûts", "gouts"]], a);
  const ongletsCarnet = (a) => onglets([["Coups de cœur", "carnet"], ["À deux", "deux"], ["Pour toi" + (nonLus() ? ` · ${nonLus()}` : ""), "pourtoi"]], a);
  const nonLus = () => [...S.recus.values()].filter((e) => !e.vuLe).length;
  const barres = (serie) => { const max = Math.max(...serie.map((x) => x[1]), 0.01); return `<div class="barres" role="img" aria-label="Heures d'écoute : ${serie.map(([l, h]) => l + " " + virg(h, 1) + " h").join(", ")}">${serie.map(([l, h]) => `<div><i class="${h === max ? "max" : ""}" style="height:${Math.max(2, Math.round(h / max * 78))}px"></i><span>${l}</span></div>`).join("")}</div>`; };
  const annees = () => [...new Set(S.ix.ecoutes.map(([ts]) => new Date(ts * 1000).getFullYear()))].sort((a, b) => b - a);
  const choixAnnee = (tout) => `<label class="champ" style="flex:none">Année<select id="an">${annees().map((a) => `<option value="${a}" ${S.an === String(a) ? "selected" : ""}>${a}</option>`).join("")}${tout ? `<option value="tout" ${S.an === "tout" ? "selected" : ""}>Depuis le début</option>` : ""}</select></label>`;
  const vide = (titre, tete) => vue(`${entete(titre, boutonReglages())}${tete}<p class="doux">Cette page se remplira avec votre journal d'écoute : importez votre historique ou connectez Spotify.</p><a class="btn plein" href="#/reglages">Ouvrir les réglages</a>`);
  const erreur = (e) => `<div class="erreur">${esc(e.message)}</div>`;
  const encoreLa = (h) => location.hash === h;

  // ---------- Spotify : artiste et discographie (gardés 7 jours sur l'appareil) ----------
  const garder = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify({ t: Date.now(), v })); } catch { Object.keys(localStorage).filter((k) => /^fb-(g|di|bio)-/.test(k)).forEach((k) => localStorage.removeItem(k)); } };
  const garde = (cle, jours = 7) => { const c = lsGet(cle); return c && Date.now() - c.t < jours * 864e5 ? c.v : null; };
  async function artisteSpotify(nom) {
    const n = norm(nom) || nom; const c = garde("fb-ar-" + n, 30); if (c) return c;
    // par un morceau déjà écouté : c'est ainsi qu'on ne confond pas deux artistes du même nom
    let id = null; const m = [...S.ix.morceaux.values()].find((x) => vrai(x.id) && norm(x.a) === norm(nom));
    const memes = (l) => (l || []).find((a) => a.name === nom) || (l || []).find((a) => norm(a.name) === norm(nom));
    if (m) { const t = await sp("/tracks/" + m.id).catch((e) => { if (/404/.test(e.message)) return null; throw e; }); id = (memes(t?.artists) || memes(t?.album?.artists))?.id; }
    if (!id) { const c2 = [...S.coeurs.values()].find((x) => x.spotifyId && norm(x.artiste).startsWith(norm(nom))); if (c2) { const t = await sp("/tracks/" + c2.spotifyId).catch(() => null); id = memes(t?.artists)?.id; } }
    if (!id) { const r = await sp(`/search?type=artist&limit=5&q=${encodeURIComponent(nom)}`); id = memes(r?.artists?.items)?.id; }
    if (!id) return null;
    const a = await sp("/artists/" + id); const v = { id, nom: a.name, image: a.images?.[1]?.url || a.images?.[0]?.url || null };
    garder("fb-ar-" + n, v); return v;
  }
  async function discographie(idArtiste) {
    const c = garde("fb-di-" + idArtiste); if (c) return c;
    const l = [];
    for (let off = 0; off < 300; off += 10) {
      const r = await sp(`/artists/${idArtiste}/albums?include_groups=album,single,compilation&limit=10&offset=${off}`);
      for (const a of r?.items || []) if (a?.id && a.name) l.push({ id: a.id, nom: a.name, type: a.album_type, an: (a.release_date || "").slice(0, 4), d: a.release_date || "", image: a.images?.slice(-2)[0]?.url || null });
      if (!r?.next) break;
    }
    garder("fb-di-" + idArtiste, l); return l;
  }
  // rapproche la discographie du journal ; les rééditions (« Deluxe », « Remastered »…) sont regroupées
  function rapprocher(l, nom) {
    const par = new Map(); for (const [, id] of ecoutesArtiste(S.ix, nom)) { const m = S.ix.morceaux.get(id); const k = base(m.al); par.set(k, (par.get(k) || 0) + 1); }
    const vus = new Map();
    for (const a of l) { const k = a.type + "|" + base(a.nom); const x = vus.get(k); if (!x) vus.set(k, { ...a, k: base(a.nom) }); else { const d = [x.d, a.d].filter(Boolean).sort()[0] || ""; const m = a.nom.length < x.nom.length ? a : x; vus.set(k, { ...m, d, an: d.slice(0, 4), k: x.k }); } }
    const r = [...vus.values()].sort((a, b) => b.d.localeCompare(a.d)); const albums = new Set(r.filter((a) => a.type === "album").map((a) => a.k));
    for (const a of r) { a.double = a.type !== "album" && albums.has(a.k); a.n = a.double ? 0 : par.get(a.k) || 0; }
    return r;
  }

  // ---------- biographie : Wikipédia en français ----------
  const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error("Wikipédia " + r.status); return r.json(); };
  async function biographie(idArtiste, nom) {
    const c = garde("fb-bio-" + idArtiste, 30); if (c) return c;
    let titre = null, en = null, sur = false;
    const q = (await json(`https://www.wikidata.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent("haswbstatement:P1902=" + idArtiste)}&format=json&origin=*`)).query?.search?.[0]?.title;
    if (q) { const l = (await json(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${q}&props=sitelinks&sitefilter=frwiki%7Cenwiki&format=json&origin=*`)).entities?.[q]?.sitelinks || {}; titre = l.frwiki?.title; en = l.enwiki?.title; sur = true; }
    let v = { absent: true, en: en ? "https://en.wikipedia.org/wiki/" + encodeURIComponent(en.replace(/ /g, "_")) : null };
    if (titre || !sur) {
      const p = (await json(`https://fr.wikipedia.org/w/api.php?action=query&prop=extracts%7Cinfo%7Cdescription&exintro=1&explaintext=1&inprop=url&redirects=1&titles=${encodeURIComponent(titre || nom)}&format=json&formatversion=2&origin=*`)).query?.pages?.[0];
      // sans lien certain avec Spotify, on n'accepte que la page d'un musicien portant exactement ce nom
      const musique = /musi|chant|groupe|rapp|compositeur|compositrice|disc.jockey|\bDJ\b|guitar|pianiste|orchestre|interprète/i.test((p?.description || "") + " " + (p?.extract || "").slice(0, 250));
      if (p && !p.missing && p.extract && (titre || (musique && norm(p.title) === norm(nom)))) v = { texte: p.extract.trim(), url: p.canonicalurl || p.fullurl };
    }
    garder("fb-bio-" + idArtiste, v); return v;
  }
  // genres : Wikidata, car Spotify ne les fournit plus ; l'artiste est retrouvé par son identifiant Spotify
  async function genresArtistes(noms) {
    const W = "https://www.wikidata.org/w/api.php?format=json&origin=*&"; const par = new Map();
    for (const nom of noms) {
      const a = await artisteSpotify(nom); if (!a) continue;
      let ids = garde("fb-ge-" + a.id, 60);
      if (!ids) {
        const q = (await json(`${W}action=query&list=search&srprop=&srsearch=${encodeURIComponent("haswbstatement:P1902=" + a.id)}`)).query?.search?.[0]?.title;
        ids = q ? ((await json(`${W}action=wbgetclaims&entity=${q}&property=P136`)).claims?.P136 || []).filter((c) => c.rank !== "deprecated").map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean) : [];
        garder("fb-ge-" + a.id, ids);
      }
      if (ids.length) par.set(nom, [...new Set(ids)]);
    }
    const noms_ = lsGet("fb-genres-noms") || {}; const manque = [...new Set([...par.values()].flat())].filter((i) => !noms_[i]);
    for (let i = 0; i < manque.length; i += 50) { const e = (await json(`${W}action=wbgetentities&ids=${manque.slice(i, i + 50).join("%7C")}&props=labels&languages=fr&languagefallback=1`)).entities || {}; for (const [id, x] of Object.entries(e)) { const l = x.labels?.fr?.value; if (l) noms_[id] = l[0].toUpperCase() + l.slice(1); } }
    lsSet("fb-genres-noms", noms_);
    return new Map([...par].map(([n, ids]) => [n, ids.map((i) => noms_[i]).filter(Boolean)]).filter((x) => x[1].length));
  }
  function court(t, max = 480) { const p = t.split("\n")[0]; if (p.length <= max) return p; const c = p.slice(0, max); const i = c.lastIndexOf(". "); return i > 150 ? c.slice(0, i + 1) : c.slice(0, c.lastIndexOf(" ")) + "…"; }

  // ---------- page artiste ----------
  async function vueArtiste(r) {
    nav("journal"); const h = location.hash; const nom = r.id; const e = ecoutesArtiste(S.ix, nom); const ms = e.reduce((t, x) => t + x[2], 0);
    const parAn = new Map(); const top = new Map();
    for (const [ts, id, d] of e) { const a = new Date(ts * 1000).getFullYear(); parAn.set(a, (parAn.get(a) || 0) + d); const m = S.ix.morceaux.get(id); const k = norm(m.t); const x = top.get(k) || { ...m, n: 0 }; x.n++; top.set(k, x); }
    const ans = [...parAn.keys()]; const serie = []; if (ans.length) for (let a = Math.min(...ans); a <= new Date().getFullYear(); a++) serie.push([String(a).slice(2), (parAn.get(a) || 0) / 3.6e6]);
    const mesNotes = [...S.notes.values()].filter((n) => norm(n.artiste) === norm(nom)).map((n) => (n.notes || {})[S.user.uid]).filter(Boolean);
    const moy = mesNotes.length ? virg(mesNotes.reduce((a, b) => a + b, 0) / mesNotes.length, 1) : "–";
    vue(`${`<div><a class="btn" href="javascript:history.back()" style="padding:0 14px 0 10px">${svg("retour", 18)}Retour</a></div>`}
      <div class="ligne" style="gap:16px"><div id="photo" class="photo" style="background:${couleur(nom)}"></div><div style="min-width:0"><h1 style="font-size:30px;overflow-wrap:anywhere">${esc(nom)}</h1><div class="petit doux" style="margin-top:6px">${e.length ? "Première écoute le " + esc(dateFr(e[0][0])) : "Pas encore dans votre journal"}</div></div></div>
      <a class="btn plein" id="ouvrir" href="${spLien("artist", null, nom)}" target="_blank" rel="noopener">${svg("lecture", 18, true)}Ouvrir l'artiste sur Spotify</a>
      <div class="cadre" id="bio"><b>Biographie</b><p class="petit doux" style="margin:0">${spConnecte() ? "Recherche…" : "Connectez Spotify dans les réglages pour afficher la biographie."}</p></div>
      ${e.length ? `<div class="chiffres"><div><b>${virg(e.length)}</b><span>écoute${s_(e.length)}</span></div><div><b>${virg(ms / 3.6e6, ms < 3.6e7 ? 1 : 0)} h</b><span>d'écoute</span></div><div><b>${moy}</b><span>note moyenne</span></div></div>
      <div class="carte"><div class="ligne ecart petit"><b>Heures d'écoute par année</b></div>${barres(serie)}</div>
      <div><div class="surtitre">Vos morceaux préférés</div>${[...top.values()].sort((a, b) => b.n - a.n).slice(0, 5).map((m, i) => `<a class="rang" href="#/f/${encodeURIComponent(m.id)}"><span class="n">${i + 1}</span><span class="x">${esc(m.t)}</span><span class="mini doux">${pluriel(m.n, "écoute")}</span></a>`).join("")}</div>` : ""}
      <div id="disco"><div class="surtitre">Discographie</div><p class="petit doux">${spConnecte() ? "Chargement…" : "Connectez Spotify dans les réglages pour afficher la discographie."}</p></div>`);
    if (!spConnecte()) return;
    const zb = document.getElementById("bio"), zd = document.getElementById("disco"); let a;
    try { a = await artisteSpotify(nom); } catch (er) { if (encoreLa(h)) { zd.innerHTML = erreur(er); zb.remove(); } return; }
    if (!encoreLa(h) || !zb.isConnected) return;
    if (!a) { zb.remove(); zd.innerHTML = `<p class="petit doux">Artiste introuvable sur Spotify.</p>`; return; }
    document.getElementById("ouvrir").href = spLien("artist", a.id);
    if (a.image) document.getElementById("photo").innerHTML = `<img src="${esc(a.image)}" alt="">`;
    biographie(a.id, nom).then((b) => {
      if (!zb.isConnected) return;
      zb.innerHTML = b.texte ? `<b>Biographie</b><div style="font-size:14px;line-height:1.55">${esc(court(b.texte))}</div><div class="ligne ecart"><span class="mini doux">Source : Wikipédia (CC BY-SA)</span><a class="petit" href="${esc(b.url)}" target="_blank" rel="noopener">Lire la suite</a></div>`
        : `<b>Biographie</b><p class="petit doux" style="margin:0">Pas d'article trouvé dans Wikipédia en français.</p>${b.en ? `<a class="petit" href="${esc(b.en)}" target="_blank" rel="noopener">Lire l'article en anglais</a>` : ""}`;
    }).catch(() => { if (zb.isConnected) zb.innerHTML = `<b>Biographie</b><p class="petit doux" style="margin:0">Wikipédia ne répond pas pour l'instant.</p>`; });
    try {
      const l = rapprocher(await discographie(a.id), nom); if (!zd.isConnected) return;
      const mieux = l.filter((x) => x.type === "album").sort((x, y) => y.n - x.n || y.d.localeCompare(x.d)).slice(0, 3); const trois = mieux.length ? mieux : l.slice(0, 3);
      zd.innerHTML = `<div class="ligne ecart"><div class="surtitre">Discographie</div><a class="petit lienh" href="${lienDisco(nom)}">Tout voir (${l.length})</a></div><div class="grille3">${trois.map((x) => `<a href="#/album/${x.id}"><span class="carre" style="background:${couleur(x.nom)}">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy">` : ""}</span><b>${esc(x.nom)}</b><span class="mini doux">${esc(x.an)}</span></a>`).join("")}</div>`;
    } catch (er) { if (zd.isConnected) zd.innerHTML = erreur(er); }
  }

  // ---------- discographie complète ----------
  let filtreDisco = "tout";
  async function vueDisco(r) {
    nav("journal"); const h = location.hash; const nom = r.id; const tete = retour(lienArtiste(nom), nom) + "<h1>Discographie</h1>";
    if (!spConnecte()) { vue(tete + `<p class="doux">Connectez Spotify dans les réglages pour afficher la discographie.</p><a class="btn plein" href="#/reglages">Ouvrir les réglages</a>`); return; }
    vue(tete + `<p class="doux">Chargement…</p>`);
    try {
      const a = await artisteSpotify(nom); if (!a) { if (encoreLa(h)) vue(tete + `<p class="doux">Artiste introuvable sur Spotify.</p>`); return; }
      const l = rapprocher(await discographie(a.id), nom); if (!encoreLa(h)) return;
      const total = ecoutesArtiste(S.ix, nom).length; const ailleurs = total - l.reduce((t, x) => t + x.n, 0); const ecoutes = l.filter((x) => x.n).length;
      const G = [["album", "Albums"], ["single", "EP et singles"], ["compilation", "Compilations"]].map(([t, n]) => [t, n, l.filter((x) => x.type === t)]).filter((g) => g[2].length);
      const dessiner = () => {
        vue(`${tete}<div class="petit doux">Vous avez écouté <b style="color:var(--texte)">${pluriel(ecoutes, "sortie")} sur ${l.length}</b>. Touchez la flèche pour ouvrir la sortie dans Spotify.</div>
          <div class="pastilles">${[["tout", "Tout", l], ...G].map(([t, n, x]) => `<button class="pastille ${filtreDisco === t ? "on" : ""}" data-t="${t}">${n} · ${x.length}</button>`).join("")}</div>
          ${G.filter((g) => filtreDisco === "tout" || filtreDisco === g[0]).map(([, n, x]) => `<div><div class="surtitre">${n}</div>${x.map((y) => `<div class="morceau"><a class="fiche" href="#/album/${y.id}">${vignette(y.image, y.nom)}<span class="txt"><span class="t">${esc(y.nom)}</span><span class="a">${esc(y.an)} · ${y.double ? "voir l'album du même nom" : y.n ? pluriel(y.n, "écoute") : '<span style="color:var(--or)">jamais écouté</span>'}</span></span></a>${ecouter(spLien("album", y.id), y.nom)}</div>`).join("")}</div>`).join("")}
          <p class="mini doux">${ailleurs > 0 ? `+ ${pluriel(ailleurs, "écoute")} sur d'autres sorties (collaborations, bandes originales…). ` : ""}Discographie fournie par Spotify, rééditions regroupées.</p>`);
        $app.querySelectorAll("[data-t]").forEach((b) => b.onclick = () => { filtreDisco = b.dataset.t; dessiner(); });
      };
      if (!G.some((g) => g[0] === filtreDisco)) filtreDisco = "tout"; dessiner();
    } catch (e) { if (encoreLa(h)) vue(tete + erreur(e)); }
  }

  // ---------- page album ----------
  async function vueAlbum(r) {
    nav("journal"); const h = location.hash;
    const tete = `<div><a class="btn" href="javascript:history.back()" style="padding:0 14px 0 10px">${svg("retour", 18)}Retour</a></div>`;
    if (!spConnecte()) { vue(tete + `<p class="doux">Connectez Spotify dans les réglages pour afficher les albums.</p>`); return; }
    let a = S.album?.id === r.id ? S.album : null;
    if (!a) {
      vue(tete + `<p class="doux">Chargement…</p>`);
      try {
        const x = await sp("/albums/" + encodeURIComponent(r.id)); const pistes = [...(x.tracks?.items || [])];
        for (let off = 50, plus = x.tracks?.next; plus && off < 500; off += 50) { const s = await sp(`/albums/${x.id}/tracks?limit=50&offset=${off}`); pistes.push(...(s?.items || [])); plus = s?.next; }
        a = S.album = { id: x.id, nom: x.name, artiste: x.artists?.[0]?.name || "", an: (x.release_date || "").slice(0, 4), image: x.images?.[1]?.url || x.images?.[0]?.url, pistes: pistes.map((p) => ({ id: p.id, t: p.name, a: p.artists?.[0]?.name || "" })) };
      } catch (e) { if (encoreLa(h)) vue(tete + erreur(e)); return; }
      if (!encoreLa(h)) return;
    }
    // un même morceau existe souvent sous plusieurs identifiants : on compte par titre et artiste
    const par = new Map(); for (const [, id] of S.ix.ecoutes) { const m = S.ix.morceaux.get(id); if (!m) continue; par.set(id, (par.get(id) || 0) + 1); }
    const titres = new Map(); for (const [id, n] of par) { const m = S.ix.morceaux.get(id); if (norm(m.a) !== norm(a.artiste)) continue; const k = norm(m.t) || m.t; titres.set(k, (titres.get(k) || 0) + n); }
    // titres identiques sur l'album (ex. « Exchange » et « (Exchange) ») : on s'en tient alors à l'identifiant exact
    const freq = new Map(); a.pistes.forEach((p) => { const k = norm(p.t) || p.t; freq.set(k, (freq.get(k) || 0) + 1); });
    const L = a.pistes.map((p) => { const k = norm(p.t) || p.t; return { ...p, n: freq.get(k) > 1 ? par.get(p.id) || 0 : Math.max(titres.get(k) || 0, par.get(p.id) || 0) }; });
    const total = L.reduce((t, p) => t + p.n, 0); const ec = L.filter((p) => p.n).length;
    const noteId = "al_" + a.id; const notes = S.notes.get(noteId)?.notes || {}; const ma = notes[S.user.uid] || 0;
    vue(`${tete}<div class="ligne" style="gap:16px"><span class="carre" style="width:132px;flex-shrink:0;background:${couleur(a.nom)}">${a.image ? `<img src="${esc(a.image)}" alt="">` : ""}</span><div style="min-width:0"><h1 style="overflow-wrap:anywhere">${esc(a.nom)}</h1><a class="lienh" href="${lienArtiste(a.artiste)}">${esc(a.artiste)}</a><div class="petit doux">${esc(a.an)}${total ? " · " + pluriel(total, "écoute") : ""}</div></div></div>
      <a class="btn plein" href="${spLien("album", a.id)}" target="_blank" rel="noopener">${svg("lecture", 18, true)}Écouter l'album sur Spotify</a>
      <div class="carte"><div class="ligne ecart"><b>Ma note de l'album</b><span class="petit" style="color:var(--or)">${ma ? ma + "/10" : "Pas encore noté"}</span></div><div class="notes">${Array.from({ length: 10 }, (_, i) => `<button data-n="${i + 1}" class="${i + 1 <= ma ? "on" : ""}" aria-label="Note ${i + 1} sur 10" aria-pressed="${i + 1 === ma}">${i + 1}</button>`).join("")}</div>${autres().length ? `<div class="petit doux">${autres().map((m) => `${esc(m.nom)} : ${notes[m.uid] ? notes[m.uid] + "/10" : "pas encore noté"}`).join(" · ")}</div>` : ""}</div>
      <div><div class="ligne ecart"><div class="surtitre">Morceaux</div><span class="petit doux">${ec} écouté${s_(ec)} sur ${L.length}</span></div>${L.map((p, i) => { const c = `<span class="n">${i + 1}</span><span class="x ${p.n ? "" : "doux"}">${esc(p.t)}</span><span class="mini ${p.n ? "doux" : ""}" ${p.n ? "" : 'style="color:var(--or)"'}>${p.n ? pluriel(p.n, "écoute") : "jamais écouté"}</span>`; return S.ix.morceaux.has(p.id) ? `<a class="rang" href="#/f/${p.id}">${c}</a>` : `<div class="rang">${c}</div>`; }).join("")}</div>`);
    $app.querySelectorAll("[data-n]").forEach((b) => b.onclick = async () => { const v = +b.dataset.n; try { await setDoc(doc(db, "fb_notes", noteId), { type: "album", titre: a.nom, artiste: a.artiste, spotifyId: a.id, notes: { [S.user.uid]: v === ma ? 0 : v }, majLe: serverTimestamp() }, { merge: true }); } catch { toast("Note non enregistrée."); } });
  }
  // depuis un morceau du journal, retrouve son album
  async function vueAlbumDe(r) {
    nav("journal"); const h = location.hash; if (!spConnecte()) { vue(`<p class="doux">Connectez Spotify dans les réglages pour afficher les albums.</p>`); return; }
    vue(`<p class="doux">Chargement…</p>`);
    try { const t = await sp("/tracks/" + encodeURIComponent(r.id)); if (encoreLa(h)) location.replace("#/album/" + t.album.id); } catch (e) { if (encoreLa(h)) vue(erreur(e)); }
  }

  // ---------- ce jour-là ----------
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  function vueJour() {
    nav("journal"); const tete = ongletsJournal("jour"); if (!S.ix.ecoutes.length) { vide("Ce jour-là", tete); return; }
    if (!S.jour) { const d = new Date(); d.setFullYear(d.getFullYear() - 1); S.jour = iso(d); }
    const [y, m, j] = S.jour.split("-").map(Number); const d = new Date(y, m - 1, j); const l = jourDe(S.ix, y, m, j);
    const min = l.reduce((t, x) => t + x[2], 0) / 6e4; const c = new Map(); l.forEach(([, id]) => { const a = S.ix.morceaux.get(id)?.a; c.set(a, (c.get(a) || 0) + 1); }); const top = [...c].sort((a, b) => b[1] - a[1])[0];
    const nom = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    vue(`${entete("Ce jour-là", boutonReglages())}${tete}<label class="champ" style="flex:none">Choisir une date<input id="dj" type="date" value="${S.jour}" min="${iso(new Date(S.ix.ecoutes[0][0] * 1000))}" max="${iso(new Date())}" style="color-scheme:dark"></label>
      <div class="ligne ecart"><button class="btn" data-d="-1">Jour précédent</button><button class="btn" data-d="1" ${S.jour >= iso(new Date()) ? "disabled" : ""}>Jour suivant</button></div>
      <div><h1 style="font-size:24px">${esc(nom[0].toUpperCase() + nom.slice(1))}</h1><div class="petit doux" style="margin-top:4px">${l.length ? `${pluriel(l.length, "écoute")} · ${min >= 60 ? `${Math.floor(min / 60)} h ${String(Math.floor(min % 60)).padStart(2, "0")}` : pluriel(Math.round(min), "minute")}${top && top[1] > 1 ? `, surtout ${esc(top[0])}` : ""}` : "Rien dans le journal ce jour-là."}</div></div>
      <div>${l.map(([ts, id]) => { const x = S.ix.morceaux.get(id) || {}; return `<div class="morceau"><div class="h">${heureFr(ts)}</div><a class="fiche" href="#/f/${encodeURIComponent(id)}">${vignette(null, x.al || x.a)}<span class="txt"><span class="t">${esc(x.t)}</span><span class="a">${esc(x.a)}</span></span></a>${ecouter(spLien("track", vrai(id) ? id : null, x.t + " " + x.a), x.t || "")}</div>`; }).join("")}</div>`);
    document.getElementById("dj").onchange = (e) => { if (e.target.value) { S.jour = e.target.value; vueJour(); } };
    $app.querySelectorAll("[data-d]").forEach((b) => b.onclick = () => { S.jour = iso(new Date(y, m - 1, j + +b.dataset.d)); vueJour(); });
  }

  // ---------- à deux ----------
  function communs() {
    const par = new Map(); for (const c of S.coeurs.values()) { const x = par.get(c.cle) || { ...c, qui: new Set(), t: 0 }; x.qui.add(c.uid); if (!x.spotifyId && c.spotifyId) { x.spotifyId = c.spotifyId; x.image = c.image; } x.t = Math.max(x.t, c.ajouteLe?.toMillis?.() || Date.now()); par.set(c.cle, x); }
    return [...par.values()].filter((c) => c.qui.has(S.user.uid) && c.qui.size > 1).sort((a, b) => b.t - a.t);
  }
  const refSp = () => doc(db, "fb_users", S.user.uid, "prive", "spotify");
  let enCours = false;
  // copie personnelle de la playlist « Aimés à deux », complétée dès qu'un coup de cœur devient commun
  async function majDeux() {
    if (enCours || !S.user || !spConnecte()) return; const l = communs().filter((c) => c.spotifyId); if (!l.length) return; enCours = true;
    try {
      const d = (await getDoc(refSp())).data() || {}; if (d.deuxActif === false) return; const faits = new Set(d.deuxFaits || []); const neufs = l.filter((c) => !faits.has(c.spotifyId)); S.deuxPl = d.deuxPlaylist || null; if (!neufs.length) return;
      let pl = d.deuxPlaylist; if (!pl) { pl = (await sp("/me/playlists", { method: "POST", body: JSON.stringify({ name: "Aimés à deux", public: false, description: "Les morceaux que nous aimons tous les deux, réunis par Face B." }) })).id; await setDoc(refSp(), { deuxPlaylist: pl }, { merge: true }); }
      for (let i = 0; i < neufs.length; i += 100) { const lot = neufs.slice(i, i + 100); await sp(`/playlists/${pl}/items`, { method: "POST", body: JSON.stringify({ uris: lot.map((c) => "spotify:track:" + c.spotifyId) }) }); lot.forEach((c) => faits.add(c.spotifyId)); await setDoc(refSp(), { deuxFaits: [...faits] }, { merge: true }); }
      S.deuxPl = pl; if (location.hash === "#/deux") vueDeux();
    } catch (e) { console.warn(e.message); } finally { enCours = false; }
  }
  function vueDeux() {
    nav("carnet"); const l = communs();
    vue(`${entete("Le carnet", boutonReglages())}${ongletsCarnet("deux")}<div class="carte"><b style="font-size:20px">Aimés à deux</b><div class="petit doux">${l.length ? `${pluriel(l.length, "morceau").replace(/morceaus/, "morceaux")} que vous avez aimé${s_(l.length)} tous les deux.` : "Aucun morceau en commun pour l'instant."} Un morceau s'ajoute tout seul dès que le second l'aime.</div>${S.deuxPl ? `<a class="btn plein" href="${spLien("playlist", S.deuxPl)}" target="_blank" rel="noopener">${svg("lecture", 18, true)}Ouvrir la playlist dans Spotify</a>` : ""}<div class="mini doux">Chacun a sa copie dans son propre Spotify, mise à jour à l'ouverture de Face B.</div></div>
      <div>${l.map((c) => `<div class="morceau"><a class="fiche" href="#/f/${encodeURIComponent(c.cle)}">${vignette(c.image, c.cle)}<span class="txt"><span class="t">${esc(c.titre)}</span><span class="a">${esc(c.artiste)}</span></span></a>${ecouter(spLien("track", c.spotifyId, c.titre + " " + c.artiste), c.titre)}</div>`).join("")}</div>`);
  }

  // ---------- pour toi ----------
  const quand = (e, k = "envoyeLe") => { const t = e[k]?.toMillis?.(); return t ? ilYa(t / 1000) : "à l'instant"; };
  function vuePourToi() {
    nav("carnet"); const tri = (m) => [...m.values()].sort((a, b) => (b.envoyeLe?.toMillis?.() || Date.now()) - (a.envoyeLe?.toMillis?.() || Date.now())); const R = tri(S.recus), E = tri(S.envoyes);
    const carte = (e, bas) => `<div class="carte"><div class="ligne" style="gap:12px">${vignette(e.image, e.artiste)}<div class="txt2"><b>${esc(e.titre)}</b><span class="petit doux">${esc(e.artiste)}</span></div>${ecouter(spLien("track", e.spotifyId), e.titre).replace("<a ", `<a data-e="${esc(e.id)}" `)}</div>${e.mot ? `<div style="font-size:14px;line-height:1.45;overflow-wrap:anywhere">« ${esc(e.mot)} »</div>` : ""}<div class="mini doux">${bas}</div></div>`;
    const A = autres();
    vue(`${entete("Le carnet", boutonReglages())}${ongletsCarnet("pourtoi")}${A.length ? `<a class="btn plein" href="#/envoyer">Envoyer un morceau${A.length === 1 ? " à " + esc(A[0].nom) : ""}</a>` : `<p class="petit doux">Vous pourrez vous envoyer des morceaux dès qu'une deuxième personne aura créé son compte.</p>`}
      <div class="surtitre">Reçus</div>${R.map((e) => carte(e, `${e.vuLe ? "" : '<b style="color:var(--or)">Nouveau</b> · '}${esc(nomDe(e.de))}, ${quand(e)}${e.ouvertLe ? " · ouvert dans Spotify" : ""}`)).join("") || `<p class="petit doux" style="margin:0">Rien pour l'instant.</p>`}
      ${E.length ? `<div class="surtitre">Envoyés</div>${E.map((e) => carte(e, `À ${esc(nomDe(e.a))}, ${quand(e)}${e.ouvertLe ? " · ouvert dans Spotify" : e.vuLe ? " · vu" : ""}`)).join("")}` : ""}`);
    $app.querySelectorAll("[data-e]").forEach((b) => b.addEventListener("click", () => { const e = S.recus.get(b.dataset.e); if (e && !e.ouvertLe) updateDoc(doc(db, "fb_envois", e.id), { ouvertLe: serverTimestamp() }).catch(() => { }); }));
    // marqués « vus » après quelques secondes, le temps de lire l'étiquette « Nouveau »
    clearTimeout(vuePourToi.t); vuePourToi.t = setTimeout(() => { if (location.hash === "#/pourtoi") R.filter((e) => !e.vuLe).forEach((e) => updateDoc(doc(db, "fb_envois", e.id), { vuLe: serverTimestamp() }).catch(() => { })); }, 4000);
  }
  function vueEnvoyer() {
    nav("carnet"); const A = autres(); let choisi = S.aEnvoyer || null; S.aEnvoyer = null;
    if (!A.length) { vue(retour("#/pourtoi") + `<p class="doux">Une deuxième personne doit d'abord créer son compte.</p>`); return; }
    vue(`${retour("#/pourtoi", "Annuler")}<h1>${A.length === 1 ? "Pour " + esc(A[0].nom) : "Envoyer un morceau"}</h1>
      ${A.length > 1 ? `<label class="champ" style="flex:none">Destinataire<select id="qui">${A.map((m) => `<option value="${m.uid}">${esc(m.nom)}</option>`).join("")}</select></label>` : ""}
      ${spConnecte() ? `<label class="champ" style="flex:none">Morceau<input id="qe" type="search" placeholder="Titre ou artiste" autocomplete="off"></label>` : choisi ? "" : `<p class="doux">Connectez Spotify dans les réglages pour chercher un morceau.</p>`}
      <div id="re"></div><label class="champ" style="flex:none">Un petit mot (facultatif)<textarea id="mot" rows="4" maxlength="500"></textarea></label><button class="btn plein" id="go" disabled>Envoyer</button><p class="petit doux" style="margin:0">Le morceau apparaîtra à la prochaine ouverture de Face B.</p>`);
    const z = document.getElementById("re"), go = document.getElementById("go"), q = document.getElementById("qe"); let n = 0, t;
    const ligne = (m, i) => `<button class="morceau choix" data-i="${i}">${vignette(m.image, m.artiste)}<span class="txt"><span class="t">${esc(m.titre)}</span><span class="a">${esc(m.artiste)}</span></span>${choisi === m ? '<b class="petit" style="color:var(--or)">Choisi</b>' : ""}</button>`;
    const montrer = (l) => { z.innerHTML = l.map(ligne).join(""); go.disabled = !choisi; z.querySelectorAll("[data-i]").forEach((b) => b.onclick = () => { choisi = l[+b.dataset.i]; montrer([choisi]); }); };
    if (choisi) montrer([choisi]);
    if (q) q.oninput = () => { clearTimeout(t); t = setTimeout(async () => { const v = q.value.trim(); if (v.length < 2) return; const moi = ++n; try { const r = await sp(`/search?type=track&limit=5&q=${encodeURIComponent(v)}`); if (moi !== n || !z.isConnected) return; choisi = null; const l = (r?.tracks?.items || []).map((x) => ({ spotifyId: x.id, titre: x.name, artiste: (x.artists || []).map((a) => a.name).join(", "), album: x.album?.name || "", image: x.album?.images?.slice(-2)[0]?.url || null })); if (l.length) montrer(l); else { go.disabled = true; z.innerHTML = '<p class="petit doux">Aucun morceau trouvé.</p>'; } } catch (e) { if (z.isConnected) z.innerHTML = erreur(e); } }, 350); };
    go.onclick = async () => {
      go.disabled = true; const a = document.getElementById("qui")?.value || A[0].uid;
      try { await setDoc(doc(collection(db, "fb_envois")), { de: S.user.uid, a, titre: choisi.titre, artiste: choisi.artiste, album: choisi.album || "", spotifyId: choisi.spotifyId, image: choisi.image || null, mot: document.getElementById("mot").value.trim(), envoyeLe: serverTimestamp(), vuLe: null, ouvertLe: null }); toast(`Envoyé à ${nomDe(a)}.`); location.hash = "#/pourtoi"; }
      catch (e) { go.disabled = false; toast(e.code === "permission-denied" ? "Envoi refusé : les nouvelles règles Firestore ne sont pas encore publiées." : "Envoi impossible.", 6000); }
    };
  }

  // ---------- bilan ----------
  function vueBilan() {
    nav("stats"); const tete = ongletsStats("bilan"); if (!S.ix.ecoutes.length) { vide("Mon bilan", tete); return; }
    const an = S.an !== "tout" && annees().includes(+S.an) ? S.an : String(annees()[0]); S.an = an; const st = statistiques(S.ix, an), b = bilan(S.ix, +an);
    const mois = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]; const pic = st.mois.indexOf(Math.max(...st.mois));
    const coeurs = [...S.coeurs.values()].filter((c) => c.uid === S.user.uid && new Date(c.ajouteLe?.toMillis?.() || Date.now()).getFullYear() === +an).length;
    const note = [...S.notes.values()].map((n) => [(n.notes || {})[S.user.uid] || 0, n]).sort((x, y) => y[0] - x[0])[0];
    vue(`${entete("Mon bilan", boutonReglages())}${tete}<div class="heros"><i aria-hidden="true"><i></i></i><span>${an}</span><b>${virg(st.heures)} h</b><span>de musique,<br>avec un pic en ${mois[pic]}</span></div>
      <div><div class="surtitre">Artistes de l'année</div>${st.artistes.slice(0, 5).map((a, i) => `<a class="rang" href="${lienArtiste(a.nom)}"><span class="n">${i + 1}</span><span class="x">${esc(a.nom)}</span><span class="mini doux">${virg(a.ms / 3.6e6, a.ms < 3.6e7 ? 1 : 0)} h</span></a>`).join("")}</div>
      <div class="retro"><div style="background:var(--fond2)"><span class="mini doux">Morceau de l'année</span><b>${esc(b.morceau.t)}</b><span class="petit doux">${esc(b.morceau.a)} · ${pluriel(b.morceau.n, "écoute")}</span></div>${b.album ? `<div style="background:var(--fond2)"><span class="mini doux">Album de l'année</span><b>${esc(b.album.al)}</b><span class="petit doux">${esc(b.album.a)} · ${pluriel(b.album.n, "écoute")}</span></div>` : ""}</div>
      <div class="chiffres"><div><b>${virg(b.decouverts)}</b><span>artiste${s_(b.decouverts)} écouté${s_(b.decouverts)} pour la première fois</span></div><div><b>${virg(coeurs)}</b><span>coup${s_(coeurs)} de cœur FIP</span></div><div><b>${virg(b.differents)}</b><span>morceaux différents</span></div></div>
      ${b.premiere ? `<p class="mini doux" style="margin:0">${an} est la première année de votre journal : tous les artistes y comptent comme des découvertes.</p>` : ""}
      ${note && note[0] ? `<div class="cadre"><b>Votre meilleure note, toutes années confondues</b><div class="petit doux">${esc(note[1].titre)}, de ${esc(note[1].artiste)} : ${note[0]}/10</div></div>` : ""}${choixAnnee()}`);
    document.getElementById("an").onchange = (e) => { S.an = e.target.value; vueBilan(); };
  }

  // ---------- habitudes ----------
  function vueHabitudes() {
    nav("stats"); const tete = ongletsStats("habitudes"); if (!S.ix.ecoutes.length) { vide("Mes habitudes", tete); return; }
    if (S.an !== "tout" && !annees().includes(+S.an)) S.an = String(annees()[0]); const x = habitudes(S.ix, S.an); const max = Math.max(...x.grille.flat(), 1);
    const J = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"]; const jl = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]; const M = [["matin", "le matin"], ["après-midi", "l'après-midi"], ["soir", "le soir"], ["nuit", "la nuit"]];
    const pj = x.grille.map((r) => r.reduce((a, b) => a + b, 0)); const jm = pj.indexOf(Math.max(...pj)); const mm = x.moments.indexOf(Math.max(...x.moments)); const ms = Math.max(...x.saisons, 0.01);
    vue(`${entete("Mes habitudes", boutonReglages())}${tete}<div class="doux">Vous écoutez surtout ${M[mm][1]}, et le ${jl[jm]} est votre jour le plus musical.</div>
      <div class="carte"><b class="petit">Jours et heures</b><div class="chaleur" role="img" aria-label="Répartition des écoutes par jour et par tranche de trois heures"><span></span>${[0, 3, 6, 9, 12, 15, 18, 21].map((h) => `<span>${h} h</span>`).join("")}${x.grille.map((r, j) => `<span>${J[j]}</span>${r.map((v) => `<i style="background:color-mix(in srgb,var(--label) ${Math.round(v / max * 100)}%,#2a231c)"></i>`).join("")}`).join("")}</div><div class="mini doux">Plus la case est orange, plus vous écoutez.</div></div>
      <div class="chiffres" style="grid-template-columns:repeat(4,minmax(0,1fr))">${x.moments.map((p, i) => `<div style="padding:10px"><b>${p} %</b><span>${M[i][0]}</span></div>`).join("")}</div>
      <div class="carte"><b class="petit">Par saison</b>${["Hiver", "Printemps", "Été", "Automne"].map((n, i) => `<div class="ligne petit"><span style="width:76px">${n}</span><span style="flex:1"><span style="display:block;height:14px;border-radius:7px;width:${Math.max(1, x.saisons[i] / ms * 100)}%;background:${x.saisons[i] === ms ? "var(--label)" : "#5a4a3a"}"></span></span><span class="doux" style="width:52px;text-align:right">${virg(x.saisons[i])} h</span></div>`).join("")}</div>
      <p class="mini doux" style="margin:0">Matin : 6 h à 12 h ; après-midi : 12 h à 18 h ; soir : 18 h à minuit ; nuit : minuit à 6 h. L'hiver réunit décembre, janvier et février.</p>${choixAnnee(true)}`);
    document.getElementById("an").onchange = (e) => { S.an = e.target.value; vueHabitudes(); };
  }

  // ---------- goûts croisés (12 derniers mois, partage choisi par chacun) ----------
  const refGouts = (uid) => doc(db, "fb_gouts", uid);
  const mesGouts = () => topArtistes(S.ix, Math.floor(Date.now() / 1000) - 365 * 86400, 50).map((a) => ({ n: a.nom, h: Math.round(a.ms / 3.6e5) / 10 }));
  async function partagerGouts() { await setDoc(refGouts(S.user.uid), { artistes: mesGouts(), majLe: serverTimestamp() }); }
  async function majGouts() { try { const d = await getDoc(refGouts(S.user.uid)); S.partage = d.exists(); if (S.partage && S.ix.ecoutes.length) await partagerGouts(); } catch { } }
  async function vueGouts() {
    nav("stats"); const h = location.hash; const tete = `${entete("Goûts croisés", boutonReglages())}${ongletsStats("gouts")}`; vue(tete + `<p class="doux">Chargement…</p>`);
    let docs; try { docs = new Map((await getDocs(collection(db, "fb_gouts"))).docs.map((d) => [d.id, d.data()])); } catch (e) { if (encoreLa(h)) vue(tete + `<div class="erreur">${e.code === "permission-denied" ? "Les nouvelles règles Firestore ne sont pas encore publiées." : "Chargement impossible."}</div>`); return; }
    if (!encoreLa(h)) return; S.partage = docs.has(S.user.uid); const autre = autres().find((m) => docs.has(m.uid));
    const pied = `<p class="mini doux" style="margin:0">Seuls les 50 artistes les plus écoutés des 12 derniers mois et leurs heures sont partagés. Ni l'historique détaillé, ni les dates.</p>`;
    if (!S.partage) { vue(`${tete}<div class="carte"><b>Partager mes goûts</b><div class="petit doux">Pour comparer vos goûts, chacun choisit d'abord de partager sa liste d'artistes. Vous pourrez arrêter à tout moment dans les réglages.</div><button class="btn plein" id="part" ${S.ix.ecoutes.length ? "" : "disabled"}>${S.ix.ecoutes.length ? "Partager" : "Votre journal est encore vide"}</button></div>${pied}`); document.getElementById("part").onclick = async () => { try { await partagerGouts(); vueGouts(); } catch { toast("Partage impossible."); } }; return; }
    if (!autre) { vue(`${tete}<p class="doux">Vos goûts sont partagés. La comparaison s'affichera quand l'autre personne aura fait de même.</p>${pied}`); return; }
    const A = mesGouts(), B = docs.get(autre.uid).artistes || []; const mB = new Map(B.map((x) => [norm(x.n) || x.n, x])); const mA = new Set(A.map((x) => norm(x.n) || x.n)); const k = (x) => norm(x.n) || x.n;
    const C = A.filter((x) => mB.has(k(x))).map((x) => ({ n: x.n, a: x.h, b: mB.get(k(x)).h })).sort((x, y) => Math.min(y.a, y.b) - Math.min(x.a, x.b)).slice(0, 10); const max = Math.max(...C.flatMap((c) => [c.a, c.b]), 0.1);
    const barre = (v, c) => `<div class="ligne" style="gap:8px"><span style="height:10px;border-radius:5px;background:${c};width:${Math.max(1, v / max * 75)}%"></span><span class="mini doux">${virg(v, v < 10 ? 1 : 0)} h</span></div>`; const liste = (l) => l.slice(0, 5).map((x) => `<a href="${lienArtiste(x.n)}" style="color:inherit;min-height:32px;display:flex;align-items:center">${esc(x.n)}</a>`).join("") || '<span class="petit doux">Rien à signaler.</span>';
    vue(`${tete}<div class="ligne petit" style="gap:16px"><span><i class="pt" style="background:var(--label)"></i>Vous</span><span><i class="pt" style="background:#8fb3c9"></i>${esc(autre.nom)}</span></div>
      <div><div class="surtitre">Artistes en commun · 12 derniers mois</div>${C.map((c) => `<div class="duo"><b>${esc(c.n)}</b>${barre(c.a, "var(--label)")}${barre(c.b, "#8fb3c9")}</div>`).join("") || '<p class="petit doux">Aucun artiste en commun dans vos 50 premiers.</p>'}</div>
      <div class="retro"><div style="background:#2b1a12;border:1px solid #5a2e1c"><b class="mini" style="color:var(--or)">À faire découvrir à ${esc(autre.nom)}</b>${liste(A.filter((x) => !mB.has(k(x))))}</div><div style="background:var(--fond2);border:1px solid var(--trait2)"><b class="mini" style="color:var(--or)">${esc(autre.nom)} peut vous faire découvrir</b>${liste(B.filter((x) => !mA.has(k(x))))}</div></div>${pied}`);
  }

  // ---------- retrouvailles ----------
  const R = { ans: 1, nb: 30 };
  function vueRetrouvailles() {
    nav("stats"); const tete = `${retour("#/stats", "Statistiques")}<h1>Retrouvailles</h1>`; if (!S.ix.ecoutes.length) { vue(tete + `<p class="doux">Cette page se remplira avec votre journal d'écoute.</p>`); return; }
    const l = delaisses(S.ix, Math.floor(Date.now() / 1000), R.ans, R.nb); const jouables = l.filter((m) => vrai(m.id)); const opt = (v, t, c) => `<option value="${v}" ${v === c ? "selected" : ""}>${t}</option>`;
    vue(`${tete}<div class="petit doux">Des morceaux que vous écoutiez beaucoup (5 écoutes ou plus), et que vous avez laissés de côté.</div>
      <div class="deux"><label class="champ">Délaissés depuis<select id="ra">${opt(1, "1 an", R.ans)}${opt(2, "2 ans", R.ans)}${opt(5, "5 ans", R.ans)}</select></label><label class="champ">Nombre de morceaux<select id="rn">${opt(30, "30", R.nb)}${opt(50, "50", R.nb)}${opt(100, "100", R.nb)}</select></label></div>
      <button class="btn plein" id="cr" ${jouables.length && spConnecte() ? "" : "disabled"}>${svg("lecture", 18, true)}${spConnecte() ? "Créer la playlist dans Spotify" : "Connectez d'abord Spotify"}</button><div id="ok"></div>
      ${l.length ? `<div><div class="surtitre">${pluriel(l.length, "titre")}</div>${l.map((m) => `<div class="morceau"><a class="fiche" href="#/f/${encodeURIComponent(m.id)}">${vignette(null, m.al || m.a)}<span class="txt"><span class="t">${esc(m.t)}</span><span class="a">${esc(m.a)} · ${pluriel(m.n, "écoute")}</span></span></a><span class="petit doux" style="flex-shrink:0">${esc(ilYa(m.dernier))}</span></div>`).join("")}</div>` : `<p class="doux">Aucun morceau délaissé depuis aussi longtemps.</p>`}`);
    document.getElementById("ra").onchange = (e) => { R.ans = +e.target.value; vueRetrouvailles(); }; document.getElementById("rn").onchange = (e) => { R.nb = +e.target.value; vueRetrouvailles(); };
    document.getElementById("cr").onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true; const z = document.getElementById("ok");
      try { const p = await sp("/me/playlists", { method: "POST", body: JSON.stringify({ name: "Retrouvailles · " + new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }), public: false, description: "Des morceaux perdus de vue, réunis par Face B." }) }); await sp(`/playlists/${p.id}/items`, { method: "POST", body: JSON.stringify({ uris: jouables.map((m) => "spotify:track:" + m.id) }) }); if (z.isConnected) z.innerHTML = `<div class="cadre"><b>Playlist créée</b><a href="${spLien("playlist", p.id)}" target="_blank" rel="noopener">L'ouvrir dans Spotify</a></div>`; }
      catch (er) { b.disabled = false; if (z.isConnected) z.innerHTML = erreur(er); }
    };
  }

  return { vues: { artiste: vueArtiste, disco: vueDisco, album: vueAlbum, albumde: vueAlbumDe, jour: vueJour, deux: vueDeux, pourtoi: vuePourToi, envoyer: vueEnvoyer, bilan: vueBilan, habitudes: vueHabitudes, gouts: vueGouts, retrouvailles: vueRetrouvailles }, ongletsJournal, ongletsStats, ongletsCarnet, nonLus, majDeux, majGouts, partagerGouts, genresArtistes, lienArtiste, refGouts, refSp };
}
