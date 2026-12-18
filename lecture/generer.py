"""Construit les deux vues des études à partir des notebooks locaux, sans les exécuter."""

import argparse
import base64
import hashlib
from html import escape
import os
from pathlib import Path
import re
from string import Template
from urllib.parse import quote

from bs4 import BeautifulSoup
import nbformat
from nbconvert import HTMLExporter
from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import PythonLexer

ICI = Path(__file__).resolve().parent
RACINE = ICI.parent
ETUDES = {
    "nettoyage": "Nettoyage 2017", "analyse": "Analyse 2017",
    "nettoyage_2026": "Nettoyage 2026", "analyse_2026": "Analyse 2026",
    "comparaison": "Comparaison",
}


def icone(nom):
    return f'<svg class="icon" aria-hidden="true"><use href="#i-{nom}"/></svg>'


def entree(cellule, numero):
    """Met en couleur le code exact, y compris les entrées masquées dans Jupyter."""
    source = cellule.source
    rendu = highlight(source, PythonLexer(stripnl=False, ensurenl=False),
                      HtmlFormatter(nowrap=True, lineseparator="\n"))
    if not source.endswith("\n"):
        rendu = rendu.removesuffix("\n")
    if BeautifulSoup(f"<pre>{rendu}</pre>", "html.parser").pre.get_text() != source:
        raise ValueError(f"Code altéré à l’affichage dans la cellule {numero}")
    rendu = "\n".join(f'<span class="line">{ligne}</span>' for ligne in rendu.split("\n"))
    lignes = len(source.splitlines())
    execution = cellule.execution_count if cellule.execution_count is not None else " "
    return f'''<div class="input" id="code-{numero}" data-cell="{numero}">
<div class="cell-tools">
<button class="fold" type="button" aria-expanded="true" aria-controls="source-{numero}">
{icone("down")}<span class="prompt">Entrée [{execution}]</span>
<span class="lines">{lignes} ligne{"s" if lignes != 1 else ""}</span></button>
<button type="button" class="copy" aria-label="Copier le code de la cellule {numero}">
{icone("copy")}<span>Copier</span></button></div>
<pre id="source-{numero}" tabindex="0" aria-label="Code Python, cellule {numero}"><code>{rendu}</code></pre>
</div>'''


def entete_etude(soupe, nom):
    """Sépare le titre de la publication, la rubrique et le titre de l’article."""
    titre = soupe.select_one(".jp-RenderedMarkdown h1")
    texte_titre = titre.get_text(strip=True).removeprefix("NutriNation · ")
    titre.string = texte_titre.replace("ont-ils", "ont‑ils")
    rubrique = soupe.new_tag("div", attrs={"class":"rubrique"})
    rubrique.string = {
        "nettoyage":"Nettoyage des données   ·   2017", "analyse":"Analyse exploratoire   ·   2017",
        "nettoyage_2026":"Nettoyage des données   ·   2026", "analyse_2026":"Analyse exploratoire   ·   2026",
        "comparaison":"Étude comparative   ·   2017–2026",
    }[nom]
    titre.insert_before(rubrique)
    contexte = titre.find_next_sibling("p")
    contexte["class"] = ["metadata"]
    if nom == "comparaison":
        contexte.string = "Open Food Facts · France · Avril 2017 et 17 décembre 2026"
    elif nom == "nettoyage":
        contexte.string = "Open Food Facts · Archive de 2017 · Monde et France"
    elif nom == "analyse":
        contexte.string = "Open Food Facts · France · Fiches modifiées entre 2012 et 2017"
    else:
        contexte.strong.decompose()
        contexte.br.decompose()
    resume = titre.find_next_sibling("blockquote")
    rubrique = soupe.new_tag("div", attrs={"class":"abstract-title"})
    rubrique.string = {"nettoyage":"Résultat du nettoyage", "analyse":"Question de recherche"}.get(nom, "Résumé")
    if nom in {"nettoyage","analyse"}:
        resume.strong.decompose()
    else:
        for gras in resume.select("strong"):
            gras.unwrap()
    resume.insert(0, rubrique)
    for h in soupe.select(".jp-RenderedMarkdown h2, .jp-RenderedMarkdown h3"):
        numero, separateur, texte = h.get_text(strip=True).partition(" · ")
        if separateur and re.fullmatch(r"[0-9.]+", numero):
            marque = soupe.new_tag("span", attrs={"class":"section-number"})
            marque.string = numero
            h.clear()
            h.extend([marque, " " + texte])


