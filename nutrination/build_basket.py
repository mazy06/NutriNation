"""Reconstruire les associations des recettes UniTools et Forkue avec les produits français.

Le journal lui-même n'a pas besoin de DuckDB, ni des exports sources.
L'instantané des prix est aligné sur l'édition du 17 décembre 2026.
"""

import argparse
import collections
import gzip
import json
import re
import sqlite3
import unicodedata
from contextlib import closing
from pathlib import Path

from .snapshot import RECENT_DATABASE
from .verify_recipes import OMITTED, verify

base = Path(__file__).resolve().parents[1]
static = base / "nutrination/static"


def price_index(path):
    """Dernier relevé non promotionnel par point de vente et par code-barres."""
    import duckdb

    query = """
    SELECT product_code AS code, id, price::DOUBLE AS price, date,
           COALESCE(location_osm_brand, location_osm_name) AS shop,
           location_id, location_osm_address_postcode AS zip,
           location_osm_address_city AS city,
           product_product_quantity AS pack, product_product_quantity_unit AS u,
           product_quantity AS label
    FROM read_parquet(?)
    WHERE type = 'PRODUCT' AND location_osm_address_country_code = 'FR'
      AND currency = 'EUR' AND date BETWEEN '2025-12-18' AND '2026-12-17'
      AND price > 0 AND price <= 100 AND NOT COALESCE(price_is_discounted, FALSE)
      AND duplicate_of IS NULL AND product_code IS NOT NULL AND length(product_code) >= 8
      AND COALESCE(location_osm_brand, location_osm_name) IS NOT NULL
      AND location_osm_address_city IS NOT NULL
    QUALIFY row_number() OVER (PARTITION BY location_id, product_code ORDER BY date DESC,id DESC)=1
    """
    offers = collections.defaultdict(list)
    with duckdb.connect() as db:
        cursor = db.execute(query, [str(path)])
        fields = [col[0] for col in cursor.description]
        for values in cursor.fetchall():
            record = dict(zip(fields, values))
            record["date"] = record["date"].isoformat()
            if record["city"]:
                offers[record["code"]].append(record)
    return offers


def search_key(v):
    v = unicodedata.normalize("NFKD", v.lower().replace("œ", "oe")).encode("ascii", "ignore").decode()
    return re.sub("[^a-z0-9]+", " ", v).strip()


def simple(v):
    return " ".join(
        x[:-1]
        if x.endswith("s")
        and len(x) > 3
        and x
        not in ("pois", "mais", "nois", "frais", "anis", "gris", "noix", "ananas", "gros", "sec", "bambous")
        else x
        for x in search_key(v).split()
    )


def remove_packaging(v):
    v = re.sub(
        r"\b(?:bio|biologique|surgeles?|surgelees?|extra|uht|pur|pure|moyen|moyens|moyennes?|de france|origine france|france|frais|fraiches?|label rouge|fermier|fermiere|plein air|sans ogm|calibre [sml]|vrac|carrefour|auchan|marque repere)\b",
        " ",
        v,
    )
    v = re.sub(
        r"\b(?:x ?)?\d+ ?(?:x ?\d+ ?)?(?:kg|g|gr|ml|cl|litre|l|mg|de mg|matieres grasses|pieces?)?\b",
        " ",
        v,
    )
    return " ".join(v.split())


