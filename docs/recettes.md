# Les recettes de NutriNation

Dans le [journal local](http://127.0.0.1:8765/#recettes) ou la [démo publique](https://mazytoufik.com/demos/nutrination/index.html#recettes), choisir le repas avant d’ajouter une recette. Le bouton **+** ajoute une portion. La photo et le titre ouvrent la fiche détaillée. Le bouton **Voir la recette** dans le repas rouvre la fiche et permet de remplacer la quantité déjà enregistrée.

## Sélection et provenance

Les recettes sont une adaptation française de [UniTools World Recipes](https://theunitools.com/en/data), par UniTools — theunitools.com, version 2.0.0 du 2 septembre 2026. La sélection, les traductions, les étapes résumées et les adaptations de recettes sont diffusées sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr). Les photos conservent leurs licences respectives.

Sur les 501 recettes de l’export JSON, 123 satisfont les deux critères inclusifs retenus pour ce catalogue.

- Au moins 30 g de protéines par portion.
- De 400 à 650 kcal par portion.

La sélection couvre 92 pays. Elle contient 85 plats, 32 soupes, 3 en-cas, 2 salades et un petit déjeuner. Les valeurs observées vont de 30 à 56 g de protéines et de 420 à 640 kcal par portion. Le temps affiché additionne la préparation et la cuisson. Pour les 14 recettes dont le total est inférieur ou égal à 45 minutes, comme pour les autres, il faut vérifier les éventuels temps de repos, de marinade ou de trempage dans la fiche.

Les filtres portent sur **une portion**. La famille correspond à une protéine principale choisie pour la recherche. Un plat peut contenir plusieurs viandes ou du poisson en plus de celle-ci. Pour les allergies et les restrictions alimentaires, lire la liste des ingrédients et vérifier les produits utilisés.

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

Les apports proviennent de la fiche UniTools. Les changements de marque, de mode de cuisson ou d’ingrédient peuvent modifier le résultat. Les étapes françaises ont été condensées. Certaines préparations ont été adaptées, notamment le poulet façon hāngi au four sans copeaux, les saucisses fraîches sans salpêtre et le maqdeed à partir d’agneau déjà salé et séché. Les apports affichés restent ceux de la fiche source, y compris pour ces adaptations.

Le journal mémorise le code, le nom, les quatre apports par portion et la quantité choisie dans le navigateur. Les ingrédients et les photos restent dans la bibliothèque. Ils ne sont jamais ajoutés une seconde fois au bilan. Les aliments des catalogues Open Food Facts continuent d’utiliser leur base de 100 g ou 100 ml. Les recettes sont indépendantes des millésimes 2017 et 2026 et ne modifient pas les cinq notebooks.

## Photos et vérification

Les [123 photos](../nutrination/static/recettes) sont fournies avec l’application au format WebP. 98 viennent de l’export UniTools et 25 de Wikimedia Commons. Les crédits indiquent l’auteur, le lien d’origine et la licence de chaque image. Certaines photos présentent une variante, une étape ou un ingrédient, comme le pain turkmène de la dograma. Ces cas sont signalés dans la fiche. Pour ouvrir les liens externes depuis le portfolio, utiliser **Parcourir les recettes**.

Pour contrôler les fiches, les photos, les quantités et les calculs, exécuter `node --test tests/recipes.test.mjs` depuis la racine du dépôt. Pour reproduire la sélection à partir de l’export JSON complet, utiliser `python3 -m nutrination.verify_recipes chemin/vers/unitools.json`. Le vérificateur compare les identifiants, les apports, les durées, le nombre de portions et les quantités de chaque ingrédient avec les données sources. Il ne modifie aucun fichier.
