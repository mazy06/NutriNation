"""Reconstitue l'inventaire des libellés de vente et des marques du catalogue."""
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
sys.path.insert(0, str(ROOT))
from nutrination.catalog import connect, DATABASE
from nutrination.snapshot import RECENT_DATABASE
from nutrination.stores import load_stores


def key(text):
    text = " ".join(text.lower().replace("’", "'").split())
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))


def labels(value):
    """Un même libellé répété sur la fiche ne compte qu'une fois."""
    result = {}
    for part in re.split("[,;]", value or ""):
        part = " ".join(part.split())
        if part:
            result.setdefault(key(part), part)
    return result


def summarize(databases, stores):
    # Le monde 2017 contient le sous-ensemble France. Ne jamais les additionner.
    groups = [defaultdict(lambda: [Counter(), 0, 0, 0]) for _ in range(2)]
    coverage = {}
    for year, path in databases.items():
        coverage[year] = [0, 0, 0]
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
    return dict(stores=tables[0], brands=tables[1], coverage=coverage)


def generate():
    data = summarize({"2017": DATABASE, "2026": RECENT_DATABASE}, load_stores())
    print(data["coverage"], len(data["stores"]), len(data["brands"]), flush=True)
    js = (ROOT / "nutrination/static/retailers.js").read_text(encoding="utf-8")
    js += "\n" + (ICI / "inventaire.js").read_text(encoding="utf-8")
    # Les libellés du fichier source ne sont jamais interprétés comme du balisage ou du code.
    values = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    template = (ICI / "page.html").read_text(encoding="utf-8")
    signature = base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
    page = template.replace("%%SHA%%", signature).replace("%%SCRIPT%%", js).replace("%%DATA%%", values)
    target = ROOT / "docs" / "inventaire.html"
    target.write_text(page, encoding="utf-8")


if __name__ == "__main__":
    generate()