# Éviter les homonymes, par exemple des chips « Paprika » ou une boisson « Orange ».
# L'absence de catégorie impose toujours les autres contrôles sur le nom et les apports.
RESTRICTED_CATEGORIES = {
    "Appetizers": {"popcorn", "plantainchips"},
    "Pizza pies and quiches": set(),
    "Chocolate products": {"chocchips", "cocoa"},
    "Ice cream": set(),
    "Biscuits and cakes": {"gingerbread"},
    "Sweets": {"honey", "maple", "icingsugar", "raspberryjam", "sugar", "brownsugar", "palmsugar", "peanutbutter", "prunes"},
    "Salty and fatty products": {"olives", "capers", "gherkins", "cucumbers", "pickledcucumber", "blackolives", "kalamata", "pepperoncini"},
    "Artificially sweetened beverages": set(),
    "Sweetened beverages": set(),
    "Unsweetened beverages": {"applejuice", "orangejuice", "lemonjuice", "limejuice"},
    "Fruit juices": {"applejuice", "orangejuice", "lemonjuice", "limejuice"},
    "Plant-based milk substitutes": {"coconutmilk", "coconutcream"},
    "One-dish meals": set(),
    "Soups": {"stock", "broth", "beefbroth", "fishbroth", "vegetablebroth", "dashi"},
    "Potatoes": {
        "potato",
        "mash",
        "criolla",
        "sabanera",
        "pastusa",
        "potatofirst",
        "potatosecond",
        "fries",
        "kumara",
    },
    "Processed meat": {
        "bacon",
        "sausage",
        "ham",
        "porkmince",
        "merguez",
        "chorizo",
        "pancetta",
        "smoked",
        "smokedribs",
        "salami", "pepperoni", "prosciutto", "italiansausage", "slicedturkey", "cornedbeef",
    },
    "Fruits": {
        "lime",
        "pineapple",
        "lemon",
        "preservedlemon",
        "avocado",
        "coconut",
        "orange",
        "lingonberry",
        "banana", "apple", "strawberries", "grapes", "blueberries", "raspberries", "peach", "figs",
        "jujube",
        "plums",
        "plantain",
    },
    "Teas and herbal teas and coffees": set(),
}


def compatible(category, key, brand, kcal, fat):
    if key in {"tomato", "tomatoes", "orange", "lemon", "pineapple"} and re.search(
        r"\b(orangina|schweppes|pampryl|tropicana|joker|innocent)\b", search_key(brand)
    ):
        return False
    if category in RESTRICTED_CATEGORIES and key not in RESTRICTED_CATEGORIES[category]:
        return False
    if category == "Dressings and sauces" and key in {
        "tomato",
        "tomatoes",
        "sesame",
        "sesameseeds",
        "basil",
        "flatbread",
    }:
        return False
    if key in {
        "paprika",
        "paprikahot",
        "hotpaprika",
        "rosemary",
        "curry",
        "currypowder",
        "turmeric",
        "pepper",
        "peppercorns",
        "cinnamon",
    } and (
        kcal > 390
        or fat > 22
        or re.search(r"\b(doritos|pringles|lays|chips|brets|tyrrells|vico|benenuts)\b", search_key(brand))
    ):
        return False
    # Le sésame est parfois classé dans les céréales. Les contrôles de lipides
    # distinguent les graines et l’huile des biscuits et autres produits dérivés.
    if key in {
        "sesame",
        "sesameseeds",
        "peanuts",
        "almonds",
        "cashew",
        "pinenuts",
        "pumpkinseeds",
    } and not (fat >= 32 and 420 <= kcal <= 765):
        return False
    return not (
        key in {"pineapple", "lemon", "lime", "orange", "tomato", "tomatoes", "sweetpepper"}
        and (kcal > 90 or fat > 3)
    )