def preparer(soupe, dossier):
    for lien in soupe.select(".anchor-link"):
        lien.decompose()
    for lien in soupe.select("a[href]"):
        url = lien["href"]
        if url.startswith("projet_2_") and url.endswith(".ipynb"):
            nom = url[9:-6]
            if nom not in ETUDES:
                raise ValueError(f"Étude inconnue {nom}")
            lien["href"] = nom + ".html"
            lien["data-study"] = ""
        elif url.startswith("nutrination/"):
            lien["href"] = quote(os.path.relpath(RACINE / url, dossier))
    # Un nombre et son unité restent ensemble, y compris dans les colonnes étroites.
    for texte in soupe.select(".jp-RenderedMarkdown"):
        for fragment in texte.find_all(string=True):
            if fragment.find_parent(["pre", "code"]) is None:
                valeur = re.sub(r"(?<=\d) (?=(?:kcal|kJ|g|kg|ml|mg|Mo|Go)\b|%)", "\xA0", str(fragment))
                if valeur != fragment:
                    fragment.replace_with(valeur)
    for zone in soupe.select(".nn-zone"):
        zone["class"].append("scroll")
    for guide in soupe.select(".nn-guide"):
        # La mise en forme locale sert au lecteur Markdown de Jupyter.
        # Le lecteur HTML peut réutiliser celle des tableaux de résultats.
        for element in [guide, *guide.select("[style]")]:
            element.attrs.pop("style", None)
        colonnes = [col.get_text(strip=True) for col in guide.select("thead th")]
        for ligne in guide.select("tbody tr"):
            for cellule, colonne in zip(ligne.select("td"), colonnes[1:], strict=True):
                cellule["data-colonne"] = colonne
    for table in soupe.select("table"):
        if not table.find_parent(class_="nn-zone"):
            table.wrap(soupe.new_tag("div", attrs={"class":"scroll", "tabindex":"0", "role":"region",
                       "aria-label":"Tableau, défilement horizontal possible"}))
    for i, image in enumerate(soupe.select(".jp-RenderedImage img"), 1):
        texte = image.find_next(lambda t: t.name=="p" and t.get_text(" ", strip=True).startswith("Figure "))
        image["alt"] = texte.get_text(" ", strip=True) if texte else f"Figure {i}"
        if not image["src"].startswith("data:image/png;base64,"):
            raise ValueError("Illustration externe inattendue.")
        # Réserver la place des graphiques avant leur décodage pour stabiliser le défilement.
        entete = base64.b64decode(image["src"].split(",",1)[1][:32])
        image["width"] = int.from_bytes(entete[16:20], "big")
        image["height"] = int.from_bytes(entete[20:24], "big")
        image["id"] = f"figure-{i}"
        bouton = soupe.new_tag("button", attrs={
            "type": "button", "class": "zoom", "aria-haspopup": "dialog",
            "aria-label": f"Agrandir la figure {i}", "aria-controls": "visionneuse",
        })
        bouton.append(BeautifulSoup(icone("zoom"), "html.parser"))
        bouton.append("Agrandir")
        image.insert_after(bouton)


def contenu(livre, soupe):
    blocs, choix = [], []
    section = "Préparation et affichage"
    titres = soupe.select(".jp-RenderedMarkdown h2[id]")
    sommaire = "".join(f'<a href="#{escape(t["id"])}">{escape(t.get_text(" ",strip=True))}</a>'
                       for t in titres)
    for position, (cellule, html) in enumerate(zip(livre.cells, soupe.select(".jp-Cell"), strict=True)):
        if cellule.cell_type == "markdown":
            texte = html.select_one(".jp-RenderedMarkdown")
            blocs.append(f'<div class="prose">{texte.decode_contents().strip()}</div>')
            for titre in texte.select("h2, h3"):
                section = re.sub(r"^[0-9.]+\s+(?:·\s*)?", "", titre.get_text(" ", strip=True))
            if position == 0:
                blocs.append('<details id="plan"><summary>Sommaire de l’étude</summary>'
                             + sommaire + '</details>')
        elif cellule.cell_type == "code":
            numero = len(choix)+1
            choix.append(f'<option value="{numero}">[{numero}] {escape(section)}</option>')
            sorties = "".join(el.decode_contents().strip() for el in html.select(".jp-OutputArea-output"))
            resultat = ""
            if sorties:
                resultat = f'''<div class="output" id="resultat-{numero}">
<div class="out-label">Sortie [{cellule.execution_count}]</div>
{sorties}
<button type="button" class="show-code" data-target="{numero}"
aria-label="Voir le code de la cellule {numero}">{icone("code")}Voir le code [{numero}]</button></div>'''
            blocs.append(f'<div class="cell">{entree(cellule, numero)}{resultat}</div>')
        else:
            raise ValueError(f"Cellule non prise en charge à la position {position}")
    return "".join(blocs), choix


def generer(dossier):
    dossier.mkdir(parents=True, exist_ok=True)
    modele = Template((ICI / "page.html").read_text(encoding="utf-8"))
    style = (ICI / "lecture.css").read_text(encoding="utf-8")
    script = (ICI / "lecture.js").read_text(encoding="utf-8").strip()
    signature = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    exporteur = HTMLExporter(template_name="lab", embed_images=True, exclude_input_prompt=True,
                             exclude_output_prompt=True)
    for nom, titre in ETUDES.items():
        fichier = RACINE / f"projet_2_{nom}.ipynb"
        original = fichier.read_bytes()
        livre = nbformat.reads(original.decode("utf-8"), as_version=4)
        nbformat.validate(livre)
        rendu, _ = exporteur.from_notebook_node(livre)
        soupe = BeautifulSoup(rendu, "html.parser")
        # Chaque sortie reste autonome dans Jupyter. Une copie du style suffit pour la page.
        styles = list(dict.fromkeys(el.extract().get_text() for el in soupe.select("style.nn-style")))
        preparer(soupe, dossier)
        entete_etude(soupe, nom)
        article, choix = contenu(livre, soupe)
        liens = []
        for autre, libelle in ETUDES.items():
            actif = ' aria-current="page"' if autre == nom else ""
            liens.append(f'<a href="{autre}.html" data-study{actif}>{libelle}</a>')
        page = modele.substitute(titre=titre, style="\n".join([*styles, style]), script=script, signature=signature,
                                 nav="".join(liens), article=article, choix="".join(choix),
                                 nombre=len(choix), nom=fichier.name,
                                 notebook=base64.b64encode(original).decode("ascii"))
        cible = dossier / (nom+".html")
        cible.write_text(page, encoding="utf-8")
        print(f"{cible.name} · {len(choix)} cellules de code · {len(livre.cells)} cellules au total")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--sortie", type=Path, default=RACINE / "docs" / "lecture",
                     help="Dossier des cinq pages autonomes")
    generer(cli.parse_args().sortie.resolve())
