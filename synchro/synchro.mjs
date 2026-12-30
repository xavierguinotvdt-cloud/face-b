// Synchronisation automatique de Face B : ajoute au journal de chacun ses dernières écoutes Spotify.
// Lancée par GitHub (voir .github/workflows/synchro.yml). Le dépôt est public : n'afficher ici aucune donnée personnelle.
import { filtrerNouvelles, parMois, fusionner, encoder, decoder, lireRecentes } from "../app/historique.js";

export async function synchroniser({ db, horodatage, clientId, fetch: f = fetch, maintenant = Date.now }) {
  const bilan = { ok: 0, ajouts: 0, erreurs: 0 };
  for (const m of (await db.collection("fb_membres").get()).docs) {
    const ref = db.doc(`fb_users/${m.id}/prive/spotify`);
    try {
      let d = (await ref.get()).data(); if (!d?.refresh || d.auto === false || d.erreur) continue;
      let access = d.access && maintenant() < (d.exp || 0) ? d.access : null;
      const renouveler = async (refresh) => {
        const r = await f("https://accounts.spotify.com/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: clientId, grant_type: "refresh_token", refresh_token: refresh }) });
        const j = await r.json().catch(() => ({})); if (!r.ok) return { invalide: j.error === "invalid_grant", statut: r.status };
        // Spotify change le jeton à chaque renouvellement : on l'enregistre aussitôt, sinon la connexion serait perdue
        await ref.set({ refresh: j.refresh_token || refresh, access: j.access_token, exp: maintenant() + (j.expires_in - 60) * 1000 }, { merge: true });
        return { access: j.access_token };
      };
      const obtenir = async () => {
        let r = await renouveler(d.refresh);
        if (r.invalide) { const e = (await ref.get()).data(); if (e?.refresh && e.refresh !== d.refresh) { d = e; r = e.access && maintenant() < (e.exp || 0) ? { access: e.access } : await renouveler(e.refresh); } }
        if (r.invalide) await ref.set({ erreur: "reconnexion" }, { merge: true });
        if (!r.access) throw new Error("jeton " + (r.statut || ""));
        return r.access;
      };
      const lire = (a) => f("https://api.spotify.com/v1/me/player/recently-played?limit=50", { headers: { Authorization: "Bearer " + a } });
      access ||= await obtenir(); let r = await lire(access);
      if (r.status === 401) r = await lire(await obtenir());
      if (!r.ok) throw new Error("écoutes " + r.status);
      const ecoutes = lireRecentes((await r.json()).items);
      const fin = d.finExport ? [[d.finExport.ts, d.finExport.id, 0, "e"]] : [];
      let n = 0;
      for (const [k, neuf] of parMois(filtrerNouvelles(ecoutes, fin))) {
        const rm = db.doc(`fb_users/${m.id}/mois/${k}`);
        n += await db.runTransaction(async (t) => { const x = (await t.get(rm)).data(); const g = fusionner(x ? decoder(x) : null, neuf); if (g.ajouts) t.set(rm, { ...encoder(g), n: g.p.length, majLe: horodatage() }); return g.ajouts; });
      }
      await ref.set({ synchros: [{ t: maintenant(), n }, ...(d.synchros || [])].slice(0, 10) }, { merge: true });
      bilan.ok++; bilan.ajouts += n;
    } catch (e) { bilan.erreurs++; console.log("Un compte n'a pas pu être synchronisé :", /^(jeton|écoutes) /.test(e.message) ? e.message : e.code || e.name); }
  }
  return bilan;
}