def candidates(db, offers):
    """Ne retenir que les noms entiers reconnus, puis filtrer les valeurs aberrantes."""
    lookup = collections.defaultdict(set)
    for row in Path(__file__).with_name("ingredient_aliases.txt").read_text(encoding="utf-8").splitlines():
        k, vals = row.strip().split("|")
        for a in vals.split(","):
            lookup[simple(a)].update(k.split())
    rows = collections.defaultdict(list)
    keys = set()
    for code, name, brand, unit, k, p, c, f, category in db.execute(
        "select code,name,brand,unit,kcal,protein,carbs,fat,category from products where length(name)<95 and france=1"
    ):
        if (
            len(code) < 8
            or not code.isdigit()
            or k > 901
            or abs(k - (4 * p + 4 * c + 9 * f)) > max(32, 0.17 * k)
        ):
            continue
        raw = search_key(name)
        v = simple(raw)
        ix = lookup.get(v) or lookup.get(simple(remove_packaging(raw)))
        if not ix:
            continue
        for key in sorted(ix):
            if not compatible(category, key, brand, k, f):
                continue
            if key in [
                "rice",
                "arborio",
                "roundrice",
                "basmati",
                "redrice",
                "stickyrice",
                "glutinousrice",
                "flour",
                "ricenoodles",
                "noodles",
                "starch",
                "vermicelli",
                "maizeflour",
                "cornflour",
            ] and not (65 < c < 96 and 300 < k < 405):
                continue
            if key in [
                "beef",
                "beefmince",
                "beefshank",
                "brisket",
                "chicken",
                "breast",
                "thigh",
                "pork",
                "lamb",
                "mutton",
                "veal",
                "trout",
                "fish",
                "whitefish",
                "cod",
                "prawns",
                "salmon",
                "eggs",
                "egg",
                "tuna",
                "turkey",
                "rabbit",
                "steak",
                "leanbeef",
            ] and (not 10 <= p <= 32 or c > 4 or f > 30):
                continue
            if key in ["oil", "oliveoil", "peanutoil", "fryoil", "sesameoil", "palmoil", "mustardoil"] and (
                f < 85 or k < 750
            ):
                continue
            if key in [
                "garlic",
                "carrot",
                "onion",
                "onions",
                "spinach",
                "tomato",
                "tomatoes",
                "beansprouts",
                "shiitake",
                "leek",
                "cucumber",
                "lemon",
                "lime",
                "potato",
                "celery",
                "cabbage",
                "mushrooms",
                "sweetpepper",
                "peppers",
                "redonion",
                "greenbeans",
                "ginger",
                "cilantro",
                "parsley",
                "basil",
                "chili",
                "springonion",
            ] and (k > 165 or f > 2 or k < 5):
                continue
            if key in ["sugar", "brownsugar"] and c < 90:
                continue
            if key in ["stock", "broth", "beefbroth", "fishbroth", "vegetablebroth", "dashi"] and k > 25:
                continue
            if key == "eggwhite" and not (9 <= p <= 13 and k < 70):
                continue
            if key == "eggyolk" and not (13 <= p <= 20 and 240 < k < 390):
                continue
            if key in ["spring", "springonion"] and k > 55:
                continue
            if key in ["salt", "coarsesalt"] and k > 2:
                continue
            if (
                key in ["milk", "vinegar", "soy", "soysauce", "wine", "whitewine", "redwine", "fishsauce"]
                and k > 140
            ):
                continue
            if key == "butter" and f < 75:
                continue
            if key in (
                "milk",
                "wine",
                "whitewine",
                "redwine",
                "vinegar",
                "fishsauce",
                "soy",
                "soysauce",
                "beer",
                "orangejuice",
                "applejuice",
                "stock",
                "broth",
                "coconutmilk",
                "beefbroth",
                "fishbroth",
                "vegetablebroth",
                "dashi",
            ):
                unit = "ml"
            if key in ("oil", "fryoil", "peanutoil", "oliveoil", "sesameoil", "palmoil", "mustardoil"):
                unit = "ml" if f <= 95 else "g"
            if not brand and not offers[code] and len(code) < 12 and not key in ["spring", "springonion"]:
                continue
            obj = {
                "code": code,
                "name": name,
                "brand": brand[:65],
                "unit": unit,
                "kcal": round(k, 2),
                "protein": round(p, 3),
                "carbs": round(c, 3),
                "fat": round(f, 3),
            }
            rows[key].append(obj)
            keys.add(code)
    stores = {}
    with gzip.open(base / "data/extraits/2026-12-17/enseignes.tsv.gz", "rt") as stream:
        for line in stream:
            fields = line.strip().split("\t")
            if fields[0] in keys:
                stores[fields[0]] = fields[1]
    for key in rows:
        for a in rows[key]:
            a.update(stores=stores.get(a["code"], ""), offers=offers[a["code"]])
    return rows


