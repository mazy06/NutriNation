"""Contrôles du rapprochement des noms d’ingrédients et des catégories de produits."""

import json
from pathlib import Path
import unittest

from nutrination.build_basket import compatible, forkue_rule, simple


class IngredientMatchTests(unittest.TestCase):
    def test_forkue_amounts(self):
        path = Path(__file__).parents[1] / "nutrination" / "forkue_ingredients.json"
        mapping = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(forkue_rule(["Pois chiches égouttés", 240, "g"], mapping), ["cookedpeas", 240, ""])
        self.assertEqual(forkue_rule(["Huile d’olive", 1, "tbsp"], mapping), ["oliveoil", 15, "spoon"])
        self.assertEqual(forkue_rule(["Huile végétale", 720, "ml"], mapping), ["oil", 720, "frying"])

    def test_accents_and_plural(self):
        self.assertEqual(simple("Œufs frais"), simple("oeuf frais"))
        self.assertEqual(simple("Huiles de sésame"), simple("Huile de sesame"))

    def test_snacks_named_after_a_spice(self):
        self.assertFalse(compatible("Appetizers", "paprika", "Doritos", 475, 23))
        self.assertFalse(compatible("Potatoes", "rosemary", "Autre", 320, 14))
        self.assertFalse(compatible(None, "paprika", "Doritos", 340, 12))
        self.assertTrue(compatible(None, "paprika", "Épices", 310, 12))

    def test_flavours_are_not_ingredients(self):
        self.assertFalse(compatible("Ice cream", "cinnamon", "Exemple", 180, 8))
        self.assertFalse(compatible("Fruit juices", "orange", "Exemple", 46, 0))
        self.assertFalse(compatible("Biscuits and cakes", "almonds", "Exemple", 550, 34))
        self.assertFalse(compatible("Dressings and sauces", "tomato", "Exemple", 42, 0))
        self.assertTrue(compatible("Nuts", "almonds", "Exemple", 580, 48))
        self.assertTrue(compatible("Vegetables", "tomato", "Exemple", 18, 0))

    def test_published_forkue_baskets(self):
        root = Path(__file__).parents[1] / "nutrination"
        mapping = json.loads((root / "forkue_ingredients.json").read_text(encoding="utf-8"))
        book = json.loads((root / "static" / "recettes.json").read_text(encoding="utf-8"))
        db = json.loads((root / "static" / "panier.json").read_text(encoding="utf-8"))
        used = set()
        for recipe in book:
            if recipe.get("source") != "forkue":
                continue
            rules = [forkue_rule(item, mapping) for item in recipe["ingredients"]]
            self.assertEqual(db["recipes"][recipe["id"]], rules, recipe["id"])
            used.update(label + "|" + unit for label, _, unit in recipe["ingredients"])
        self.assertEqual(used, set(mapping))

    def test_equivalences_publiees(self):
        root = Path(__file__).parents[1] / "nutrination"
        rules = json.loads((root / "equivalences.json").read_text(encoding="utf-8"))
        basket = json.loads((root / "static" / "panier.json").read_text(encoding="utf-8"))
        self.assertEqual(set(rules), set(basket["equivalents"]))
        for key, rule in rules.items():
            published = {k: v for k, v in rule.items() if k not in {"check", "name", "brand"}}
            self.assertEqual(basket["equivalents"][key], published, key)
            if "code" in rule:
                self.assertIn(rule["code"], basket["products"])
                if rule.get("ask") or rule.get("with"):
                    self.assertNotIn(rule["code"], basket["matches"].get(key, []))
                else:
                    self.assertIn(rule["code"], basket["matches"][key])
            if "from" in rule:
                self.assertTrue(basket["matches"][rule["from"]])
            if "example" in rule:
                self.assertTrue(rule["url"].startswith("https://"))
                self.assertNotIn(key, basket["matches"])
