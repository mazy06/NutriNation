"""Contrôles du rapprochement des noms d’ingrédients et des catégories de produits."""

import unittest

from nutrination.build_basket import compatible, simple


class IngredientMatchTests(unittest.TestCase):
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
