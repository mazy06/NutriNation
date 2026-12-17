"""Construit, vérifie et interroge le catalogue local sans modifier l'export source."""

import csv
import gzip
import json
import math
import re
import sqlite3
import tempfile
from collections import Counter
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "openfoodfacts.csv"
DATABASE = ROOT / ".cache" / "catalogue.sqlite3"
VERSION = 2
NUTRIENTS = ("energy_100g", "proteins_100g", "carbohydrates_100g", "fat_100g")
FIELDS = ("code", "product_name", "brands", "countries_tags", "quantity",
          "pnns_groups_2", "nutrition_grade_fr", *NUTRIENTS)
MISSING = {"", "na", "n/a", "nan", "null", "unknown"}
VOLUME = re.compile(r"\d\s*(?:ml|cl|dl|l|litres?|liters?)\b", re.I)


def clean_text(value):
    value = " ".join(value.split())
    return "" if value.casefold() in MISSING else value


def records(reader, header, counts):
    """Répare uniquement la coupure de la colonne GPS observée dans cette archive."""
    width = len(header)
    geo = header.index("first_packaging_code_geo") if "first_packaging_code_geo" in header else -1
    pending = None
    for row in reader:
        counts["rows"] += 1
        if pending is not None:
            if len(row) == width - geo and row[0] == "":
                row = pending + row[1:]
                counts["joined"] += 1
            else:
                counts["malformed"] += 1
            pending = None
        if len(row) == width:
            yield row
        elif (geo >= 0 and len(row) == geo + 1 and row[0].isdigit()
              and re.fullmatch(r"-?\d+\.\d+,-?\d+\.\d+", row[-1])):
            pending = row
        else:
            counts["malformed"] += 1
    if pending is not None:
        counts["malformed"] += 1


def normalize(row, counts):
    """Une seule raison de rejet par fiche. Les zéros déclarés sont valides."""
    code, name, brand, countries, quantity, group, grade, *raw = map(clean_text, row)
    if not code.isascii() or not code.isdecimal() or not name:
        counts["identity"] += 1
        return None
    if not all(raw):
        counts["missing"] += 1
        return None
    try:
        kj, protein, carbs, fat = (float(value.replace(",", ".")) for value in raw)
    except ValueError:
        counts["invalid"] += 1
        return None
    # Valeurs par 100 g ou 100 ml. Tolérance d'arrondi de 1 g sur la somme.
    if not (0 <= kj <= 3766 and all(0 <= n <= 100 for n in (protein, carbs, fat))):
        counts["invalid"] += 1
        return None
    if math.fsum((protein, carbs, fat)) > 101 or (kj == 0 and protein + carbs + fat > 1):
        counts["inconsistent"] += 1
        return None
    france = int("en:france" in countries.lower().split(","))
    grade = grade.upper() if grade.lower() in set("abcde") else None
    # L'export ne précise pas systématiquement la base. L'interface permet
    # de la rectifier d'après l'étiquette, sans faire de conversion de densité.
    volume = VOLUME.search(quantity) and not re.search(r"\d\s*(?:kg|g)\b", quantity, re.I)
    unit = "ml" if volume and group.lower() not in {"vegetables", "legumes", "fruits"} else "g"
    return (code, name, brand, france, group or None, grade, unit, kj / 4.184, protein, carbs, fat)


