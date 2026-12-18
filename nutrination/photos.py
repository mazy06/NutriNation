"""Index des façades Open Food Facts. Les extractions ne téléchargent aucune image."""

import csv
import gzip
import json
import re
import sqlite3
import tempfile
from collections import Counter
from contextlib import closing
from hashlib import sha256
from http.client import HTTPException, HTTPSConnection
from pathlib import Path
from threading import BoundedSemaphore, Lock

from .catalog import DATABASE, ROOT, SOURCE, connect, records
from .snapshot import RECENT, RECENT_DATABASE

EXTRACTS = ROOT / "data" / "extraits"
FILES = {"2017": EXTRACTS / "2017" / "photos.tsv.gz",
         "2026": EXTRACTS / RECENT / "photos.tsv.gz"}
INDEX = ROOT / ".cache" / "photos.sqlite3"
CACHE = ROOT / ".cache" / "photos"
MAX_BYTES = 512_000
MAX_FILES = 128
SLOTS = BoundedSemaphore(3)
WRITER = Lock()
FRONT = re.compile(r"([0-9]{1,14}(?:/[0-9]{1,14}){0,3})/front(?:_[a-z]{2,3})?\.[0-9]{1,12}\.(?:200|400)\.jpg")


def matches(code, path):
    image = FRONT.fullmatch(path)
    return bool(image and re.fullmatch(r"[0-9]{1,32}", code)
                and image[1].replace("/", "").lstrip("0") == code.lstrip("0"))


def source_rows(source, year):
    """Retrouve les liens de la même édition, avec les codes d’origine en texte."""
    opener = gzip.open if year == "2026" else open
    with opener(source, "rt", encoding="utf-8-sig", newline="") as stream:
        rows = csv.reader(stream, delimiter="\t", quoting=csv.QUOTE_NONE if year == "2026" else csv.QUOTE_MINIMAL)
        header = next(rows)
        country, small, full = [header.index(c) for c in ("countries_tags", "image_small_url", "image_url")]
        for row in records(rows, header, Counter()):
            if year == "2026" and "en:france" not in row[country].split(","):
                continue
            url = row[small] or row[full]
            if url:
                yield row[0], url


def extract_links(rows, database, target):
    """Isole les chemins, sans modifier les colonnes utilisées pour les analyses."""
    with closing(connect(database)) as db:
        eligible = {r[0] for r in db.execute("SELECT code FROM products")}
    count = 0
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        out = Path(tmp) / target.name
        with out.open("wb") as stream, gzip.GzipFile(filename="", fileobj=stream, mode="wb", mtime=0) as archive:
            for code, url in rows:
                if code not in eligible:
                    continue
                path = url.removeprefix("https://images.openfoodfacts.org/images/products/")
                path = path.removeprefix("http://fr.openfoodfacts.org/images/products/")
                if not matches(code, path):
                    continue
                archive.write(f"{code}\t{path}\n".encode("ascii"))
                eligible.remove(code)
                count += 1
        if not count:
            raise ValueError("Aucune photo de produit correspondante.")
        out.replace(target)
    return count


def prepare_index(files=FILES, target=INDEX):
    """Un index indépendant des calculs et des instantanés nutritionnels."""
    sources = {year: file for year, file in files.items() if file.is_file()}
    if not sources:
        return None
    signature = json.dumps({y: [f.stat().st_size, f.stat().st_mtime_ns] for y, f in sources.items()})
    if target.exists():
        with closing(connect(target)) as db:
            if db.execute("SELECT version FROM metadata").fetchone()[0] == signature:
                return target
    target.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        out = Path(tmp) / "index.sqlite3"
        with closing(sqlite3.connect(out)) as db:
            db.execute("CREATE TABLE metadata (version TEXT)")
            db.execute("INSERT INTO metadata VALUES (?)", (signature,))
            db.execute("CREATE TABLE photos (year TEXT, code TEXT, path TEXT, PRIMARY KEY(year, code)) WITHOUT ROWID")
            for year, file in sources.items():
                with gzip.open(file, "rt", encoding="ascii") as rows:
                    db.executemany("INSERT INTO photos VALUES (?, ?, ?)",
                                   ((year, *line.rstrip().split("\t")) for line in rows))
            db.commit()
        out.replace(target)
    return target


def fetch(path):
    """Une seule image sur l’hôte prévu, sans redirection ni envoi du journal."""
    with closing(HTTPSConnection("images.openfoodfacts.org", timeout=12)) as remote:
        remote.request("GET", "/images/products/" + path,
                       headers={"User-Agent": "NutriNation/1.0 (https://github.com/mazy06/NutriNation)"})
        with remote.getresponse() as response:
            if response.status != 200 or response.headers.get_content_type() != "image/jpeg":
                return None
            data = response.read(MAX_BYTES + 1)
            if data.startswith(b"\xff\xd8\xff") and len(data) <= MAX_BYTES:
                return data


def write_cache(cache, dest, image):
    with WRITER:
        cache.mkdir(parents=True, exist_ok=True)
        existing = sorted(cache.glob("*.jpg"), key=lambda f: f.stat().st_mtime_ns)
        for file in existing[:max(0, len(existing) - MAX_FILES + 1)]:
            if re.fullmatch(r"[0-9a-f]{64}\.jpg", file.name):
                file.unlink(missing_ok=True)
        with tempfile.TemporaryDirectory(dir=cache) as tmp:
            out = Path(tmp) / "image.jpg"
            out.write_bytes(image)
            out.replace(dest)


def thumbnail(index, year, code, cache=CACHE):
    if not index:
        return None
    try:
        with closing(connect(index)) as db:
            row = db.execute("SELECT path FROM photos WHERE year=? AND code=?", (year, code)).fetchone()
        if not row or not matches(code, row[0]):
            return None
        path = row[0]
        dest = cache / (sha256(path.encode("ascii")).hexdigest() + ".jpg")
        if dest.exists():
            return dest.read_bytes()
        with SLOTS:
            if dest.exists():
                return dest.read_bytes()
            data = fetch(path)
            if data:
                write_cache(cache, dest, data)
            return data
    except (OSError, sqlite3.Error, HTTPException):
        return None


if __name__ == "__main__":
    for year, source, db in [("2017", SOURCE, DATABASE),
                             ("2026", ROOT / "data" / "sources" / RECENT / "products.tsv.gz", RECENT_DATABASE)]:
        print(year, extract_links(source_rows(source, year), db, FILES[year]), "liens de photos")
    prepare_index()
