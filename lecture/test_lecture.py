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

    def test_tableaux_et_reperes(self):
        """Les intitulés, valeurs et en-têtes restent accessibles dans les deux vues."""
        def grille(table):
            return [[cellule.get_text().strip() for cellule in ligne.select("th, td")]
                    for ligne in table.select("tr")]

        styles = set()
        for nom in ETUDES:
            with self.subTest(etude=nom):
                nb = nbformat.read(RACINE / f"projet_2_{nom}.ipynb", 4)
                page = BeautifulSoup((self.sortie / f"{nom}.html").read_text(encoding="utf-8"),
                                     "html.parser")
                tables = [BeautifulSoup(o.data["text/html"], "html.parser")
                          for c in nb.cells for o in c.get("outputs", [])
                          if "text/html" in o.get("data", {})]
                self.assertEqual([grille(t.table) for t in tables],
                                 [grille(t) for t in page.select(".output table")])
                for i, t in enumerate(tables, 1):
                    self.assertEqual(t.table["aria-labelledby"], f"tableau-{i}")
                    style = t.select_one("style.nn-style").get_text()
                    styles.add(style)
                    self.assertEqual(page.head.style.get_text().count(style), 1)
                self.assertEqual(len(page.select(".nn-guide table")),
                                 sum('class="nn-tableau nn-guide"' in c.source
                                     for c in nb.cells if c.cell_type == "markdown"))
                for t in page.select("table"):
                    self.assertEqual(len(page.find_all(id=t["aria-labelledby"])), 1)
                    self.assertEqual(t.parent["aria-labelledby"], t["aria-labelledby"])
                    self.assertEqual(len(t.select("thead th[scope=col]")), len(t.select("thead th")))
                    self.assertEqual(len(t.select("tbody th[scope=row]")), len(t.select("tbody tr")))
        self.assertEqual(len(styles), 1)

    def test_notebooks_et_sorties(self):
        for nom in ETUDES:
            with self.subTest(etude=nom):
                src = RACINE / f"projet_2_{nom}.ipynb"
                nb = nbformat.read(src, 4)
                page = BeautifulSoup((self.sortie / f"{nom}.html").read_text(encoding="utf-8"),
                                     "html.parser")
                self.assertFalse(page.select("[download], .download, #i-download"))
                self.assertNotIn("data:application/x-ipynb", str(page))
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
                self.assertEqual(len(page.select("nav a[data-study]")), len(ETUDES))
                self.assertEqual(page.select_one("nav .journal")["href"], "http://127.0.0.1:8765/")
                for el in page.select("a[data-study]"):
                    self.assertTrue((self.sortie / el["href"]).is_file())
                for el in page.select("[aria-controls]"):
                    self.assertIsNotNone(page.find(id=el["aria-controls"]))
                for el in page.select(".show-code"):
                    self.assertIsNotNone(page.find(id="code-"+el["data-target"]))


if __name__ == "__main__":
    unittest.main()