def norm(v):
    return unicodedata.normalize("NFKD", v.lower().replace("œ", "oe")).encode("ascii", "ignore").decode()


# Masse comestible indicative d'une pièce. Les œufs et les fruits restent dénombrables.
grams = {
    "onion": 100,
    "onions": 100,
    "redonion": 100,
    "carrot": 90,
    "lemon": 60,
    "lime": 45,
    "tomato": 120,
    "tomatoes": 120,
    "potato": 150,
    "egg": 50,
    "eggs": 50,
    "eggyolk": 17,
    "eggwhite": 33,
    "garlic": 4,
    "chili": 8,
    "chillies": 8,
    "greenchili": 8,
    "greenchilli": 8,
    "sweetpepper": 150,
    "peppers": 150,
    "shallot": 25,
    "shallots": 25,
    "spring": 15,
    "springonion": 15,
    "celery": 40,
    "cucumber": 250,
    "leek": 150,
    "gerkins": 10,
    "gherkins": 10,
    "aubergine": 250,
    "plantain": 180,
    "avocado": 130,
    "orange": 140,
    "olives": 4,
    "apricots": 8,
    "flatbread": 70,
    "tortillas": 40,
    "buns": 70,
    "bread": 250,
    "stockcube": 10,
    "bouillon": 10,
    "maggi": 4,
    "cabbage": 800,
    "fennel": 200,
    "peppercorns": 0.06,
    "bay": 0.2,
    "bayleaf": 0.2,
    "cloves": 0.15,
    "star": 1,
    "cinnamon": 3,
    "cardamom": 0.2,
    "chestnuts": 10,
    "corn": 100,
    "tilapia": 180,
    "trout": 150,
    "veal": 150,
    "chicken": 320,
    "plums": 50,
    "lemongrass": 12,
    "greenbanana": 120,
    "guajillo": 5,
    "preservedlemon": 60,
    "juniper": 0.15,
    "allspice": 0.2,
    "cucumbers": 70,
    "roti": 75,
    "hotpepper": 6,
    "candlenuts": 3,
    "scotchbonnet": 8,
    "ancho": 10,
    "jujube": 12,
    "kaffir": 0.4,
}
spoon = {
    "tomatopaste": 16,
    "flour": 8,
    "starch": 9,
    "peanutbutter": 16,
    "gochujang": 18,
    "sugar": 12,
    "brownsugar": 12,
    "rice": 12,
    "cumin": 6,
    "coriander": 6,
    "turmeric": 7,
    "paprika": 7,
    "currypowder": 6,
    "curry": 6,
    "mustard": 15,
    "pepper": 6,
    "salt": 18,
    "coarsesalt": 18,
    "garlicpowder": 9,
    "sesame": 9,
    "oregano": 3,
    "thyme": 3,
    "ginger": 6,
    "gingerpowder": 6,
    "cashew": 10,
}
oil = {"oil", "oliveoil", "peanutoil", "fryoil", "sesameoil", "palmoil", "mustardoil"}
fluids = oil | {
    "soy",
    "soysauce",
    "mirin",
    "wine",
    "whitewine",
    "redwine",
    "fishsauce",
    "vinegar",
    "sake",
    "worcestershire",
    "milk",
    "coconutmilk",
    "applejuice",
    "orangejuice",
    "stock",
    "broth",
    "beer",
    "beefbroth",
    "fishbroth",
    "vegetablebroth",
    "dashi",
}