def ingest(db, source):
    counts = Counter(dict.fromkeys(("rows", "joined", "malformed", "identity", "missing",
                                    "invalid", "inconsistent", "duplicate", "products", "france"), 0))
    db.executescript("""
        CREATE TABLE products (
            code TEXT PRIMARY KEY, name TEXT NOT NULL, brand TEXT NOT NULL,
            france INTEGER NOT NULL, category TEXT, grade TEXT, unit TEXT NOT NULL,
            kcal REAL NOT NULL, protein REAL NOT NULL, carbs REAL NOT NULL, fat REAL NOT NULL
        );
        CREATE TABLE metadata (data TEXT NOT NULL);
    """)
    recent = source.suffix == ".gz"
    opener = gzip.open if recent else open
    if recent:
        db.execute("""CREATE TABLE audit (
            code TEXT PRIMARY KEY, quantity TEXT, modified INTEGER, created INTEGER,
            kcal_label REAL, error_tags INTEGER, sugars REAL, salt REAL
        )""")
    with opener(source, "rt", encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, delimiter="\t", quoting=csv.QUOTE_NONE if recent else csv.QUOTE_MINIMAL)
        header = next(reader, [])
        if header and header[0].startswith("version https://git-lfs.github.com/"):
            raise ValueError("Pointeur Git LFS détecté. Lancez git lfs pull --include=openfoodfacts.csv")
        if recent:
            # La lettre reste celle de sa propre édition. Ne pas comparer les notes entre années.
            header = ["nutrition_grade_fr" if h == "nutriscore_grade" else h for h in header]
            extra = ["quantity", "last_modified_t", "created_t", "energy-kcal_100g",
                     "data_quality_errors_tags", "sugars_100g", "salt_100g"]
            audit_index = [header.index(field) for field in extra]
        missing = set(FIELDS) - set(header)
        if missing:
            raise ValueError("Colonnes manquantes dans l’export tabulé : " + ", ".join(sorted(missing)))
        indexes = [header.index(field) for field in FIELDS]
        counts["columns"] = len(header)
        for row in records(reader, header, counts):
            product = normalize((row[i] for i in indexes), counts)
            if product is None:
                continue
            cursor = db.execute("""
                INSERT INTO products VALUES (?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT(code) DO NOTHING
            """, product)
            if cursor.rowcount:
                if recent:
                    quantity, modified, created, label, tags, sugars, salt = (row[i] for i in audit_index)
                    db.execute("INSERT INTO audit VALUES (?,?,?,?,?,?,?,?)", (
                        product[0], quantity, modified or None, created or None, label or None,
                        int(bool(clean_text(tags))), sugars or None, salt or None,
                    ))
                counts["products"] += 1
                counts["france"] += product[3]
            else:
                counts["duplicate"] += 1
    if not counts["products"]:
        raise ValueError("Aucune fiche exploitable. Catalogue précédent conservé.")
    db.executescript("""
        CREATE VIRTUAL TABLE search USING fts5(name, brand, code, content='products',
            content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
        INSERT INTO search(search) VALUES ('rebuild');
    """)
    return dict(counts)


def build(source=SOURCE, target=DATABASE):
    """Publication atomique. Un échec ne remplace jamais un catalogue utilisable."""
    source, target = Path(source), Path(target)
    if source.resolve() == target.resolve():
        raise ValueError("La base et la source doivent être distinctes.")
    stat = source.stat()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        path = Path(tmp) / "new.sqlite3"
        with closing(sqlite3.connect(path)) as db, db:
            stats = ingest(db, source)
            meta = {"version": VERSION, "size": stat.st_size, "mtime": stat.st_mtime_ns, "stats": stats}
            db.execute("INSERT INTO metadata VALUES (?)", (json.dumps(meta),))
        path.replace(target)
    return stats


def connect(path=DATABASE):
    db = sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    return db


def ensure_catalog(source=SOURCE, target=DATABASE):
    stat = Path(source).stat()
    if Path(target).exists():
        with closing(connect(target)) as db:
            meta = json.loads(db.execute("SELECT data FROM metadata").fetchone()[0])
        if (meta["version"], meta["size"], meta["mtime"]) == (VERSION, stat.st_size, stat.st_mtime_ns):
            return meta["stats"]
    return build(source, target)


def search(db, query, france=False, limit=20, offset=0):
    """Recherche préfixée par mot. Aucune syntaxe FTS fournie par le navigateur."""
    words = re.findall(r"[^\W_]+", query, flags=re.UNICODE)[:10]
    if not words:
        return []

    def term(word):
        plain = word.lower().replace("œ", "oe")
        alt = plain.replace("oe", "œ")
        return f'("{plain}"* OR "{alt}"*)' if alt != plain else f'"{plain}"*'

    match = " AND ".join(map(term, words))
    rows = db.execute("""
        SELECT p.* FROM search JOIN products p ON p.rowid = search.rowid
        WHERE search MATCH ? AND (? = 0 OR p.france = 1)
        ORDER BY p.code = ? DESC, p.name = ? COLLATE NOCASE DESC,
                 p.france DESC, bm25(search, 6, 2, 1), p.code
        LIMIT ? OFFSET ?
    """, (match, int(france), query, query, limit, offset))
    return [dict(row) for row in rows]
