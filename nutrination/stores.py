"""Conserver les enseignes déclarées dans l’export, séparément des marques et des apports."""
import csv
import gzip
import re
import tempfile
from collections import Counter
from contextlib import closing
from pathlib import Path

from .catalog import DATABASE, ROOT, SOURCE, clean_text, connect, records
from .snapshot import RECENT, RECENT_DATABASE

EXTRACTS = ROOT / "data" / "extraits"
STORES = {"2017": EXTRACTS / "2017" / "enseignes.tsv.gz",
          "2026": EXTRACTS / RECENT / "enseignes.tsv.gz"}


# Des enseignes homonymes utilisent des identités différentes selon le pays.
# Les codes-barres et les marques ne suffisent pas pour trancher.
COUNTRIES = {
    "coop": {"en:switzerland": "Coop Suisse", "en:italy": "Coop Italia"},
    "woolworths": {"en:australia": "Woolworths Australie et Nouvelle-Zélande", "en:new-zealand": "Woolworths Australie et Nouvelle-Zélande",
                   "en:south-africa": "Woolworths Afrique du Sud"},
    "metro": {"en:canada": "Metro Canada"},
    "iga": {"en:canada": "IGA Canada", "en:australia": "IGA Australie"},
}


def qualify(stores, countries):
    """Préciser l’enseigne si un seul réseau est compatible avec les pays déclarés."""
    def resolve(label):
        options = COUNTRIES.get(label.strip().casefold())
        if options:
            possible = {options[tag] for tag in countries.split(",") if tag in options}
            if len(possible) == 1:
                return possible.pop()
        return label
    return re.sub(r"[^,;]+", lambda m: resolve(m.group()), stores)


def store_rows(source, year):
    if year == "2017":
        with source.open("rt", encoding="utf-8-sig", newline="") as stream:
            rows = csv.reader(stream, delimiter="\t")
            header = next(rows)
            country, store = header.index("countries_tags"), header.index("stores")
            for row in records(rows, header, Counter()):
                if row[store]:
                    yield row[0], row[store], row[country]
        return
    with gzip.open(source, "rb") as stream:
        header = stream.readline().decode("utf-8-sig").strip().split("\t")
        country, store = header.index("countries_tags"), header.index("stores")
        for line in stream:
            # L’export récent ne contient pas de retours à la ligne internes.
            if b"en:france" not in line:
                continue
            row = line.split(b"\t", max(country, store) + 1)
            if row[store] and b"en:france" in row[country].split(b","):
                yield row[0].decode(), row[store].decode(), row[country].decode()


def extract_stores(source, year, database, target):
    with closing(connect(database)) as db:
        eligible = {r[0] for r in db.execute("SELECT code FROM products")}
    count = 0
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        out = Path(tmp) / target.name
        with out.open("wb") as stream, gzip.GzipFile(filename="", fileobj=stream, mode="wb", mtime=0) as archive:
            for code, stores, countries in store_rows(source, year):
                if code not in eligible:
                    continue
                names = clean_text(stores)
                if names:
                    # Conserver l’intitulé brut, y compris si un pays précise le réseau.
                    suffix = "\t" + countries if qualify(names, countries) != names else ""
                    archive.write(f"{code}\t{names}{suffix}\n".encode())
                    eligible.remove(code)
                    count += 1
        if not count:
            raise ValueError("Aucune enseigne dans cet extrait.")
        out.replace(target)
    return count


def load_stores(files=STORES):
    """Les codes des différentes éditions ne doivent pas se recouvrir."""
    index = {}
    for year, source in files.items():
        if source.is_file():
            with gzip.open(source, "rt", encoding="utf-8") as rows:
                for line in rows:
                    code, name, *other = line.rstrip().split("\t")
                    index[year, code] = qualify(name, other[0]) if other else name
    return index


if __name__ == "__main__":
    for year, source, db in [("2017", SOURCE, DATABASE),
                             ("2026", ROOT / "data" / "sources" / RECENT / "products.tsv.gz", RECENT_DATABASE)]:
        print(year, extract_stores(source, year, db, STORES[year]), "références avec enseigne")