def rule(i, v):
    key = i["id"]
    label, q, u = v
    n = norm(label)
    if n.startswith(("huile d’olive", "huile dolive")):
        key = "oliveoil"
    if key == "rice":
        if "rond" in n:
            key = "roundrice"
        elif "basmati" in n:
            key = "basmati"
        elif "arborio" in n:
            key = "arborio"
        elif "rouge" in n:
            key = "redrice"
    if key == "chicken" and "blanc" in n:
        key = "breast"
    if key == "chicken" and "cuisse" in n:
        key = "thigh"
    if key == "beef" and "hache" in n:
        key = "beefmince"
    if key == "beef" and any(x in n for x in ("jarret", "flanchet", "avec os", "epaule")):
        key = "brisket"
    if key == "pork" and "hache" in n:
        key = "porkmince"
    if key == "pork" and "travers" in n:
        key = "ribs"
    if key == "lamb" and "hache" in n:
        key = "lambmince"
    if key == "lamb" and "seche" in n:
        key = "driedlamb"
    if key == "pepper" and "poivron" in n:
        key = "sweetpepper"
    if key == "onion" and "rouge" in n:
        key = "redonion"
    if key == "mushrooms" and "shiitak" in n:
        key = "shiitake"
    if key == "mushrooms" and "cepe" in n:
        key = "cepes"
    if key == "coconut" and "lait" in n:
        key = "coconutmilk"
    if key == "coriander" and u in ["g", "sprig"]:
        key = "cilantro"
    if key == "beans" and "verts" in n:
        key = "greenbeans"
    if key == "greens" and "epinard" in n:
        key = "spinach"
    if key == "fish" and "thon" in n:
        key = "tuna"
    if key == "fish" and "tilapia" in n:
        key = "tilapia"
    if key == "fish" and "perche" in n:
        key = "perch"
    if key == "tuna" and "conserve" in n:
        key = "cannedtuna"
    if key in ["stock", "broth"] and ("poisson" in n or "boeuf" in n or "agneau" in n):
        key = "otherbroth"
    if key == "oil" and "friture" in n:
        key = "fryoil"
    if key == "eggyolk" and "pasteurise" in n:
        key = "pasteurizedyolk"
    if key == "otherbroth":
        if "boeuf" in n:
            key = "beefbroth"
        elif "poisson" in n:
            key = "fishbroth"
        elif "legume" in n:
            key = "vegetablebroth"
    if key == "taro" and "pomme de terre" in n:
        key = "potato"
    if key == "goraka" and "tamarin" in n:
        key = "tamarind"
    if key == "prahok" and "sauce de poisson" in n:
        key = "fishsauce"
    if key == "samat" and "coriandre" in n:
        key = "cilantro"
    if key == "fat" and "ghee" in n:
        key = "ghee"
    if key == "methi":
        key = "fenugreek"
    if key == "dende":
        key = "palmoil"
    if key == "lemonzest":
        key = "lemon"
    if key == "orangezest":
        key = "orange"
    if not q:
        return [key, None, "taste"]
    est = ""
    amount = q
    if u in ["kg", "l"]:
        amount *= 1000
    elif u == "piece" or u == "clove":
        amount = grams.get(key, 0) * q
        est = "piece"
    elif u in ["tsp", "tbsp"]:
        amount = q * (15 if key in fluids else spoon.get(key, 8)) / (3 if u == "tsp" else 1)
        est = "spoon"
    elif u in ["slice", "pinch", "sprig"]:
        amount = q * {"slice": 30, "pinch": 0.1, "sprig": 2}[u]
        est = "piece"
    if key in ("rice", "roundrice", "basmati") and "cuit" in n:
        amount /= 2.7
        est = "dry"
    if key in ["fryoil", "oil"] and (amount >= 300 or "friture" in n):
        est = "frying"
    return [key, round(amount, 4) or None, est]


