"""Contrôle des exports HTML sans noyau Python ni téléchargement de données."""

import base64
from pathlib import Path
import tempfile
import unittest

from bs4 import BeautifulSoup
import nbformat

from generer import ETUDES, RACINE, generer


class TestLecture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        dossier = tempfile.TemporaryDirectory()
        cls.addClassCleanup(dossier.cleanup)
        cls.sortie = Path(dossier.name)
        generer(cls.sortie)

    def test_notebooks_et_sorties(self):
        for nom in ETUDES:
            with self.subTest(etude=nom):
                src = RACINE / f"projet_2_{nom}.ipynb"
                nb = nbformat.read(src, 4)
                page = BeautifulSoup((self.sortie / f"{nom}.html").read_text(encoding="utf-8"),
                                     "html.parser")
                lien = page.select_one("a.download")
                self.assertEqual(lien["download"], src.name)
                self.assertEqual(base64.b64decode(lien["href"].split(",", 1)[1]), src.read_bytes())
                cellules = [c for c in nb.cells if c.cell_type == "code"]
                self.assertEqual([el.get_text() for el in page.select(".input code")],
                                 [c.source for c in cellules])
                images = [o.data["image/png"] for c in cellules for o in c.outputs
                          if "image/png" in o.get("data", {})]
                self.assertEqual([base64.b64decode(el["src"].split(",", 1)[1])
                                  for el in page.select(".output img")],
                                 [base64.b64decode(png) for png in images])
                figures = page.select(".output img + button.zoom")
                self.assertEqual(len(figures), len(images))
                for i, bouton in enumerate(figures, 1):
                    self.assertEqual(bouton.find_previous_sibling()["id"], f"figure-{i}")
                    self.assertEqual(bouton["aria-label"], f"Agrandir la figure {i}")
                    self.assertEqual(bouton["aria-controls"], "visionneuse")
                self.assertEqual(len(page.select(".output table")),
                                 sum("text/html" in o.get("data", {}) for c in cellules for o in c.outputs))
                self.assertEqual(len(page.select(".prose")), len(nb.cells)-len(cellules))
                self.assertEqual(len(page.select("h1")), 1)
                self.assertNotIn("NutriNation", page.h1.get_text())
                self.assertEqual(len(page.select("nav a")), len(ETUDES))
                for el in page.select("a[data-study]"):
                    self.assertTrue((self.sortie / el["href"]).is_file())
                for el in page.select("[aria-controls]"):
                    self.assertIsNotNone(page.find(id=el["aria-controls"]))
                for el in page.select(".show-code"):
                    self.assertIsNotNone(page.find(id="code-"+el["data-target"]))


if __name__ == "__main__":
    unittest.main()
