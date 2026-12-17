"""Contrôles des éditions sans dépendance aux archives téléchargées."""

import gzip
import json
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from nutrination.catalog import connect
from nutrination.server import selection
from nutrination.snapshot import FIELDS, RECENT, extract, prepare_recent, sha256


def ligne(code, **modifications):
    fiche = dict(code=code, product_name="Flocons d’avoine", brands="Exemple",
                 countries_tags="en:france,en:belgium", quantity="100 g",
                 nutriscore_grade="a", energy_100g="418.4", proteins_100g="5",
                 carbohydrates_100g="20", fat_100g="0")
    fiche["energy-kcal_100g"] = "100"
    fiche.update(modifications)
    return "\t".join(fiche.get(champ, "") for champ in FIELDS)


class TestEditions(unittest.TestCase):
    def setUp(self):
        dossier = tempfile.TemporaryDirectory()
        self.addCleanup(dossier.cleanup)
        base = Path(dossier.name)
        self.source = base / "source.gz"
        self.cible = base / "edition"
        self.extrait = self.cible / "france.tsv.gz"
        self.base = base / "catalogue.sqlite3"

    def ecrire(self, *lignes):
        with gzip.open(self.source, "wt", encoding="utf-8-sig") as fichier:
            fichier.write("\t".join(FIELDS) + "\n")
            for contenu in lignes:
                fichier.write(contenu + "\n")

    def exemple(self):
        self.ecrire(ligne("00123"), ligne("00124", data_quality_errors_tags="en:anomaly"),
                    ligne("00125", **{"energy-kcal_100g": "350"}),
                    ligne("00126", countries_tags="en:franceville"),
                    ligne("00127", proteins_100g=""), ligne("00123", brands="Doublon"),
                    *(ligne(str(n)) for n in range(1000, 1200)))
        return extract(self.source, self.cible, RECENT)

    def test_selection_et_alertes(self):
        info = self.exemple()
        self.assertEqual((info["total"], info["france"]), (206, 205))
        self.assertEqual(info["source_sha256"], sha256(self.source))
        _, stats = prepare_recent(self.extrait, self.base)
        self.assertEqual((stats["products"], stats["missing"], stats["duplicate"]), (203, 1, 1))
        with closing(connect(self.base)) as db:
            for code, alerte in [("00123", False), ("00124", True), ("00125", True)]:
                fiche, = selection(db, {"q": [code]}, "2026")["items"]
                self.assertEqual((fiche["code"], fiche["edition"], fiche["grade"]), (code, "2026", "A"))
                self.assertAlmostEqual(fiche["kcal"], 100)
                self.assertEqual(fiche["check"], alerte)
            self.assertFalse(selection(db, {"q": ["00126"]}, "2026")["items"])

    def test_edition_figee_et_empreinte(self):
        info = self.exemple()
        with self.assertRaises(FileExistsError):
            extract(self.source, self.cible, RECENT)
        self.assertEqual(sha256(self.extrait), info["extract_sha256"])
        manifeste = self.cible / "manifest.json"
        for champ, valeur in [("date_export", "2017-04-21"), ("extract_sha256", "0" * 64)]:
            manifeste.write_text(json.dumps({**info, champ: valeur}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "empreinte"):
                prepare_recent(self.extrait, self.base)
            self.assertFalse(self.base.exists())

    def test_export_incomplet_non_publie(self):
        self.ecrire(ligne("123"), "fiche\ttronquée")
        with self.assertRaisesRegex(ValueError, "Ligne 3"):
            extract(self.source, self.cible, RECENT)
        self.assertFalse(self.cible.exists())