def network(s):
    n = norm(s)
    for token, label in [
        ("leclerc", "E.Leclerc"),
        ("carrefour", "Carrefour"),
        ("intermarche", "Intermarché"),
        ("auchan", "Auchan"),
        ("monoprix", "Monoprix"),
        ("lidl", "Lidl"),
        ("franprix", "Franprix"),
        ("aldi", "Aldi"),
        ("biocoop", "Biocoop"),
        ("super u", "U"),
        ("hyper u", "U"),
        ("u express", "U"),
        ("casino", "Casino"),
    ]:
        if token in n:
            return label
    return s


DRY_PASTA = {"penne", "spaghetti", "orzo", "linguine", "macaroni", "rigatoni", "pastina",
             "fettuccine", "shells", "couscous", "farina"}


def plausible(p, k):
    if k in DRY_PASTA and not (290 <= p["kcal"] <= 405 and p["carbs"] >= 55):
        return False
    if k in {"cookedpeas", "cookedwhite", "blackbeans"} and not (55 <= p["kcal"] <= 195):
        return False
    if k in {"lemonjuice", "limejuice"} and p["kcal"] > 55:
        return False
    if k in {"broccoli", "zucchini", "asparagus", "iceberg", "rocket", "romaine", "cherrytomato",
             "redbell", "apple", "strawberries", "blueberries", "peach", "raspberries", "grapes",
             "portobello", "snappeas", "brussels", "cannedtomato", "crushedtomato"} and p["kcal"] > 95:
        return False
    if k in {"almonds", "walnuts", "pecans", "sunflower"} and p["kcal"] < 480:
        return False
    if k == "tofu" and not (p["protein"] >= 7 and p["kcal"] < 240):
        return False
    n = norm(p["name"])
    b = norm(p["brand"])
    if k in ["egg", "eggs"] and not (120 <= p["kcal"] <= 170 and 11 <= p["protein"] <= 15):
        return False
    if k in ["breast", "thigh", "chicken"] and (
        any(
            v in b
            for v in ("fleury michon", "herta", "madrange", "aoste", "finesse", "isla delice", "flechard")
        )
        or "blanc de poulet" in n
        and (p["carbs"] > 0.8 or p["protein"] < 20 or any(0 < (a["pack"] or 0) < 180 for a in p["offers"]))
    ):
        return False
    if k in ["beef", "steak", "meat"] and n in ("pur boeuf", "boeuf", "steak", "steak pur boeuf"):
        return False
    if k in ["stock", "broth", "beefbroth", "fishbroth", "vegetablebroth", "dashi"] and any(
        (a["u"] == "g" or (a["pack"] or 500) < 240) for a in p["offers"]
    ):
        return False
    if k in ["sardines", "salmon", "tuna", "prawns", "fish", "whitefish", "cod", "trout"] and p["fat"] > 18:
        return False
    if (
        k
        in [
            "spinach",
            "carrot",
            "beansprouts",
            "shiitake",
            "leek",
            "tomato",
            "tomatoes",
            "cucumber",
            "lemon",
            "lime",
            "celery",
            "cabbage",
            "mushrooms",
            "sweetpepper",
            "peppers",
            "greenbeans",
        ]
        and p["kcal"] > 70
    ):
        return False
    if k == "shiitake" and p["kcal"] > 64:
        return False
    if k in ["salt", "coarsesalt"] and p["kcal"] != 0:
        return False
    if k in ["garlic", "onion", "onions", "redonion"] and p["kcal"] < 15:
        return False
    if k not in ("salt", "coarsesalt") and p["kcal"] < 1:
        return False
    if k in ("preservedlemon", "spring", "springonion") and p["kcal"] > 90:
        return False
    return not (
        k in ("thyme", "pepper", "coriander", "cloves", "turmeric", "cumin", "paprika", "peppercorns")
        and p["kcal"] < 110
    )


