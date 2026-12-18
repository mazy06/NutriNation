"""Contrôles des fichiers auxiliaires, indépendants du réseau et des archives."""
import gzip
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from inventaire.generer import labels, summarize
from nutrination.photos import extract_links, matches, prepare_index, thumbnail
from nutrination.stores import load_stores


class AuxiliaryDataTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        self.db = self.tmp / "products.sqlite3"
        with closing(sqlite3.connect(self.db)) as db:
            db.execute("CREATE TABLE products(code TEXT, brand TEXT, france INT)")
            db.executemany("INSERT INTO products VALUES (?,?,?)", [
                ("00123", "Café, CAFE", 1), ("456", "Café;Délices", 0), ("007", "", 0)])
            db.commit()

    def archive(self, name, data):
        file = self.tmp / name
        file.write_bytes(gzip.compress(data.encode()))
        return file

    def test_links_are_scoped_to_the_front_of_the_same_product(self):
        path = "000/123/front_fr.1.200.jpg"
        self.assertTrue(matches("00123", path))
        for bad in ["../" + path, path + "?q=12", "000/124/front_fr.1.200.jpg",
                    "123/ingredients_fr.1.200.jpg", "https://example.net/" + path]:
            self.assertFalse(matches("00123", bad))
        target = self.tmp / "photos.gz"
        rows = [("456", "https://example.net/456/front.1.200.jpg"),
                ("999", "https://images.openfoodfacts.org/images/products/999/front.1.200.jpg"),
                ("00123", "https://images.openfoodfacts.org/images/products/" + path)]
        self.assertEqual(extract_links(rows, self.db, target), 1)
        self.assertEqual(gzip.decompress(target.read_bytes()).decode(), "00123\t" + path + "\n")

    @patch("nutrination.photos.MAX_FILES", 1)
    @patch("nutrination.photos.fetch", side_effect=[b"old", b"new", TimeoutError()])
    def test_editions_cache_and_offline(self, fetch):
        files = {"2017": self.archive("old.gz", "00123\t123/front.1.200.jpg\n"),
                 "2026": self.archive("new.gz", "00123\t123/front_fr.3.400.jpg\n456\t456/front.1.200.jpg\n")}
        index = prepare_index(files, self.tmp / "index.sqlite3")
        cache = self.tmp / "images"
        self.assertIsNone(thumbnail(index, "2017", "456", cache))
        self.assertIsNone(thumbnail(None, "2026", "456", cache))
        self.assertEqual(thumbnail(index, "2017", "00123", cache), b"old")
        self.assertEqual(thumbnail(index, "2017", "00123", cache), b"old")
        self.assertEqual(thumbnail(index, "2026", "00123", cache), b"new")
        self.assertIsNone(thumbnail(index, "2026", "456", cache))
        self.assertEqual(fetch.call_count, 3)
        self.assertEqual(len(list(cache.glob("*.jpg"))), 1)

    def test_distinct_labels_and_denominators(self):
        stores = load_stores({"2017": self.archive("a.gz", "00123\tLidl, LIDL\n"),
                              "2026": self.archive("b.gz", "00123\tPicard\n")})
        self.assertEqual(stores["2017", "00123"], "Lidl, LIDL")
        self.assertEqual(stores["2026", "00123"], "Picard")
        self.assertEqual(labels(" L’épi ; L'EPI, "), {"l'epi": "L’épi"})
        data = summarize({"2017": self.db}, stores)
        self.assertEqual(data["stores"], [["Lidl", 1, 1, 0]])
        self.assertEqual(data["brands"], [["Café", 2, 1, 0], ["Délices", 1, 0, 0]])
        self.assertEqual(data["coverage"]["2017"], [3, 1, 2])
