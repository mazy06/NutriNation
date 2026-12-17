"""Extraction reproductible d'un instantané Open Food Facts tabulé et compressé."""

import argparse
import gzip
import hashlib
import json
import tempfile
from collections import Counter
from datetime import date
from pathlib import Path

from .catalog import ROOT, ensure_catalog

RECENT = "2026-12-17"
EXTRACT = ROOT / "data" / "extraits" / RECENT / "france.tsv.gz"
RECENT_DATABASE = ROOT / ".cache" / ("catalogue-" + RECENT + ".sqlite3")
URL = "https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz"
FIELDS = (
    "code", "product_name", "brands", "countries_tags", "quantity", "pnns_groups_2",
    "nutriscore_grade", "energy_100g", "proteins_100g", "carbohydrates_100g", "fat_100g",
    "energy-kj_100g", "energy-kcal_100g", "sugars_100g", "saturated-fat_100g",
    "fiber_100g", "salt_100g", "created_t", "last_modified_t", "data_quality_errors_tags",
)


def sha256(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(2**20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def extract(source, output, vintage, url=URL):
    """Lit en flux et conserve uniquement les champs du périmètre français."""
    date.fromisoformat(vintage)
    output = Path(output)
    if output.exists():
        raise FileExistsError(f"Instantané déjà présent : {output}")
    output.parent.mkdir(parents=True, exist_ok=True)
    stats = Counter()
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        target = Path(tmp) / "france.tsv.gz"
        with gzip.open(source, "rb") as raw, target.open("wb") as file, gzip.GzipFile(
            filename="", fileobj=file, mode="wb", compresslevel=5, mtime=0
        ) as out:
            header = raw.readline().decode("utf-8-sig").rstrip("\r\n").split("\t")
            if len(header) != len(set(header)) or set(FIELDS) - set(header):
                raise ValueError("En-tête incompatible avec les champs attendus.")
            positions = [header.index(c) for c in FIELDS]
            country = header.index("countries_tags")
            out.write(("\t".join(FIELDS) + "\n").encode())
            for line_number, line in enumerate(raw, 2):
                # Cet export OFF remplace les tabulations et retours internes.
                # Toute exception à cette structure bloque la publication.
                row = line.rstrip(b"\r\n").split(b"\t")
                if len(row) != len(header):
                    raise ValueError(f"Ligne {line_number} : {len(row)} champs au lieu de {len(header)}")
                stats["total"] += 1
                if b"en:france" not in row[country].strip(b'"').lower().split(b","):
                    continue
                stats["france"] += 1
                values = [row[i] for i in positions]
                out.write(b"\t".join(values) + b"\n")
        if not stats["france"]:
            raise ValueError("Aucune référence avec le tag France.")
        manifest = {
            "date_export": vintage, "url": url, "source_bytes": Path(source).stat().st_size,
            "source_sha256": sha256(source), "columns": len(header), **stats,
            "extract_columns": len(FIELDS), "extract_sha256": sha256(target),
            "filter": "en:france dans countries_tags", "licence": "ODbL 1.0",
            "attribution": "Open Food Facts et ses contributeurs",
        }
        directory = Path(tmp) / "ready"
        directory.mkdir()
        target.rename(directory / target.name)
        (directory / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False)+"\n",
                                                encoding="utf-8")
        directory.rename(output)
    return manifest


def prepare_recent(source=EXTRACT, target=RECENT_DATABASE):
    """Vérifie la provenance et isole l’index de l’édition récente."""
    if not source.exists() or source.stat().st_size < 500:
        raise FileNotFoundError("Récupérez l’extrait avec git lfs pull --include='data/extraits/**'")
    info = json.loads(source.with_name("manifest.json").read_text(encoding="utf-8"))
    if info["date_export"] != RECENT or sha256(source) != info["extract_sha256"]:
        raise ValueError("Édition ou empreinte de l’extrait France incorrecte.")
    counts = ensure_catalog(source, target)
    if counts["rows"] != info["france"] or counts["products"] != counts["france"]:
        raise ValueError("L’index ne correspond pas au périmètre de l’extrait.")
    return info, counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("date", help="Date de publication de l’export, AAAA-MM-JJ")
    args = parser.parse_args()
    date.fromisoformat(args.date)
    source = ROOT / "data" / "sources" / args.date / "products.tsv.gz"
    output = ROOT / "data" / "extraits" / args.date
    print(json.dumps(extract(source, output, args.date), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