def adapt(p, k, out):
    """Associer uniquement des prix par conditionnement dont l’unité est interprétable."""
    code = p["code"]
    if code in out["products"]:
        return
    row = {key: p[key] for key in ["name", "brand", "unit", "kcal", "protein", "carbs", "fat", "stores"]}
    if k not in fluids and row["unit"] == "ml":
        row["unit"] = "g"
    prices = []
    for a in sorted(p["offers"], key=lambda t: (t["date"], t["id"]), reverse=True):
        if not a["city"] or not a["shop"] or a["price"] <= 0:
            continue
        shop = str(a["location_id"])
        pack = a["pack"] if a["u"] == row["unit"] else None
        if k in oil and row["unit"] == "g" and a["u"] == "ml" and a["pack"]:
            pack = round(a["pack"] * 0.92)
        if k in ["egg", "eggs"]:
            z = re.search(
                r"\b(\d{1,2})\s*(?:pc|oeuf|unite)", norm(a["label"] or "") + " " + norm(p["name"])
            )
            if not z:
                z = re.search(r"\bx\s*(\d{1,2})\b", norm(p["name"]))
            if not z or int(z[1]) not in (2, 4, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30):
                continue
            pack = int(z[1]) * 50
            a["label"] = str(int(z[1])) + " œufs"
        if a["label"] and "egoutt" in norm(a["label"]):
            net = re.search(r"egoutte[ :]+(\d+)\s*g", norm(a["label"]))
            if net:
                pack = int(net[1])
        if not pack or not 1 <= pack <= 15000 or a["price"] < 0.1:
            continue
        if (
            k
            in [
                "beef",
                "steak",
                "beefmince",
                "pork",
                "lamb",
                "breast",
                "thigh",
                "chicken",
                "prawns",
                "fish",
                "salmon",
                "eggs",
                "egg",
            ]
            and a["price"] * 1000 / pack < 2
        ):
            continue
        if a["price"] * 1000 / pack > 500 and k not in (
            "saffron",
            "vanilla",
            "cinnamon",
            "nutmeg",
            "star",
            "cardamom",
            "cloves",
            "bayleaf",
            "bay",
        ):
            continue
        out["shops"][shop] = [network(a["shop"]), a["city"], a["zip"] or "", a["shop"]]
        prices.append([shop, a["price"], pack, a["date"], a["id"], a["label"] or ""])
    if prices:
        row["offers"] = prices
    out["products"][code] = row


def forkue_rule(ingredient, mapping):
    """Les quantités métriques couvrent la recette entière, avant division par portions."""
    label, value, unit = ingredient
    key, rate = mapping[label + "|" + unit]
    if unit == "toTaste":
        return [key, None, "taste"]
    if key == "oil" and unit == "ml" and value >= 300:
        return [key, value, "frying"]
    if unit in ("g", "ml"):
        return [key, value, ""]
    kind = "spoon" if unit in ("tbsp", "tsp") else "piece"
    return [key, round(value * rate, 4), kind]


def attach_equivalents(db, offers, out):
    """Références revues individuellement, y compris les achats sur consentement."""
    rules = json.loads(Path(__file__).with_name("equivalences.json").read_text(encoding="utf-8"))
    by_code = {rule["code"]: rule for rule in rules.values() if "code" in rule}
    stores = {}
    with gzip.open(base / "data/extraits/2026-12-17/enseignes.tsv.gz", "rt") as stream:
        for line in stream:
            code, _, names = line.strip().partition("\t")
            if code in by_code:
                stores[code] = names
    for key, rule in rules.items():
        code = rule.get("code")
        if not code:
            continue
        row = db.execute(
            "SELECT name, unit, kcal, protein, carbs, fat FROM products WHERE code=? AND france=1",
            (code,),
        ).fetchone()
        if not row or rule["check"] not in search_key(row[0]):
            raise ValueError(f"{key} — contrôler la référence {code} dans le nouvel extrait")
        product = dict(code=code, name=rule["name"], brand=rule["brand"], unit=row[1],
                       kcal=round(row[2], 2), protein=round(row[3], 3),
                       carbs=round(row[4], 3), fat=round(row[5], 3),
                       stores=stores.get(code, ""), offers=offers[code])
        adapt(product, key, out)
        # Le choix d’un substitut ou le partage d’un bocal restent contextuels.
        if not rule.get("ask") and not rule.get("with"):
            out["matches"][key] = list(dict.fromkeys([code, *out["matches"].get(key, [])]))
    out["equivalents"] = {
        key: {k: v for k, v in rule.items() if k not in ("name", "brand", "check")}
        for key, rule in rules.items()
    }


