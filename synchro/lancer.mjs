import { synchroniser } from "./synchro.mjs";
import { SPOTIFY_CLIENT_ID } from "../app/config.js";
const cle = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!cle) { console.log("Clé FIREBASE_SERVICE_ACCOUNT absente : rien à faire pour l'instant."); process.exit(0); }
let compte; try { compte = JSON.parse(cle); } catch { console.log("La clé FIREBASE_SERVICE_ACCOUNT est incomplète : recopiez tout le contenu du fichier."); process.exit(1); }
const { initializeApp, cert } = await import("firebase-admin/app"); const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
initializeApp({ credential: cert(compte) });
const b = await synchroniser({ db: getFirestore(), horodatage: () => FieldValue.serverTimestamp(), clientId: SPOTIFY_CLIENT_ID });
console.log(`Synchronisation terminée : ${b.ok} compte(s) à jour, ${b.erreurs} en erreur.`); process.exit(b.erreurs && !b.ok ? 1 : 0);
