"""Serveur local en lecture seule. Seuls les fichiers de l'interface sont servis."""

import json
import re
import sqlite3
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from .catalog import DATABASE, connect, search
from .photos import prepare_index, thumbnail
from .stores import load_stores

STATIC = Path(__file__).parent / "static"
DOCS = STATIC.parents[1] / "docs"
# Seuls les documents générés et les deux modules cités par les études sont publics.
STUDIES = {"analyse", "nettoyage", "comparaison", "analyse_2026", "nettoyage_2026"}
PAGES = {f"/etudes/{name}.html": DOCS / "lecture" / (name + ".html") for name in STUDIES}
PAGES["/inventaire/"] = DOCS / "inventaire.html"
ASSETS = {
    "/": ("index.html", "text/html"),
    "/app.js": ("app.js", "text/javascript"),
    "/panier.json": ("panier.json", "application/json"),
    "/basket.js": ("basket.js", "text/javascript"),
    "/basket.css": ("basket.css", "text/css"),
    "/menu-generator.js": ("menu-generator.js", "text/javascript"),
    "/menu-view.js": ("menu-view.js", "text/javascript"),
    "/planner.js": ("planner.js", "text/javascript"),
    "/planner.css": ("planner.css", "text/css"),
    "/weekly.js": ("weekly.js", "text/javascript"),
    "/shopping.js": ("shopping.js", "text/javascript"),
    "/recettes.json": ("recettes.json", "application/json"),
    "/recipes.js": ("recipes.js", "text/javascript"),
    "/recipes.css": ("recipes.css", "text/css"),
    "/meals.js": ("meals.js", "text/javascript"),
    "/food-icons.js": ("food-icons.js", "text/javascript"),
    "/retailers.json": ("retailers.json", "application/json"),
    "/retailers.js": ("retailers.js", "text/javascript"),
    "/style.css": ("style.css", "text/css"),
    "/mark.svg": ("mark.svg", "image/svg+xml"),
}
for image in (STATIC / "recettes").glob("*.webp"):
    if re.fullmatch(r"[a-z0-9-]+", image.stem):
        ASSETS["/recettes/" + image.name] = (image.relative_to(STATIC), "image/webp")
LOGO_TYPES = {".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml",
              ".webp": "image/webp", ".jpeg": "image/jpeg"}
for logo in (STATIC / "enseignes").iterdir():
    if logo.suffix in LOGO_TYPES and logo.stem.isalnum():
        ASSETS["/enseignes/" + logo.name] = (logo.relative_to(STATIC), LOGO_TYPES[logo.suffix])
# Suggestions issues du fichier d'origine, sans imposer de repas ni de portion.
PICKS = {
    "breakfast": ("3222475712920", "3270190205685", "3276550087038", "27006023",
                  "3033490905392", "3700036900455", "3250390012108", "20229030"),
    "lunch": ("5400112581704", "3270160114870", "3250390024217", "3270190205685",
              "5400101030541", "20229030", "8002105000024", "3033490905392"),
    "dinner": ("5400101030541", "3273120019710", "3256222113425", "20622381",
               "3256220282321", "3276550087038", "3250390024217", "8002105000024"),
    "snack": ("3700036900455", "3033490905392", "3276550087038", "3250390012108",
              "3222475712920", "27006023", "3270190205685", "20229030"),
}
RECENT_PICKS = {
    "breakfast": ("3256221407242", "3218930485003", "26087306", "3222475712920",
                  "20424626", "26028378", "3276550087038", "27006023"),
    "lunch": ("20682330", "3270160114870", "20757113", "3021690022117",
              "3033610063322", "20173371", "3019086017816", "3218930485003"),
    "dinner": ("3033610063322", "3273120019710", "20062774", "3021690022117",
               "3019086017816", "3276550087038", "20757113", "20173371"),
    "snack": ("26087306", "3218930485003", "3276550087038", "20424626",
              "3222475712920", "27006023", "3256221407242", "3033490905392"),
}
PAGE = 20


def products(db, params, edition='2017'):
    query = params.get("q", [""])[0].strip()
    if len(query) > 100:
        raise ValueError("Recherche limitée à 100 caractères.")
    france = params.get("fr", ["0"])[0] == "1"
    if query:
        offset = int(params.get("offset", ["0"])[0])
        if not 0 <= offset <= 1000000:
            raise ValueError("Position invalide.")
        rows = search(db, query, france, PAGE + 1, offset)
        return {"items": rows[:PAGE], "more": len(rows) > PAGE}
    picks = RECENT_PICKS if edition == "2026" else PICKS
    codes = picks.get(params.get("meal", ["lunch"])[0], picks["lunch"])
    rows = []
    for code in codes:
        row = db.execute("SELECT * FROM products WHERE code=?", (code,)).fetchone()
        if row and (not france or row["france"]):
            rows.append(dict(row))
    return {"items": rows, "more": False}


