import csv
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from nutrination.catalog import FIELDS, build, connect, ensure_catalog, search
from nutrination.server import products


def product(code="00123", **values):
    row = dict(code=code, product_name="Crème d’avoine", brands="Graine",
               countries_tags="en:belgium,en:france", quantity="250 ml",
               pnns_groups_2="Milk and yogurt", nutrition_grade_fr="b",
               energy_100g="418.4", proteins_100g="5", carbohydrates_100g="20", fat_100g="0")
    row.update(values)
    return [row[field] for field in FIELDS]


class CatalogTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.source = Path(tmp.name) / "raw.csv"
        self.path = Path(tmp.name) / "catalogue.sqlite3"

    def write(self, *rows, fields=FIELDS):
        with self.source.open("w", newline="", encoding="utf-8-sig") as file:
            writer = csv.writer(file, delimiter="\t")
            writer.writerow(fields)
            writer.writerows(rows)

    def test_energy_zero_and_leading_zeroes(self):
        self.write(product(), product("000", energy_100g="0", proteins_100g="0",
                                      carbohydrates_100g="0"), product("8", energy_100g="2100"))
        stats = build(self.source, self.path)
        self.assertEqual(stats["products"], 3)
        with closing(connect(self.path)) as db:
            first, = search(db, "00123")
            self.assertEqual(first["code"], "00123")
            self.assertAlmostEqual(first["kcal"], 100)
            self.assertEqual(first["unit"], "ml")
            self.assertEqual(first["grade"], "B")
            self.assertEqual(search(db, "000")[0]["kcal"], 0)

    def test_boundaries_and_errors(self):
        self.write(product("1", proteins_100g="100", carbohydrates_100g="0", energy_100g="1674"),
                   product("2", proteins_100g=""), product("3", fat_100g="-1"),
                   product("4", energy_100g="inf"), product("5", energy_100g="nan"),
                   product("6", fat_100g="pas un nombre"), product("7", fat_100g="80"),
                   product("8", energy_100g="0"), product("9", proteins_100g="101"),
                   product("10", product_name="  "), product("11", energy_100g="4000"))
        stats = build(self.source, self.path)
        self.assertEqual((stats["products"], stats["missing"], stats["invalid"],
                          stats["inconsistent"], stats["identity"]), (1, 2, 5, 2, 1))

    def test_first_valid_per_code_and_filter(self):
        self.write(product(proteins_100g=""), product(), product(product_name="Doublon"),
                   product("456", countries_tags="en:franceville", quantity="100 g"))
        stats = build(self.source, self.path)
        self.assertEqual(stats["duplicate"], 1)
        self.assertEqual(stats["france"], 1)
        with closing(connect(self.path)) as db:
            self.assertEqual(len(search(db, 'creme avoine')), 2)
            self.assertEqual(len(search(db, 'GRAI', True)), 1)
            self.assertEqual(search(db, 'Doublon'), [])
            self.assertEqual(search(db, '" (  * '), [])
            self.assertEqual(search(db, 'creme', offset=1)[0]["code"], "456")

    def test_gps_split_is_repaired_only_with_matching_tail(self):
        fields = (*FIELDS[:2], "first_packaging_code_geo", *FIELDS[2:])
        row = product()
        self.write(row[:2]+["43.4,0.2"], [""]+row[2:], ["A"], row[:2]+["43.4,0.2"],
                   ["456", "Autre", "", *row[2:]], fields=fields)
        stats = build(self.source, self.path)
        self.assertEqual((stats["rows"], stats["joined"], stats["malformed"], stats["products"]),
                         (5, 1, 2, 2))

    def test_cache_and_failure_preserve_previous_catalogue(self):
        self.write(product())
        first = ensure_catalog(self.source, self.path)
        before = self.path.stat().st_mtime_ns
        self.assertEqual(first, ensure_catalog(self.source, self.path))
        self.assertEqual(before, self.path.stat().st_mtime_ns)
        for text, reason in [("version https://git-lfs.github.com/spec/v1\n", "Git LFS"),
                             ("code\tproduct_name\n", "Colonnes")]:
            self.source.write_text(text, encoding="utf-8")
            with self.assertRaisesRegex(ValueError, reason):
                build(self.source, self.path)
        self.write(product(product_name=""))
        with self.assertRaisesRegex(ValueError, "Aucune"):
            build(self.source, self.path)
        with closing(connect(self.path)) as db:
            self.assertEqual(search(db, "avoine")[0]["code"], "00123")

    def test_search_paging_and_french_spelling(self):
        self.write(*(product(f"{i:04}", product_name="Œufs bio") for i in range(25)))
        build(self.source, self.path)
        with closing(connect(self.path)) as db:
            page = products(db, {"q":["oeufs"]})
            end = products(db, {"q":["œufs"], "offset":["20"]})
            self.assertEqual(len(page["items"]), 20)
            self.assertTrue(page["more"])
            self.assertFalse(end["more"])
            self.assertEqual(len({p["code"] for p in page["items"] + end["items"]}), 25)
            for params in [{"q":["x"*101]}, {"q":["test"],"offset":["-1"]}]:
                with self.assertRaises(ValueError):
                    products(db, params)
