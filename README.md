# NutriNation

Composer ses repas et calculer l’énergie, les protéines, les glucides et les lipides par portion, par repas et par jour. L’interface en français fonctionne hors ligne avec le fichier Open Food Facts du dépôt.

## Ouvrir l’application

**Sur Mac**, double-cliquer sur [Lancer NutriNation.command](Lancer%20NutriNation.command) et garder le terminal ouvert. L’application s’ouvre sur [127.0.0.1:8765](http://127.0.0.1:8765/). Utiliser Ctrl+C dans le terminal pour arrêter le serveur.

**Depuis un terminal**, se placer dans le dossier du dépôt et exécuter la commande suivante.

```sh
python3 -m nutrination --open
```

Le serveur utilise la bibliothèque standard de Python 3.10 ou plus récent avec SQLite FTS5. Aucune installation npm ou Jupyter n’est nécessaire pour l’application. Le premier lancement construit un index local de 42 Mo environ dans `.cache/`. Les lancements suivants réutilisent cet index. La commande `python3 -m nutrination --build` force sa reconstruction.

### Après un nouveau clonage

Les CSV sont stockés avec Git LFS. Si le fichier brut ne contient que quelques lignes de texte, récupérer les données depuis la racine du dépôt.

```sh
git lfs install --local
git lfs pull --include="openfoodfacts.csv"
```

Seul le fichier brut de 847 Mo est indispensable. Les anciens exports sont conservés à titre historique. L’ancienne version du notebook exploratoire reste accessible dans l’historique Git au commit `71e7a9e`.

## Composer un repas

1. Choisir la date et le repas. Le déjeuner est affiché par défaut.
2. Chercher un nom, une marque ou un code-barres. Le filtre **Vendus en France** utilise le pays de commercialisation déclaré. Les suggestions sont des exemples issus du catalogue.
3. Utiliser **+** pour ajouter 100 g ou 100 ml. Un second ajout augmente la quantité de 100. Sur petit écran, toucher **Voir le repas** pour modifier la portion. La virgule et le point sont acceptés, de 0,01 à 10 000 avec deux décimales au maximum.
4. Si l’étiquette diffère ou si le produit manque, utiliser **Saisie manuelle** et recopier les quatre valeurs par 100 g ou 100 ml. Le cœur conserve les aliments fréquents dans les favoris.
5. Ouvrir **Bilan de la journée** pour consulter et imprimer les quatre repas et leurs totaux.

Les repas et les favoris restent dans le stockage local du navigateur pour l’adresse utilisée. Ils ne sont ni synchronisés ni sauvegardés sur le serveur. Effacer les données du navigateur les supprime. Changer de navigateur, d’adresse ou de port ouvre un stockage différent. Le serveur écoute uniquement sur la machine locale. L’interface s’adapte aux écrans mobiles, mais cette adresse ne donne pas accès au Mac depuis un téléphone.

## Fiabilité des calculs

Chaque apport correspond à la valeur de référence multipliée par la quantité, puis divisée par 100. Les totaux sont calculés avant arrondi, d’où un écart possible avec la somme des chiffres affichés. L’énergie vient du champ `energy_100g` en kJ divisé par 4,184. Le cercle représente la part relative des trois macronutriments estimée à 4, 4 et 9 kcal/g. Il peut différer de l’énergie déclarée, notamment pour les aliments contenant des fibres ou des polyols.

**Vérifier l’étiquette.** L’extrait est historique. Une marque, une recette et les apports peuvent avoir changé. L’archive ne distingue pas systématiquement 100 g de 100 ml. L’unité proposée est déduite du conditionnement et de la catégorie lorsqu’ils existent, avec le gramme par défaut. La modifier indique la base de l’étiquette sans conversion de densité. Choisir la bonne préparation, par exemple du riz cuit pour une portion pesée après cuisson.

### Résultat de l’import de référence

| Étape | Effectif |
| --- | ---: |
| Lignes hors en-tête | 320 772 |
| Fiches après réparation de 23 coupures dans les coordonnées | 320 749 |
| Nom ou code inexploitable | 17 765 |
| Au moins un des quatre apports manquant | 64 932 |
| Valeur hors limites ou invalide | 298 |
| Somme ou énergie incohérente | 2 363 |
| **Produits conservés** | **235 391** |
| Dont vendus en France | 46 403 |

Le nettoyage conserve les zéros déclarés, les codes-barres avec zéros initiaux et les valeurs élevées admissibles. Il ne remplace aucun nutriment par une médiane. Le fichier historique avec imputation contenait 44 568 fiches à 3,1 g de protéines sur 62 728. Le nouveau catalogue en compte 418 sur 235 391. La sélection des produits diffère également entre les deux traitements.

## Reproduire et développer

- [Nettoyage](projet_2_nettoyage.ipynb) lit l’archive, répare les lignes scindées, chiffre les biais de sélection et exporte les références contrôlées dans `.cache/produits_analyse.csv.gz`.
- [Analyse](projet_2_analyse.ipynb) étudie les 37 065 produits avec tag France et conditionnement de masse seule. Il compare les familles, les corrélations, les profils en composantes principales et les écarts entre marques avant de calculer un repas.
- [Catalogue](nutrination/catalog.py) lit le TSV en séquence, crée l’index SQLite et exécute les recherches avec paramètres.
- [Serveur](nutrination/server.py) expose les fichiers autorisés et la recherche en lecture seule. [Calculs](nutrination/static/meals.js) et [interface](nutrination/static/app.js) s’exécutent dans le navigateur.

Les notebooks incluent leurs résultats. Pour les rejouer, ouvrir un terminal à la racine du dépôt avec Python 3.12, puis lancer JupyterLab dans un environnement isolé.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-notebooks.txt jupyterlab
.venv/bin/python -m jupyter lab
```

Exécuter toutes les cellules du **nettoyage**, puis celles de **l’analyse**. Les deux fichiers utilisent le même dossier de travail. Le nettoyage peut comparer l’ancien export si Git LFS l’a récupéré. Les calculs comparent des références de l’archive historique, sans pondération par ventes. Le traitement analytique conserve aussi des indicateurs de fiabilité qui ne sont pas affichés dans l’application.

Les tests Python et JavaScript utilisent des données de test autonomes. Node.js 20 ou plus récent est nécessaire uniquement pour les tests JavaScript.

```sh
python3 -m unittest discover -s tests -v
node --test tests/meals.test.mjs
```

**Exemple de contrôle.** Le déjeuner avec 150 g de blanc de poulet Dulano, 100 g de lentilles cuisinées Bonduelle et 120 g de brocolis Saint Eloi affiche 292 kcal, 39,2 g de protéines, 20,2 g de glucides et 4,3 g de lipides dans l’application. Les références et les calculs sont détaillés dans le notebook d’analyse.

## Source

Données issues de la [base Open Food Facts](https://world.openfoodfacts.org/data), contributrices et contributeurs d’Open Food Facts, sous [licence ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Le [dictionnaire d’origine du dépôt](docs/champs-openfoodfacts.md) et la [description des champs](https://world.openfoodfacts.org/data/data-fields.txt) précisent les unités.