def build(source, prices, *, data=None):
    """Les ingrédients restent dans l'ordre des fiches françaises adaptées."""
    if data is None:
        data = json.loads((static / "recettes.json").read_text(encoding="utf-8"))
    mapping = json.loads(Path(__file__).with_name("forkue_ingredients.json").read_text(encoding="utf-8"))
    verify(source, data)
    originals = {r["slug"]: r for r in source["recipes"]}
    offers = price_index(prices)
    with closing(sqlite3.connect(f"file:{RECENT_DATABASE}?mode=ro", uri=True)) as db:
        raw = candidates(db, offers)
    out = {"recipes": {}, "matches": {}, "products": {}, "shops": {}}
    for r in data:
        if r.get("source") == "forkue":
            out["recipes"][r["id"]] = [forkue_rule(item, mapping) for item in r["ingredients"]]
            continue
        original = originals[r["id"]]
        items = [i for i in original["ingredients"] if i["id"] != OMITTED.get(r["id"])]
        out["recipes"][r["id"]] = [rule(i, v) for i, v in zip(items, r["ingredients"], strict=True)]
    need = collections.Counter(k for rows in out["recipes"].values() for k, _, _ in rows)
    for key in need:
        if key == "water":
            continue
        group = [p for p in raw.get(key, []) if plausible(p, key)]
        group.sort(
            key=lambda p: (
                not bool(p["stores"]),
                not bool(p["brand"]),
                len(p["name"]) > 50,
                len(p["brand"]) > 38,
                len(p["name"]),
                p["code"],
            )
        )
        codes = []
        covered = set()
        for p in group:
            code = p["code"]
            shops = tuple(sorted(network(n) for n in p["stores"].split(",") if n.strip()))
            if (
                len(codes) >= 5
                and not p["offers"]
                and (not shops or set(shops) <= covered or len(covered) > 20)
            ):
                continue
            if not p["brand"] and not p["offers"] and not p["stores"] and len(codes) > 1:
                continue
            adapt(p, key, out)
            codes.append(code)
            covered.update(shops)
        if codes:
            out["matches"][key] = codes
    with closing(sqlite3.connect(f"file:{RECENT_DATABASE}?mode=ro", uri=True)) as db:
        attach_equivalents(db, offers, out)
    with gzip.open(base / "data/extraits/2026-12-17/photos.tsv.gz", "rt") as stream:
        for line in stream:
            code, path = line.strip().split("\t")[:2]
            if code in out["products"] and re.fullmatch(
                r"[0-9/]+/front(?:_[a-z]{2,3})?\.\d+\.(?:200|400)\.jpg", path
            ):
                out["products"][code]["photo"] = path
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("recipes", type=Path, help="Export complet UniTools JSON 2.0.0")
    parser.add_argument("prices", type=Path, help="Export Open Prices au format Parquet")
    parser.add_argument("--output", type=Path, default=static / "panier.json")
    args = parser.parse_args()
    source = json.loads(args.recipes.read_text(encoding="utf-8"))
    data = build(source, args.prices)
    args.output.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )
    print(f"{len(data['products'])} produits et {len(data['shops'])} magasins dans {args.output}")


if __name__ == "__main__":
    main()
