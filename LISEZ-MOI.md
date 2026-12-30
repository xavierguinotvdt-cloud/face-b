# Face B

FIP, Spotify et notre journal d'écoute — appli familiale (Xavier et Meriem).

- Appli : https://xavierguinotvdt-cloud.github.io/face-b/
- Hébergement : GitHub Pages (dossier `app`), base Firebase « face-b-7f3de ».
- Données : Radio France (API ouverte, clé dans les réglages de l'appli) et Spotify (connexion de chacun, sans secret).
- Règles de la base : `firestore.rules`, publiées par l'action « Publication des règles Firestore » si le secret `FIREBASE_SERVICE_ACCOUNT` existe, sinon à coller dans la console Firebase.
