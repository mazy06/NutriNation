"""Reconstitue l'inventaire des enseignes et des marques du catalogue."""
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path
import base64
import hashlib
import json
import re
import sys
import unicodedata

ICI = Path(__file__).resolve().parent
ROOT = ICI.parent
STATIC = ROOT / "nutrination" / "static"
sys.path.insert(0, str(ROOT))
from nutrination.catalog import connect, DATABASE
from nutrination.snapshot import RECENT_DATABASE
from nutrination.stores import load_stores


def key(text):
    text = " ".join(text.lower().replace("’", "'").split())
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))


def sign_key(text):
    """Même normalisation que signKey dans retailers.js, réservée aux noms vérifiés."""
    return re.sub(r"[\s.'\-_/?!\\]", "", key(text).replace("œ", "oe"))


def labels(value):
    """Un même libellé répété sur la fiche ne compte qu'une fois."""
    result = {}
    for part in re.split("[,;]", value or ""):
        part = " ".join(part.split())
        if part:
            result.setdefault(key(part), part)
    return result


REGISTRY = json.loads((STATIC / "retailers.json").read_text(encoding="utf-8"))
SIGNS = {}
MULTIPLE = {sign_key(k): v for k, v in REGISTRY["multiple"].items()}
for entry in REGISTRY["stores"]:
    for alias in [entry["name"], *entry.get("aliases", []), *entry.get("outlets", [])]:
        if SIGNS.setdefault(sign_key(alias), entry) != entry:
            raise ValueError(f"Alias contradictoire : {alias}")
for entry in REGISTRY["stores"]:
    if "group" in entry and SIGNS[sign_key(entry["group"])]["file"] != entry["file"]:
        raise ValueError(f"Logo incohérent pour le réseau {entry['group']}")


def store_groups(parts):
    """Garder les formulations d’origine et un seul identifiant par réseau et par fiche."""
    groups = {}
    for label in parts.values():
        for variant in MULTIPLE.get(sign_key(label), [label]):
            sign = SIGNS.get(sign_key(variant))
            name = sign.get("group", sign["name"]) if sign else variant
            group = groups.setdefault(key(name), (name, set(), bool(sign and sign.get("file"))))
            group[1].add(label)
    return groups


BRAND_SPACING = re.compile(r"[ .’'‐‑–-]")


def brand_key(text):
    """Regrouper uniquement des graphies, sans attribuer une marque à un groupe."""
    normalized = key(text).replace("œ", "oe")
    compact = BRAND_SPACING.sub("", normalized)
    if len(compact) >= 5 and compact.isalpha():
        return compact
    return normalized


def summarize(databases, stores):
    # Le monde 2017 contient le sous-ensemble France. Ne jamais les additionner.
    groups = [defaultdict(lambda: [Counter(), 0, 0, 0]) for _ in range(2)]
    coverage, with_logo = {}, {}
    variants = defaultdict(set)
    raw_stores = set()
    brand_variants = defaultdict(dict)
    for year, path in databases.items():
        coverage[year] = [0, 0, 0]
        with_logo[year] = 0
        recent = year == "2026"
        with closing(connect(path)) as db:
            for code, brand, france in db.execute("SELECT code,brand,france FROM products"):
                coverage[year][0] += 1
                for pos, raw in enumerate((stores.get((year, code)), brand)):
                    if not raw:
                        continue
                    parts = labels(raw)
                    if parts:
                        coverage[year][pos+1] += 1
                    if pos == 0:
                        raw_stores.update(parts)
                        matches = store_groups(parts)
                        with_logo[year] += any(known for _, _, known in matches.values())
                        for k, (_, sources, _) in matches.items():
                            variants[k].update(sources)
                        parts = {k: match[0] for k, match in matches.items()}
                    else:
                        distinct = {}
                        for spelling, label in parts.items():
                            code_brand = brand_key(label)
                            brand_variants[code_brand].setdefault(spelling, label)
                            distinct.setdefault(code_brand, label)
                        parts = distinct
                    for k, label in parts.items():
                        row = groups[pos][k]
                        row[0][label] += 1
                        if recent:
                            row[3] += 1
                        else:
                            row[1] += 1
                            row[2] += int(france)
    tables = []
    for group in groups:
        rows = [[names.most_common(1)[0][0], *counts] for names, *counts in group.values()]
        rows.sort(key=lambda r: (-r[3], -r[2], -r[1], key(r[0])))
        tables.append(rows)
    sources = {row[0]: sorted(variants[key(row[0])], key=lambda s: (key(s), s))
               for row in tables[0] if variants[key(row[0])] != {row[0]}}
    brand_sources = {}
    for name, *_ in tables[1]:
        spellings = brand_variants[brand_key(name)]
        if len(spellings) > 1:
            spellings[key(name)] = name
            brand_sources[name] = sorted(spellings.values(), key=key)
    return dict(stores=tables[0], brands=tables[1], coverage=coverage, withLogo=with_logo,
                variants=sources, brandVariants=brand_sources, rawStores=len(raw_stores))


def embedded_logos():
    """Conserver un inventaire autonome sans aucune requête réseau."""
    kinds = {"png":"png", "ico":"x-icon", "svg":"svg+xml", "webp":"webp", "jpeg":"jpeg"}
    logos = {}
    for file in sorted({s["file"] for s in REGISTRY["stores"] if "file" in s}):
        if not re.fullmatch(r"[a-z0-9]+\.[a-z]+", file):
            raise ValueError(f"Nom de fichier de logo invalide : {file}")
        mime = kinds[file.split(".")[-1]]
        blob = (STATIC / "enseignes" / file).read_bytes()
        logos[file] = f"data:image/{mime};base64," + base64.b64encode(blob).decode()
    return logos


def generate():
    data = summarize({"2017": DATABASE, "2026": RECENT_DATABASE}, load_stores())
    data["logos"] = embedded_logos()
    print(data["coverage"], data["withLogo"], data["rawStores"], len(data["stores"]), len(data["brands"]))
    missing = [row for row in data["stores"] if not SIGNS.get(sign_key(row[0]), {}).get("file")]
    print("Sans logo", len(missing), sum(r[3]>0 for r in missing), missing[:10])
    js = (STATIC / "retailers.js").read_text(encoding="utf-8")
    # Le même registre alimente le journal en ligne et le fichier autonome.
    import_line = 'import registry from "./retailers.json" with {type:"json"};'
    if not js.startswith(import_line):
        raise ValueError("Import du répertoire d’enseignes introuvable")
    js = js.replace(import_line, "const registry = " + json.dumps(REGISTRY, ensure_ascii=False) + ";", 1)
    js += "\n" + (ICI / "inventaire.js").read_text(encoding="utf-8")
    values = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    template = (ICI / "page.html").read_text(encoding="utf-8")
    signature = base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
    page = template.replace("%%SHA%%", signature).replace("%%SCRIPT%%", js).replace("%%DATA%%", values)
    target = ROOT / "docs" / "inventaire.html"
    target.write_text(page, encoding="utf-8")


if __name__ == "__main__":
    generate()
