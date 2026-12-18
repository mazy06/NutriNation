# Les recettes de NutriNation

Dans le [journal local](http://127.0.0.1:8765/#recettes) ou la [démo publique](https://mazytoufik.com/demos/nutrination/index.html#recettes), choisir le repas avant d’ajouter une recette. Le bouton **+** ajoute une portion. La photo et le titre ouvrent la fiche détaillée. Le bouton **Voir la recette** dans le repas rouvre la fiche et permet de remplacer la quantité déjà enregistrée.

## Sélection et provenance

Le catalogue réunit 260 recettes. **Filtres → Collection** permet de parcourir chaque sélection séparément. Les fourchettes de protéines et d’énergie portent sur une portion. La famille indique l’ingrédient principal retenu pour la recherche. Vérifier la liste complète et les étiquettes en cas d’allergie ou de restriction alimentaire.

### Faciles en 30 min

Les 137 recettes de cette collection proviennent des [fiches ouvertes de Forkue](https://forkue.com/developers/recipe-dataset/), export du 16 décembre 2026 sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr). Chaque fiche renvoie à la recette d’origine. La sélection retient des recettes occidentales classées faciles et réalisables en 30 minutes au plus, dont 26 petits déjeuners, 2 brunchs et 10 en-cas. La durée inclut le repos indiqué par Forkue pour quatre recettes.

| Protéines par portion | Recettes |
| --- | ---: |
| Moins de 15 g | 36 |
| De 15 g à moins de 30 g | 50 |
| 30 g ou plus | 51 |

Les titres et les ingrédients sont traduits et les mesures adaptées. Les étapes sont rédigées en français pour NutriNation à partir des ingrédients de chaque fiche. Les indications de cuisson à cœur s’appuient sur les [repères de FoodSafety.gov](https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures). Les valeurs énergétiques et les macros restent les estimations de Forkue par portion.

La conversion utilise environ 454 g par livre, 28,35 g par once et 240 ml par tasse de liquide. Pour les solides mesurés en volume, la masse varie selon l’aliment. Les poids égouttés sont indicatifs, par exemple 240 g pour une conserve de pois chiches de 425 g. Les [coefficients du panier](../nutrination/forkue_ingredients.json) relient chaque couple ingrédient et unité à une denrée et à une quantité de référence. Une gousse d’ail compte pour environ 3 g dans cette collection. L’huile du bain de friture figure sur la liste des achats et sa consommation réelle reste indéterminée.

Dans **Planning → Générer la semaine**, la case **Recettes faciles en 30 min maximum** s’applique aux nouvelles propositions et aux remplacements automatiques. Le choix manuel reste ouvert à toutes les recettes. Un repas déjà renseigné est conservé par défaut. Après validation, les quantités de la semaine alimentent les courses par magasin, y compris les ingrédients sans référence précise.

### Cuisine du monde

Ces recettes sont une adaptation française de [UniTools World Recipes](https://theunitools.com/en/data), par UniTools — theunitools.com, version 2.0.0 du 2 septembre 2026. La sélection, les traductions, les étapes résumées et les adaptations de recettes sont diffusées sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr). Les photos conservent leurs licences respectives.

Sur les 501 recettes de l’export JSON, 123 satisfont les deux critères inclusifs retenus pour cette collection.

- Au moins 30 g de protéines par portion.
- De 400 à 650 kcal par portion.

La sélection couvre 92 pays. Elle contient 85 plats, 32 soupes, 3 en-cas, 2 salades et un petit déjeuner. Les valeurs observées vont de 30 à 56 g de protéines et de 420 à 640 kcal par portion. Le temps affiché additionne la préparation et la cuisson. Pour les 14 recettes dont le total est inférieur ou égal à 45 minutes, comme pour les autres, il faut vérifier les éventuels temps de repos, de marinade ou de trempage dans la fiche.

## Portions et apports

La [bibliothèque](../nutrination/static/recettes.json) contient les quantités d’ingrédients de la recette entière et les apports d’une seule portion. Les deux calculs suivent donc des règles différentes.

| Pour 1,5 portion de poulet gong bao | Valeurs de départ | Calcul | Résultat |
| --- | --- | --- | --- |
| Blanc de poulet | 500 g pour 4 portions | 500 × 1,5 ÷ 4 | 187,5 g |
| Énergie | 470 kcal par portion | 470 × 1,5 | 705 kcal |
| Protéines | 38 g par portion | 38 × 1,5 | 57 g |
| Glucides | 22 g par portion | 22 × 1,5 | 33 g |
| Lipides | 24 g par portion | 24 × 1,5 | 36 g |

Les quantités « selon le goût » restent libres. Pour les ingrédients comptés à la pièce, une fraction correspond à la part à utiliser. On peut préparer plusieurs portions puis les répartir. Les temps de cuisson restent indicatifs et ne suivent pas la multiplication des quantités.

Les apports proviennent de la fiche source de chaque recette. Les changements de marque, de mode de cuisson ou d’ingrédient peuvent modifier le résultat. Pour la collection UniTools, les étapes françaises ont été condensées. Certaines préparations ont été adaptées, notamment le poulet façon hāngi au four sans copeaux, les saucisses fraîches sans salpêtre et le maqdeed à partir d’agneau déjà salé et séché. Les apports affichés restent ceux de la fiche source, y compris pour ces adaptations.

Le journal mémorise le code, le nom, les quatre apports par portion et la quantité choisie dans le navigateur. Les ingrédients et les photos restent dans la bibliothèque. Ils ne sont jamais ajoutés une seconde fois au bilan. Les aliments des catalogues Open Food Facts continuent d’utiliser leur base de 100 g ou 100 ml. Les recettes sont indépendantes des millésimes 2017 et 2026 et ne modifient pas les cinq notebooks.

## Photos et vérification

Les [260 photos](../nutrination/static/recettes) sont fournies avec l’application au format WebP. 98 viennent de l’export UniTools et 162 de Wikimedia Commons. Les 137 nouvelles photos illustrent les plats ou des variantes. Le cadrage, la garniture et les quantités visibles peuvent différer de la préparation proposée. Les crédits indiquent l’auteur, le lien d’origine et la licence de chaque image. Certaines photos présentent une variante, une étape ou un ingrédient, comme le pain turkmène de la dograma. Ces cas sont signalés dans la fiche. Pour ouvrir les liens externes depuis le portfolio, utiliser **Parcourir les recettes**.

Pour contrôler les fiches, les photos, les quantités et les calculs, exécuter `node --test tests/recipes.test.mjs` depuis la racine du dépôt. Pour contrôler les sélections avec les deux exports complets, utiliser `python3 -m nutrination.verify_recipes unitools.json --forkue forkue-recipe-cards.json`. Le vérificateur compare les identifiants, les apports, les durées et les portions. Il contrôle aussi les quantités et unités d’origine pour UniTools et le nombre d’ingrédients et les liens pour Forkue. L’option `--forkue` peut être omise si seul l’export UniTools est disponible.

L’[export JSON de Forkue](https://forkue.com/open/v1/forkue-recipe-cards.json) évolue. L’empreinte SHA-256 du fichier de 2 672 fiches utilisé ici est `72c77b36b8c5da7a3d671ed4f37b0a8414bb61757a31d3fe4bb726373b581357`.

## Préparer et partager les courses

1. Ouvrir la fiche ou retrouver le plat dans le repas. Dans **Produits du catalogue**, saisir une ville française ou un code postal à cinq chiffres, puis choisir **Voir les produits**. Le calcul se fait dans le navigateur.
2. Conserver le choix automatique ou indiquer un point de vente à privilégier. **Détails et choix** donne accès aux autres références, au code-barres, aux apports et au relevé de prix lorsqu’il existe.
3. Choisir **Déjà chez moi** sur les lignes à écarter des achats. Leur contribution au repas reste inchangée. Le groupe repliable **Déjà chez moi** permet de restaurer un article ou de tout rétablir. Ces choix sont conservés par recette dans ce navigateur, y compris d’un jour à l’autre.
4. **Partager la liste** prépare toutes les courses de la recette, regroupées par magasin. **Par magasin** propose une liste distincte pour chaque point de vente. Quand seule l’enseigne est identifiée, la liste utilise son nom. Les autres ingrédients restent dans un groupe séparé. Le message contient les portions, les quantités et les prix retenus. Le nom de la ville et le code postal du point de vente peuvent y figurer.
5. Le système propose ses destinations de partage sur les appareils compatibles. Sinon, l’application présente le texte à copier et un lien de rédaction d’e-mail. Le destinataire et l’envoi restent au choix de la personne qui partage.

Les repas, la zone, le magasin, les références choisies et les retraits sont conservés dans le stockage local du navigateur. **Modifier la zone** permet de changer de secteur ou d’effacer la zone. La recherche d’un magasin ne demande pas la géolocalisation. L’affichage des photos des produits utilise les mêmes serveurs que le catalogue.

## Comment lire les propositions

Sur les 2 575 lignes d’ingrédients, 2 427 sont associées à au moins un produit du catalogue France 2026. Pour les 137 recettes rapides, 1 138 lignes sur 1 170 ont une correspondance, 20 concernent l’eau de cuisine et 12 restent à acheter sans code-barres. Les 32 mentions d’eau de cuisine des deux collections sont exclues des achats. Les autres ingrédients restent sur la liste, même quand aucun produit précis ne correspond. Une correspondance repose sur le nom normalisé, une [liste de synonymes](../nutrination/ingredient_aliases.txt), le contrôle des catégories incompatibles et des contrôles nutritionnels. Les variantes d’un même ingrédient ne sont pas forcément interchangeables. Vérifier la préparation et l’étiquette avant achat.

- **Quantité de recette et quantité de produit.** Une pièce et une cuillère sont converties à partir de poids indicatifs. Par exemple, un œuf entier compte pour 50 g et une gousse d’ail pour 3 à 4 g selon la collection. Une portion de 150 g de riz cuit correspond initialement à environ 56 g de riz sec avec un rendement de 2,7. Le rendement réel dépend de la cuisson.
- **Ajustement des apports.** Le calcul compare les quatre apports à la cible de la recette. Il peut ajuster les quantités pesées de certains ingrédients jusqu’à 35 % autour de leur équivalent de départ. Le nombre de pièces reste fixe. Il écarte les assaisonnements libres et l’huile d’un bain de friture du calcul. Lorsqu’un ingrédient important manque, il conserve les quantités de départ. Le bilan du journal utilise toujours la valeur de la recette et compte le plat une seule fois.
- **Écart.** La mention « Proche de l’objectif » exige un écart inférieur ou égal à 10 % pour chacun des quatre apports estimés, avec toutes les quantités mesurables renseignées. En cas de couverture partielle, la ligne Produits ne décrit que les références chiffrables. Les valeurs d’origine et la composition des produits réels peuvent être différentes.
- **Magasins.** Le calcul utilise uniquement les relevés de la ville ou du code postal saisi. Il classe les magasins selon le nombre d’ingrédients couverts et le prix unitaire relatif de chacun. Pour choisir une référence, il tient compte du prix au poids ou au volume, du montant à payer pour des paquets entiers et du regroupement dans le même magasin. Le choix manuel d’une référence est prioritaire. Cette méthode donne un compromis, sans garantie du panier le moins cher.
- **Sous-total.** Il correspond aux paquets à acheter, arrondis au nombre entier supérieur, après regroupement des références identiques d’un même magasin. Les prix proviennent d’observations datées. Ils ne constituent ni un devis ni une confirmation de stock. Une enseigne nationale associée à une référence n’implique pas que le magasin choisi vende cette référence.

## Reproduire les données du panier

Le [fichier du panier](../nutrination/static/panier.json) réunit 4 098 codes-barres de l’extrait Open Food Facts France 2026 et 3 822 relevés de prix exploitables, dans 361 points de vente et 146 villes. Il contient les correspondances et les quantités converties pour éviter un appel à une API de recherche pendant l’utilisation. Aucune photo de ticket, aucun compte de contributeur et aucune coordonnée précise ne sont repris.

Les données des produits et des prix dérivent d’[Open Food Facts](https://world.openfoodfacts.org/data) et d’[Open Prices](https://huggingface.co/datasets/openfoodfacts/open-prices), publiées par Open Food Facts et ses contributeurs sous [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Les photographies de produits restent sous [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.fr). Les conditions de réutilisation des recettes et des photos de plats sont indiquées en début de page.

L’extraction conserve le dernier relevé hors promotion par code-barres et par point de vente français du 18 décembre 2025 au 17 décembre 2026 inclus, en euros. Les doublons identifiés et les quantités de conditionnement inexploitables sont écartés. L’export Open Prices évolue quotidiennement. Son empreinte SHA-256 pour cette version est `d949ecd119391dd02426d2c6f257d103a9d931401a4656f98d4568e6c853c9e6`. Celle de l’export JSON UniTools est `41fdc0572b7272ca557d2df22a0fac1cc1f18146e97ebd2c8258c395daf87d8a`.

Une fois l’index 2026 construit, indiquer les deux fichiers sources dans un environnement Python disposant de DuckDB. Cette dépendance sert uniquement à reconstruire les associations.

```sh
python3 -m pip install duckdb==2.0.1
python3 -m nutrination.build_basket unitools.json prices.parquet --output panier-verification.json
cmp panier-verification.json nutrination/static/panier.json
node --test tests/basket.test.mjs
```
