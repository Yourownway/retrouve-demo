# Retrouve — démo

Application pour retrouver un objet perdu à partir d'une photo, **en cours de développement**.
La détection est simulée pour l'instant : rien n'est encore réellement détecté,
les indices et les résultats affichés sont des exemples.

L'avancement et les estimations (en minutes) sont affichés sur la page,
et se mettent à jour dans le tableau `FONCTIONS` de `index.html`.
Le total est la somme des estimations des fonctions en cours, plus `PAUSE`.

Le compte à rebours vise `ECHEANCE`, une date fixe avec fuseau (heure de publication + total).
Une fois la date passée, la page affiche « Estimation dépassée, nouvelle estimation à venir »
jusqu'à ce que `ECHEANCE` soit changée.

La version affichée en haut de l'app vient de `VERSION` dans `index.html` :
la changer à chaque publication, pour savoir quelle version est testée.

| Version | Contenu |
|---|---|
| 0.3.0 | Compte à rebours en haut de tous les écrans, estimation par fonction |
| 0.2.0 | Nouveau design, recherche à la lampe, trois objets, version affichée en haut |
| 0.1.0 | Première démo (numéro donné après coup) |
