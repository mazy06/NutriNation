"""Comparer le catalogue français à l’export JSON complet UniTools World Recipes."""

import argparse
import json
from pathlib import Path

CATALOG = Path(__file__).parent / "static" / "recettes.json"
# Les adaptations sont expliquées dans docs/recettes.md et dans les fiches.
OMITTED = {
    "hangi-style-chicken": "woodchips",
    "kranjska-klobasa": "saltpetre",
    "maqdeed": "salt",
}


def verify(source, catalog):
    selected = {}
    for recipe in source["recipes"]:
        values = recipe["nutritionPerServing"]
        if values["protein"] >= 30 and 400 <= values["calories"] <= 650:
            slug = recipe["slug"]
            if slug in selected:
                raise ValueError(f"Doublon dans la source pour {slug}")
            selected[slug] = recipe
    ids = {row["id"] for row in catalog}
    if ids != selected.keys() or len(ids) != len(catalog):
        raise ValueError(f"Sélection différente ou doublon. Écarts {sorted(ids ^ selected.keys())}")

    for row in catalog:
        slug = row["id"]
        original = selected[slug]
        macros = original["nutritionPerServing"]
        expected = {
            "country": original["country"],
            "servings": original["baseServings"],
            "prep": original["prepMinutes"],
            "cook": original["cookMinutes"],
            "kcal": macros["calories"],
            **{field: macros[field] for field in ("protein", "carbs", "fat")},
        }
        for field, value in expected.items():
            if row[field] != value:
                raise ValueError(f"{slug} — {field} vaut {row[field]} au lieu de {value}")
        ingredients = [(item["quantity"], item["unit"]) for item in original["ingredients"]
                       if item["id"] != OMITTED.get(slug)]
        if [(q, unit) for _, q, unit in row["ingredients"]] != ingredients:
            raise ValueError(f"{slug} — vérifier les quantités et les unités des ingrédients")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path, help="Fichier JSON UniTools World Recipes 2.0.0")
    args = parser.parse_args()
    source = json.loads(args.export.read_text(encoding="utf-8"))
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    verify(source, catalog)
    print(f"{len(catalog)} recettes conformes à la sélection UniTools {source['version']}.")


if __name__ == "__main__":
    main()
