"""Contrôler le catalogue français à partir des exports UniTools et Forkue."""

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
    if len({r["id"] for r in catalog}) != len(catalog):
        raise ValueError("Identifiants de recettes en double")
    catalog = [r for r in catalog if r.get("source") != "forkue"]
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


# Cuisines représentées dans la sélection du 16 décembre 2026.
FORKUE_CUISINES = {
    "American", "Italian-American", "Italian", "Spanish", "British", "French",
    "Mediterranean", "Australian", "Norwegian", "Swiss", "Greek",
}


def verify_forkue(source, catalog):
    """Contrôler les données communes avant les conversions en unités de cuisine."""
    if source.get("source") != "Forkue" or source.get("license") != "CC-BY-4.0":
        raise ValueError("Vérifier la provenance et la licence de l’export Forkue")
    selected = {}
    for item in source["recipes"]:
        if (item["cuisine"] not in FORKUE_CUISINES or item["difficulty"] != "easy"
                or item["course"] not in {"Breakfast", "Brunch", "Lunch", "Dinner", "Snack"}
                or not 0 < item["minutes"]["total"] <= 30):
            continue
        values = item["nutrition"]
        if not values.get("perServing") or not item["ingredients"] or item["servings"] <= 0:
            continue
        key = item["id"]
        if key in selected:
            raise ValueError(f"Doublon dans la source pour {key}")
        selected[key] = item
    rows = [r for r in catalog if r.get("source") == "forkue"]
    ids = {r["id"] for r in rows}
    if ids != selected.keys() or len(rows) != len(ids):
        raise ValueError(f"Sélection Forkue différente ou doublon. Écarts {sorted(ids ^ selected.keys())}")
    for row in rows:
        key = row["id"]
        item = selected[key]
        times, values = item["minutes"], item["nutrition"]
        expected = {
            "url": item["url"], "servings": item["servings"], "kcal": values["calories"],
            "prep": times["prep"], "cook": times["cook"], "rest": times.get("rest", 0),
            **{name: values[name + "_g"] for name in ("protein", "carbs", "fat")},
        }
        for field, value in expected.items():
            if row.get(field, 0 if field == "rest" else None) != value:
                raise ValueError(f"{key} — valeur différente pour {field}")
        if sum(row.get(k, 0) for k in ("prep", "cook", "rest")) != times["total"]:
            raise ValueError(f"{key} — durée totale incorrecte")
        if len(row["ingredients"]) != len(item["ingredients"]):
            raise ValueError(f"{key} — vérifier les ingrédients de la recette")
    return len(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path, help="Fichier JSON UniTools World Recipes 2.0.0")
    parser.add_argument("--forkue", type=Path, help="Fichier JSON complet Forkue Recipe Cards")
    args = parser.parse_args()
    source = json.loads(args.export.read_text(encoding="utf-8"))
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    verify(source, catalog)
    count = sum(r.get("source") != "forkue" for r in catalog)
    print(f"{count} recettes conformes à la sélection UniTools {source['version']}.")
    if args.forkue:
        forkue = json.loads(args.forkue.read_text(encoding="utf-8"))
        count = verify_forkue(forkue, catalog)
        print(f"{count} recettes conformes à la sélection Forkue du {forkue['built']}.")


if __name__ == "__main__":
    main()