def selection(db, params, edition):
    page = products(db, params, edition)
    for item in page["items"]:
        item["edition"] = edition
        energy = item["kcal"]
        estimated = 4 * (item["protein"] + item["carbs"]) + 9 * item["fat"]
        item["check"] = abs(estimated - energy) > max(30, .20 * energy)
        if edition == "2026":
            info = db.execute("SELECT kcal_label,error_tags FROM audit WHERE code=?",
                              (item["code"],)).fetchone()
            label = info["kcal_label"]
            mismatch = isinstance(label, (float, int)) and abs(label-energy) > max(10, .1*energy)
            item["check"] = item["check"] or bool(info["error_tags"]) or mismatch
    return page


class Handler(BaseHTTPRequestHandler):
    def send_content(self, data, mime, status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime if mime.startswith("image/") else mime + "; charset=utf-8")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "private, max-age=86400" if mime in {"image/jpeg", "image/webp"} and data else "no-store")
        # Les pages autonomes ont leur propre politique avec l’empreinte du script intégré.
        policy = "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; "
        if mime != "text/html" or status != 200 or self.path.split("?", 1)[0] not in PAGES:
            policy += "default-src 'self'; form-action 'self'"
        self.send_header("Content-Security-Policy", policy)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Une nouvelle saisie a annulé la recherche.

    def send_json(self, payload, status=200):
        self.send_content(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode(),
                          "application/json", status)

    def do_GET(self):
        port = self.server.server_port
        if self.headers.get("Host") not in {f"127.0.0.1:{port}", f"localhost:{port}"}:
            return self.send_error(403)
        url = urlsplit(self.path)
        if url.path in PAGES:
            page = PAGES[url.path]
            if not page.is_file():
                return self.send_error(404)
            return self.send_content(page.read_bytes(), "text/html")
        if url.path in {"/nutrination/catalog.py", "/nutrination/snapshot.py"}:
            return self.send_content((STATIC.parent / Path(url.path).name).read_bytes(), "text/plain")
        if url.path in ASSETS:
            filename, mime = ASSETS[url.path]
            return self.send_content((STATIC / filename).read_bytes(), mime)
        if url.path == "/api/editions":
            return self.send_json({"available": list(self.server.databases)})
        store = re.fullmatch(r"/api/stores/(2017|2026)/([0-9]{1,32})", url.path)
        if store and store[1] in self.server.databases:
            return self.send_json({"stores": self.server.stores.get((store[1], store[2]), "")})
        photo = re.fullmatch(r"/photos/(2017|2026)/([0-9]{1,32})\.jpg", url.path)
        if photo and photo[1] in self.server.databases:
            if self.headers.get("Sec-Fetch-Site") == "cross-site":
                return self.send_error(403)
            data = thumbnail(self.server.photos, photo[1], photo[2])
            return self.send_content(data or b"", "image/jpeg", 200 if data else 204)
        if url.path != "/api/products":
            return self.send_error(404)
        try:
            params = parse_qs(url.query, max_num_fields=8)
            edition = params.get("edition", ["2017"])[0]
            if edition not in self.server.databases:
                return self.send_json({"error": "Édition indisponible."}, 400)
            with closing(connect(self.server.databases[edition])) as db:
                page = selection(db, params, edition)
                for item in page["items"]:
                    item["stores"] = self.server.stores.get((edition, item["code"]), "")
                self.send_json(page)
        except ValueError:
            self.send_json({"error": "Paramètres de recherche invalides."}, 400)
        except sqlite3.Error:
            self.send_json({"error": "Catalogue indisponible. Relancez l’import."}, 503)

    def log_request(self, *args):
        # Éviter de consigner les recherches alimentaires dans le terminal.
        pass


def make_server(port, database=DATABASE, recent=None):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.databases = {"2017": database}
    try:
        server.stores = load_stores()
    except (OSError, EOFError, ValueError) as exc:
        print(f"Enseignes indisponibles. Le catalogue reste utilisable. {exc}")
        server.stores = {}
    try:
        server.photos = prepare_index()
    except (OSError, EOFError, ValueError, sqlite3.Error) as exc:
        print(f"Photos indisponibles. Le catalogue reste utilisable. {exc}")
        server.photos = None
    if recent is not None:
        server.databases["2026"] = recent
    return server
