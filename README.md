# NutriNation

Composer ses repas et calculer l’énergie, les protéines, les glucides et les lipides par portion, par repas et par jour. La recherche et les calculs fonctionnent hors ligne avec deux éditions d’Open Food Facts. Les photos des produits nécessitent une connexion lors du premier affichage. Les 260 recettes et leurs photos sont incluses dans l’application. Les fiches historiques restent consultables et les repas déjà enregistrés conservent leurs valeurs.

## Choisir une recette

Ouvrir [les recettes en local](http://127.0.0.1:8765/#recettes) ou [la démo publique](https://mazytoufik.com/demos/nutrination/index.html#recettes). Rechercher un plat, un ingrédient ou un pays. Dans **Filtres**, sélectionner la collection **Faciles en 30 min** pour les 137 recettes rapides ou **Cuisine du monde** pour les 123 recettes initiales. Combiner durée, type de plat, ingrédient principal et fourchettes de calories et de protéines par portion. Par exemple, avec la collection rapide et un minimum de 30 g de protéines, 51 recettes restent proposées.

Le bouton **+** ajoute une portion au repas sélectionné. Ouvrir la fiche pour lire les étapes et ajuster les portions. Les ingrédients et les apports se recalculent ensemble. Depuis le repas, **Voir la recette** permet de modifier la quantité. [Consulter les sources, les licences et un exemple de calcul](docs/recettes.md).

### Planifier les repas

Ouvrir le [planning local](http://127.0.0.1:8765/#planning) ou le [planning de la démo](https://mazytoufik.com/demos/nutrination/index.html#planning). Utiliser les flèches pour changer de semaine. Sur ordinateur, les sept jours et les quatre repas sont présentés ensemble. Sur téléphone, sélectionner un jour puis toucher **+** en face du repas.

Chercher une recette par nom, ingrédient ou pays, régler les portions par repas et sélectionner les jours où la répéter. Une nouvelle portion du même plat au même repas s’ajoute à la quantité existante. Pour modifier une quantité, remplacer ou retirer un plat, ouvrir directement la recette dans le planning.

Le planning et le journal utilisent les mêmes repas, enregistrés dans le navigateur. Les apports du journal incluent donc les repas planifiés. **Voir les courses** ouvre la liste calculée pour la semaine affichée. La première fois, renseigner la ville ou le code postal pour le choix des magasins. Les aliments saisis séparément dans le journal restent en place et seuls les ingrédients des recettes entrent dans la liste.

### Générer une semaine selon ses objectifs

1. Dans **Planning**, choisir la semaine puis **Générer la semaine**. Renseigner les kcal par jour et, au choix, les protéines, glucides et lipides en grammes. Une case vide laisse la macro libre. Un zéro compte comme une cible.
2. Cocher les repas à prévoir. L’option **Recettes faciles en 30 min maximum** limite les propositions et les remplacements automatiques à la collection rapide. Par défaut, les repas déjà remplis restent intacts. **Remplacer les recettes déjà prévues** autorise le remplacement dans les créneaux cochés uniquement. Les aliments saisis séparément sont conservés dans le calcul.
3. Sélectionner **Voir la proposition**. Consulter chaque journée ou la moyenne sur sept jours, qui inclut les jours vides. Les valeurs en bordeaux s’écartent de plus de 5 % de la cible. **Remplacer** change un plat et ajuste seulement sa portion. **Annuler** restaure le choix précédent. **Autre proposition** recalcule la sélection.
4. Enregistrer pour mettre à jour le journal et les courses. Fermer l’aperçu sans valider laisse la semaine intacte. La rubrique **Mes apports** compare ensuite le journal aux objectifs enregistrés. Pour modifier un repas, ouvrir le plat dans le planning puis choisir **Autre suggestion** ou **Changer de recette**.

Les objectifs sont enregistrés dans le navigateur pour chaque semaine. Ils préremplissent aussi la prochaine saisie. Le calcul se fait sur l’appareil, à partir des apports estimés par portion des 260 recettes. Le matin, le générateur choisit parmi les petits déjeuners et brunchs. Pour les collations, il utilise les en-cas.

Le moteur déduit d’abord les apports conservés du budget de la journée. Il recherche des combinaisons différentes, privilégie les recettes encore inutilisées et ajuste les portions par pas de 0,05. Il compare ensuite des échanges entre jours pour réduire les écarts. La priorité va aux calories quand les cibles sont incompatibles. Les portions sont bornées et les objectifs peuvent rester hors d’atteinte. Si les calories restantes ne permettent pas les portions minimales, la journée est laissée intacte.

### Sur téléphone

La fiche se lit par rubrique avec **Ingrédients**, **Préparation** et **Courses**. Le nombre de portions reste commun aux trois vues. Dans le catalogue, toucher le nom d’un produit pour ouvrir le détail des apports et des enseignes. Dans la liste de courses, toucher le produit pour consulter la référence et le calcul des quantités, ou cocher le cercle pour le retirer des achats. Le nom du magasin déplie sa liste et l’icône de partage envoie seulement cette partie.

### Préparer les courses

Dans **Produits du catalogue**, renseigner une ville ou un code postal avant la sélection des références. Les produits et leurs apports sont présentés sous chaque recette. Les prix datés d’Open Prices permettent de privilégier un même magasin. **Déjà chez moi** retire un produit des achats sans modifier le repas. **Partager la liste** envoie vers le menu de partage de l’appareil, et **Par magasin** permet de limiter la liste à un point de vente. [Comprendre le calcul des quantités et des prix](docs/recettes.md#comment-lire-les-propositions).

Les [équivalences](docs/recettes.md#équivalences-et-conditionnements) simplifient les achats. La frittata indique le poids de spaghettis secs à acheter. Le bocal des olives fournit aussi la saumure. Pour le poisson-chat ou la farce cuite, un bouton propose une alternative que vous pouvez accepter ou annuler dans la fiche ou dans les courses de la semaine. Ce choix reste enregistré par recette dans le navigateur.

Si l’ajustement des apports exige d’ouvrir un paquet de plus, la liste conserve par défaut la quantité couverte par les paquets nécessaires à la recette. **Option macros** affiche l’autre quantité, le nombre de paquets et le supplément quand le prix est connu. Les deux options préservent les valeurs du journal.

### Courses de la semaine

Ouvrir **[Courses](http://127.0.0.1:8765/#courses)** dans le menu. La semaine va du lundi au dimanche autour de la date du journal. Chaque recette du journal est cochée par défaut. On peut en décocher une, ou ajouter des recettes et régler leurs portions pour les achats uniquement. Ces choix restent dans ce navigateur pour chaque semaine.

Une même référence est additionnée avant le calcul des paquets. Les produits de codes-barres distincts restent séparés. En cas de plusieurs offres pour la même référence, le magasin choisi est prioritaire, puis le coût cumulé des paquets départage les propositions. Les enseignes sans point de vente précis restent distinctes des magasins locaux. Les ingrédients sans enseigne figurent dans **Autres ingrédients**.

**Partager la liste** regroupe les magasins dans un seul message. **Partager** à côté d’un magasin limite le message à ses produits. Les produits mis de côté dans la recette ou pour la semaine sont exclus des quantités, des prix et du message.

## Deux éditions, un même calcul

| Périmètre | Archive 2017 | 17 décembre 2026 |
| --- | ---: | ---: |
| Fiches de l’export mondial | 320 749 | 4 970 524 |
| Références mondiales retenues après contrôle | 235 391 | 3 432 923 |
| Fiches portant le tag de vente en France | 98 462 | 1 307 994 |
| Références françaises avec les quatre apports admissibles | 46 403 | 905 499 |
| Dont le conditionnement mentionne une masse sans volume | 37 065 | 319 379 |

Le 21 avril 2017 est la date de dernière modification la plus récente relevée dans l’archive. Le 17 décembre 2026 est la date de dernière modification de l’export récent fournie par le serveur. Le tag France concerne le pays de vente déclaré, sans garantie de disponibilité en magasin.

**Résultat de la [comparaison](projet_2_comparaison.ipynb).** Sur le périmètre de masse, l’énergie médiane des deux catalogues diffère de +6,7 kcal pour 100 g. En suivant séparément chacun des 33 376 codes retrouvés aux deux dates, la médiane des écarts est de 0 kcal. L’évolution du catalogue et les corrections des fiches peuvent modifier les résultats. Ces données ne suffisent pas à établir un changement de recette.

## Ouvrir l’application

**Sur Mac**, double-cliquer sur [Lancer NutriNation.command](Lancer%20NutriNation.command) et garder le terminal ouvert. L’application s’ouvre sur [127.0.0.1:8765](http://127.0.0.1:8765/). Utiliser Ctrl+C dans le terminal pour arrêter le serveur.

**Depuis un terminal**, se placer dans le dossier du dépôt et exécuter la commande suivante.

```sh
python3 -m nutrination --open
```

Le serveur utilise la bibliothèque standard de Python 3.10 ou plus récent avec SQLite FTS5. Aucune installation npm ou Jupyter n’est nécessaire pour l’application. Le premier lancement construit les deux catalogues SQLite dans `.cache/` (environ 42 Mio et 209 Mio) et un index de liens de photos (58 Mio). Les lancements suivants les réutilisent. La commande `python3 -m nutrination --build` reconstruit l’index historique et vérifie l’index récent si l’extrait est présent.

### Après un nouveau clonage

Les CSV historiques et l’extrait français de 2026 sont stockés avec Git LFS. Depuis une copie de cette branche disposant des objets LFS, récupérer les données avec les commandes suivantes.

```sh
git lfs install --local
git lfs pull --include="openfoodfacts.csv,data/extraits/2026-12-17/france.tsv.gz,openfoodfacts_clean_IQR_mediane.csv"
```

L’application requiert le fichier brut de 2017 (847 Mo). L’extrait France (60 Mo) active l’édition 2026 et permet de rejouer le nettoyage France, l’analyse 2026 et la comparaison. L’ancien export IQR est facultatif et sert à mesurer l’effet de l’imputation historique. Les cinq CSV d’origine sont inchangés. L’ancienne version du notebook exploratoire reste accessible dans l’historique Git au commit `71e7a9e`.

## Composer un repas

1. Choisir la date et le repas. Le déjeuner est affiché par défaut.
2. Chercher un nom, une marque ou un code-barres. Choisir **France · 2026** (par défaut si disponible), **France · 2017** ou **Monde · 2017**. Le navigateur mémorise ce choix. Le même code peut figurer deux fois dans les favoris ou le repas si les éditions diffèrent. Les anciennes sauvegardes sans année sont rattachées à 2017.
3. Utiliser **+** pour ajouter 100 g ou 100 ml. Un second ajout augmente la quantité de 100. Sur petit écran, toucher **Voir le repas** pour modifier la portion. La virgule et le point sont acceptés, de 0,01 à 10 000 avec deux décimales au maximum.
4. Si l’étiquette diffère ou si le produit manque, utiliser **Saisie manuelle** et recopier les quatre valeurs par 100 g ou 100 ml. Le cœur conserve les aliments fréquents dans les favoris.
5. Ouvrir **Bilan de la journée** pour consulter et imprimer les quatre repas et leurs totaux.

Les repas et les favoris restent dans le stockage local du navigateur pour l’adresse utilisée. Ils ne sont ni synchronisés ni sauvegardés sur le serveur. Effacer les données du navigateur les supprime. Changer de navigateur, d’adresse ou de port ouvre un stockage différent. Le serveur écoute uniquement sur la machine locale. L’interface s’adapte aux écrans mobiles, mais cette adresse ne donne pas accès au Mac depuis un téléphone.

## Passer du journal à l’étude

Le menu **Étude nutritionnelle** du journal ouvre la [comparaison 2017–2026](docs/lecture/comparaison.html). Son en-tête donne accès aux nettoyages et analyses de chaque édition. **Application** ramène au journal, dans les deux modes de lecture. Les pages ouvertes directement depuis le disque visent le serveur local sur le port 8765. Les pages servies depuis l’application conservent le port actif.

## Photos, pictogrammes et points de vente

| Métadonnées après sélection des produits | Monde 2017 | France 2026 |
| --- | ---: | ---: |
| Références dans le journal | 235 391 | 905 499 |
| Lien de photo de face correspondant au code | 44 884 | 858 086 |
| Champ d’enseigne renseigné | 40 288 | 22 451 |

Les archives contiennent des liens de photos. Le serveur recherche chaque lien par édition et par code, puis demande uniquement les images visibles à `images.openfoodfacts.org`. Cette requête transmet le chemin du produit au serveur d’images. Les quantités, les repas, les favoris et les recherches restent sur l’appareil. Le cache local conserve jusqu’à 128 photos de 512 000 octets au maximum chacune. Un lien ancien peut ne plus répondre. Un clic sur une photo chargée l’agrandit.

Sans photo, le journal reconnaît les aliments d’après leur nom et leur catégorie. Si ces indices manquent, il représente le profil énergétique du produit en trois barres, dans l’ordre protéines, glucides, lipides. Les [logos des enseignes](docs/enseignes.md) restent à côté du nom de l’enseigne. Le champ `stores` a priorité. Si la fiche ne le renseigne pas, certaines marques de distributeurs permettent d’identifier une enseigne. L’infobulle en précise l’origine. Aucune de ces indications ne garantit la disponibilité du produit.

### Regroupements et couverture des logos

L’[inventaire des logos](docs/inventaire.html) classe les réseaux selon les produits distincts de 2026. La colonne 2017 concerne le monde par défaut. **France 2017** la limite au sous-ensemble français. Le [filtre des noms sans logo en 2026](docs/inventaire.html#sans-logo-2026) montre les enseignes à compléter et les mentions à contrôler. Les images y sont incorporées pour une consultation hors connexion.

| Fiches du journal | Monde 2017 | France 2026 |
| --- | ---: | ---: |
| Avec au moins un lieu de vente déclaré | 40 288 | 22 451 |
| Dont au moins une enseigne avec logo | 37 476 | 22 192 |
| Couverture parmi les fiches avec lieu déclaré | 93,0 % | 98,8 % |

Le [répertoire commun](nutrination/static/retailers.json) réunit les variantes vérifiées et distingue les homonymes lorsque le pays le permet. L’inventaire regroupe par exemple les formats City et Market sous Carrefour. Le journal conserve la précision du format lorsqu’un seul est cité. La fiche d’un produit vendu dans deux réseaux compte une fois dans chacun et une seule fois dans le taux de couverture. Les associations déduites d’une marque en l’absence de lieu déclaré sont exclues de ce taux.

Les graphies rapprochées restent consultables sous **Statut et variantes**. Dans l’onglet des marques, un rapprochement typographique des noms d’au moins cinq lettres regroupe par exemple Coca-Cola, Coca Cola et Cocacola. Les données nutritionnelles et les notebooks restent inchangés.

Pour ajouter une enseigne, placer le visuel d’origine dans `nutrination/static/enseignes/` et citer sa source dans `docs/enseignes.md`. Dans le répertoire commun, `aliases` décrit les autres graphies, `outlets` les appellations propres aux points de vente et `group` le réseau de rattachement. Avec `storeOnly`, aucune enseigne n’est inférée depuis la marque. Régénérer l’inventaire puis relancer le serveur.

Pour régénérer les listes compressées de liens et de lieux de vente, il faut disposer des deux archives brutes et des catalogues construits. Pour actualiser uniquement l’inventaire après une modification du répertoire des enseignes, la dernière commande suffit avec les catalogues et les listes de lieux de vente.

```sh
python3 -m nutrination.photos
python3 -m nutrination.stores
python3 inventaire/generer.py
```

## Fiabilité des calculs

Pour un produit, chaque apport correspond à la valeur de référence multipliée par la quantité, puis divisée par 100. Pour une recette, le journal multiplie les apports estimés par portion par le nombre de portions choisi. Les totaux sont calculés avant arrondi, d’où un écart possible avec la somme des chiffres affichés. Pour les produits, l’énergie vient du champ `energy_100g` en kJ divisé par 4,184. La barre représente les parts relatives des trois macronutriments à raison de 4, 4 et 9 kcal/g. Cette estimation peut différer de l’énergie déclarée, notamment pour les aliments contenant des fibres ou des polyols.

**Vérifier l’étiquette.** Une fiche peut être ancienne même dans l’export récent. Une alerte signale les écarts entre l’énergie et le calcul 4/4/9 au-delà de 30 kcal et de 20 %. En 2026, elle signale aussi une erreur déclarée par Open Food Facts ou une divergence entre les champs kJ et kcal supérieure à la fois à 10 kcal et à 10 %. L’absence d’alerte ne garantit pas l’exactitude des apports.

Les deux éditions ne distinguent pas systématiquement 100 g de 100 ml. L’unité proposée est déduite du conditionnement et de la catégorie lorsqu’ils existent, avec le gramme par défaut. La modifier indique la base de l’étiquette sans conversion de densité. Choisir la bonne préparation, par exemple du riz cuit pour une portion pesée après cuisson.

### Résultat de l’import mondial de 2017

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

Le nettoyage conserve les zéros déclarés, les codes-barres avec zéros initiaux et les valeurs élevées admissibles. Il ne remplace aucun nutriment par une médiane. Le fichier historique avec imputation contenait 44 568 fiches à 3,1 g de protéines sur 62 728. Le catalogue de 2017 après correction en compte 418 sur 235 391. La sélection des produits diffère également entre les deux traitements.

## Reproduire et développer

### Les cinq notebooks

- [Nettoyage 2017](projet_2_nettoyage.ipynb) lit l’archive, répare les lignes scindées, chiffre les biais de sélection et exporte les références contrôlées dans `.cache/produits_analyse.csv.gz`.
- [Analyse 2017](projet_2_analyse.ipynb) étudie les 37 065 produits avec tag France et conditionnement de masse seule. Il compare les familles, les corrélations, les profils en composantes principales et les écarts entre marques avant de calculer un repas.
- [Nettoyage 2026](projet_2_nettoyage_2026.ipynb) vérifie les empreintes des sources, mesure les données manquantes, dédoublonne les codes admissibles et distingue les exclusions des alertes. Il traite l’archive mondiale lorsqu’elle est présente et produit l’export France dans tous les cas.
- [Analyse 2026](projet_2_analyse_2026.ipynb) décrit 319 379 références à masse comparable. Elle compare huit familles, explore les mentions d’arachide dans les légumineuses, mesure les écarts entre 129 marques appariées et recalcule un déjeuner avec deux références de lentilles.
- [Comparaison 2017–2026](projet_2_comparaison.ipynb) applique les règles de sélection à 2026, mesure les écarts entre catalogues, puis examine les codes communs et un sous-ensemble de 14 339 paires avec contrôles renforcés. Il recalcule enfin le même petit déjeuner.

Les 26 figures reprennent le fond ivoire, le bleu encre et le bordeaux des pages de lecture. La première cellule Python de chaque notebook contient la palette et les réglages typographiques. Pour les notes nutritionnelles, les lettres A à E correspondent à l’export et les hachures indiquent les données manquantes. La palette est propre à l’étude.

Les 46 tableaux de résultats et les 5 repères méthodologiques suivent cette même charte. Les en-têtes indiquent la nature de l’étude et son année. Les valeurs sont alignées à droite, avec une virgule décimale et une espace fine pour les milliers. Un tiret long indique une valeur indisponible. Les arrondis concernent uniquement l’affichage. Les repères ont leur propre numérotation afin de préserver les renvois aux tableaux.

### Application

- [Catalogue](nutrination/catalog.py) lit le TSV en séquence, crée l’index SQLite et exécute les recherches avec paramètres.
- [Serveur](nutrination/server.py) expose les fichiers autorisés et la recherche en lecture seule. [Calculs](nutrination/static/meals.js) et [interface](nutrination/static/app.js) s’exécutent dans le navigateur.

### Exécution locale

Les notebooks incluent leurs résultats. Pour les rejouer, ouvrir un terminal à la racine du dépôt avec Python 3.12, puis lancer JupyterLab dans un environnement isolé.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-notebooks.txt jupyterlab
.venv/bin/python -m jupyter lab
```

Depuis la racine du dépôt, exécuter toutes les cellules dans l’ordre pour le parcours choisi. Les résultats décrivent les références disponibles, sans pondération par les ventes.

| Parcours | Entrée | Ordre |
| --- | --- | --- |
| 2017 | Archive historique, export IQR facultatif | Nettoyage 2017 puis analyse 2017 |
| 2026 | Extrait France et manifeste du 17 décembre 2026, archive mondiale facultative | Nettoyage 2026 puis analyse 2026 |
| Comparaison | Archive historique, extrait France 2026 et manifestes | Nettoyage 2017 puis comparaison, qui reconstruit son propre index 2026 au besoin |

**Les deux études annuelles sont indépendantes.** Le nettoyage 2026 écrit dans `.cache/` et préserve le fichier d’analyse de 2017. Le parcours France peut être rejoué sans l’archive mondiale, sans l’application ni les fichiers historiques.

| Fichier généré en 2026 | Contenu |
| --- | --- |
| `produits_monde_2026.csv.gz` | 3 432 923 codes et 12 champs lorsque l’archive mondiale datée est présente |
| `produits_analyse_2026.csv.gz` | 905 499 codes France et 25 champs, dont les alertes et les unités présumées |
| `produits_analyse_2026.csv.json` | Empreintes du fichier France et de son extrait source, colonnes et effectifs contrôlés par l’analyse |

L’étude 2026 ajoute un contrôle des valeurs secondaires aux alertes utilisées par l’application. Les sucres, saturés, fibres ou teneurs en sel incohérents deviennent manquants, sans effacer les quatre apports principaux. Une somme de repas reste indisponible pour le seul nutriment dont la valeur manque.

### Lire le code dans les pages HTML

Chaque page réunit deux vues. **Lecture** affiche les explications, les graphiques et les tableaux. **Notebook** révèle aussi les cellules Python dans leur ordre d’exécution, y compris les fonctions de préparation. Le sélecteur reste accessible pendant le défilement. Le choix de vue suit les liens entre les cinq études.

- **Agrandir** ouvre une figure dans les deux vues. Sur téléphone, faire glisser le graphique pour lire les détails ou choisir **Ajuster** pour le voir en entier. **Fermer** ou la touche Échap ramène à l’étude.
- Sur petit écran, les flèches d’un tableau large permettent de parcourir les colonnes en gardant les intitulés de ligne. On peut aussi balayer le tableau horizontalement. L’impression restitue toutes les colonnes.
- **Voir le code** sous un résultat affiche sa cellule. Revenir immédiatement à **Lecture** ramène à la position précédente.
- **Aller à une cellule** permet de rejoindre une entrée numérotée. Le chevron la replie et **Copier** récupère son texte sans les numéros de ligne.

Les pages HTML sont consultables hors ligne. Pour modifier ou réexécuter le Python, ouvrir le notebook correspondant à la racine du dépôt dans Jupyter.

Pour régénérer les cinq pages à partir des notebooks enregistrés, utiliser l’environnement Python indiqué ci-dessus. La génération n’exécute aucune cellule et ne nécessite pas les archives de données.

```sh
.venv/bin/python -m pip install -r lecture/requirements.txt
.venv/bin/python lecture/generer.py
.venv/bin/python lecture/generer.py --sortie ../Lecture
```

La première génération alimente le menu de l’application dans `docs/lecture/`. La seconde crée une copie autonome à côté du dépôt. Le [générateur](lecture/generer.py) incorpore le code et les sorties dans chaque page. Après modification d’un notebook, enregistrer ses nouveaux résultats dans Jupyter et relancer la génération. Conserver les cinq pages dans le même dossier pour la navigation.

### Conservation et renouvellement des données

Les manifestes [2017](data/extraits/2017/manifest.json) et [2026](data/extraits/2026-12-17/manifest.json) donnent les empreintes SHA-256 et les effectifs. L’archive mondiale de 2026 reste sur ce Mac dans `data/sources/2026-12-17/products.tsv.gz` (1,57 Go, hors Git). L’extrait versionné en conserve les 20 champs nécessaires à l’étude France. Le chargement contrôle son empreinte et le nombre de fiches.

L’[export mondial](https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz) est renouvelé régulièrement. Pour archiver une autre édition, relever sa date de publication HTTP et enregistrer le fichier compressé dans `data/sources/AAAA-MM-JJ/products.tsv.gz`. Remplacer la date dans la commande suivante.

```sh
python3 -m nutrination.snapshot AAAA-MM-JJ
```

Le [script](nutrination/snapshot.py) vérifie la largeur des lignes et crée un nouveau dossier daté avec son manifeste et son extrait. Il refuse d’écraser un dossier existant. Cette opération prépare une édition supplémentaire. L’application et les résultats commentés restent associés aux deux dates étudiées tant que leur configuration n’est pas adaptée.

### Tests

Les tests Python et JavaScript utilisent des données de test autonomes. Node.js 20.10 ou plus récent est nécessaire uniquement pour les tests JavaScript.

```sh
python3 -m unittest discover -s tests -v
node --test tests/*.test.mjs
.venv/bin/python lecture/test_lecture.py
```

**Déjeuner de l’analyse 2026.** Pour 120 g de blanc de poulet Saint Alby, 150 g de lentilles cuites Bonduelle et 100 g de brocolis Freshona, le notebook donne 333,8 kcal, 40,8 g de protéines, 25,88 g de glucides et 4,35 g de lipides. L’application affiche les kcal à l’unité et les grammes au dixième.

**Petit déjeuner de la comparaison.** Les trois premières suggestions du petit déjeuner, 60 g de flocons d’avoine, 150 g de fromage blanc et 20 g d’amandes, donnent 407,3 kcal et 22,55 g de protéines avant l’arrondi de l’interface. Les mêmes codes et quantités donnent 410,9 kcal et 23,75 g de protéines en 2017.

**Exemple de contrôle pour 2017.** Le déjeuner avec 150 g de blanc de poulet Dulano, 100 g de lentilles cuisinées Bonduelle et 120 g de brocolis Saint Eloi affiche 292 kcal, 39,2 g de protéines, 20,2 g de glucides et 4,3 g de lipides dans l’application. Les références et les calculs sont détaillés dans le notebook d’analyse.

## Source

Données issues de la [base Open Food Facts](https://world.openfoodfacts.org/data), contributrices et contributeurs d’Open Food Facts, sous [licence ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Le [dictionnaire d’origine du dépôt](docs/champs-openfoodfacts.md) et la [description des champs](https://world.openfoodfacts.org/data/data-fields.txt) précisent les unités.

Photos des contributrices et contributeurs d’Open Food Facts sous [licence CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.fr).
