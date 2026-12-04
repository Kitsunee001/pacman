# Les Portes du Sable

🌐 **En ligne :** <https://pacman-wcdm.onrender.com>

Un jeu de labyrinthe façon Pac-Man dans le désert. Tu incarnes Grain, l'esprit des dunes : croque les dattes, franchis les portes (qui peuvent tout changer) et atteins l'oasis avant la fin des 3 minutes.

## Comment jouer

- **Flèches / ZQSD** : se déplacer
- **Espace ou clic** : tirer
- **P** : pause · **M** : couper le son

### Règles

- Trouve **la sortie (l'oasis)** avant la fin du temps : plus il te reste de secondes, plus le bonus est gros.
- Les **portes** cachent un effet : points, accessoire, téléportation, commandes inversées… L'effet change à chaque passage et quand le vent tourne. Leur lueur ment parfois.
- Les **murs fissurés** se cassent au tir pour créer des raccourcis. Mais certains sont faux, et tirer sur un mur solide coûte **2 secondes**.
- Trouve la **séquence du Sphinx** (3 symboles de porte dans le bon ordre) : +500 points et les fausses fissures se révèlent.
- Les scorpions et les momies te traquent ; un tir les fige pendant 3 secondes.

## Lancer en local

Il faut [Node.js](https://nodejs.org/) 18 ou plus récent. Aucune dépendance à installer.

```bash
npm start
```

Puis ouvre <http://localhost:3000>.

## Tests

```bash
npm test
```

`test.js` vérifie les règles du jeu (carte, portes, score…) sans navigateur.

## Structure

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page du jeu (HUD, menus, écrans de fin) |
| `regles.js` | Règles du jeu sans affichage, partagées par le navigateur et les tests |
| `jeu.js` | Affichage, commandes et boucle de jeu |
| `serveur.js` | Petit serveur Node : sert le jeu et le classement partagé (`/api/scores`) |
| `test.js` | Tests des règles (`node:test`) |

## Classement

Les scores sont enregistrés par le serveur dans `scores.json` (500 meilleurs scores max).
Le score est calculé côté navigateur, il est donc falsifiable : à recalculer côté serveur si le classement devient un enjeu.

## Hébergement (Render)

Le fichier `render.yaml` déclare un service web Node gratuit (`node serveur.js`). Render fournit le port via la variable `PORT`, que le serveur utilise automatiquement.

> ⚠️ Sur l'offre gratuite de Render, le disque est éphémère : le classement est remis à zéro à chaque redémarrage ou redéploiement. Pour le conserver, il faut un disque persistant (payant) ou une base de données.
