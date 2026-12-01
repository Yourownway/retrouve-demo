# Retrouve

Application web pour retrouver un objet perdu à partir d'une photo, **en cours de développement**.

- **Vraies fonctions** : photo de l'objet et cadrage, liste « Mes objets », recherche avec la caméra
  ou sur une photo de la pièce, dernier endroit vu. La reconnaissance peut se tromper.
- **Exemples simulés** : les trois objets de « Essayer sans caméra » ne reconnaissent rien pour de vrai.
- **En cours de développement** : applications Android et iPhone, sans estimation pour l'instant.

Les photos restent sur l'appareil du visiteur. La première recherche télécharge l'outil de
reconnaissance (environ 6 Mo : MediaPipe depuis jsDelivr, modèle depuis Google).

| Fichier | Rôle |
|---|---|
| `index.html` | Écrans, apparence, exemples simulés, avancement |
| `objets.js` | Vraies fonctions : photo, liste, caméra, résultat |
| `recherche.js` | Moteur de reconnaissance, copie de `retrouve/recherche.js` |

L'avancement se met à jour dans le tableau `FONCTIONS` de `index.html`. Si une fonction « cours » ou « essai » a une
estimation en minutes, le bandeau affiche un compte à rebours vers `ECHEANCE` (à changer en même temps).

La version affichée en haut de l'app vient de `VERSION` dans `index.html` :
la changer à chaque publication, pour savoir quelle version est testée, ainsi que les deux `?v=`
(script dans `index.html`, import dans `objets.js`), pour ne pas mélanger d'anciens fichiers en cache.

| Version | Contenu |
|---|---|
| 0.4.3 | Caméra validée sur un vrai téléphone, compte à rebours arrêté |
| 0.4.2 | Compte à rebours remis, pour l'essai de la caméra sur un vrai téléphone |
| 0.4.1 | Correction : un lieu pouvait s'enregistrer sur le mauvais objet ; exigence par défaut à 55 % |
| 0.4.0 | Vraies fonctions : photo, liste, caméra, photo de la pièce, dernier endroit vu |
| 0.3.0 | Compte à rebours en haut de tous les écrans, estimation par fonction |
| 0.2.0 | Nouveau design, recherche à la lampe, trois objets, version affichée en haut |
| 0.1.0 | Première démo (numéro donné après coup) |
